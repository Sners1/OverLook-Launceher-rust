extern alias ForgeAssembly;
extern alias NeoForgeAssembly;

using System;
using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading;
using System.Diagnostics;
using System.Linq;
using System.Collections.Generic;
using CmlLib.Core;
using CmlLib.Core.Auth;
using CmlLib.Core.ProcessBuilder;
using CmlLib.Core.ModLoaders.FabricMC;

namespace NewLauncher;

public class VersionEntry
{
    [JsonPropertyName("id")] public string Id { get; set; } = "";
    [JsonPropertyName("type")] public string Type { get; set; } = "";
    [JsonPropertyName("url")] public string Url { get; set; } = "";
}

public class VersionManifest
{
    [JsonPropertyName("latest")] public LatestVersions? Latest { get; set; }
    [JsonPropertyName("versions")] public List<VersionEntry> Versions { get; set; } = new();
}

public class LatestVersions
{
    [JsonPropertyName("release")] public string Release { get; set; } = "";
    [JsonPropertyName("snapshot")] public string Snapshot { get; set; } = "";
}

public class ForgePromotions
{
    [JsonPropertyName("promos")] public Dictionary<string, string> Promos { get; set; } = new();
}

public sealed record DownloadProgressSink(string Status, string Message, int? Percent);

public class VersionManager
{
    private static readonly string Root = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
    private static readonly string DataRoot = Path.Combine(Root, ".minecraft");
    private static readonly string RuntimeRoot = Path.Combine(DataRoot, "runtime");
    private static readonly HttpClient Http = CreateHttpClient();
    private readonly MinecraftLauncher _launcher;

    private static HttpClient CreateHttpClient()
    {
        var handler = new SocketsHttpHandler
        {
            ConnectTimeout = TimeSpan.FromSeconds(30),
            PooledConnectionLifetime = TimeSpan.FromMinutes(5)
        };
        var client = new HttpClient(handler) { Timeout = TimeSpan.FromMinutes(10) };
        client.DefaultRequestHeaders.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
        return client;
    }

    public string GameDirectory => DataRoot;

    public VersionManager()
    {
        Directory.CreateDirectory(DataRoot);
        Directory.CreateDirectory(RuntimeRoot);
        var path = new MinecraftPath(DataRoot);
        _launcher = new MinecraftLauncher(path);
    }

    public async Task<List<VersionEntry>> GetVersionsAsync()
    {
        var json = await RuntimeSupport.GetStringWithRetryAsync(Http, "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json");
        var manifest = JsonSerializer.Deserialize<VersionManifest>(json);
        return manifest?.Versions ?? new List<VersionEntry>();
    }

    private int GetRequiredJavaMajorVersion(string versionId)
    {
        if (versionId.StartsWith("26."))
            return 25;

        if (versionId.Length >= 2 && char.IsDigit(versionId[0]) && char.IsDigit(versionId[1]) && versionId.Contains('w'))
        {
            if (int.TryParse(versionId.Substring(0, 2), out var snapYear))
            {
                if (snapYear >= 26) return 25;
                if (snapYear < 21) return 8;
                if (snapYear == 21) return 16;
                if (snapYear <= 23) return 17;
                return 21;
            }
        }

        if (!versionId.StartsWith("1."))
            return 21;

        var parts = versionId.Split('.');
        if (parts.Length < 2 || !int.TryParse(parts[1], out var minor))
            return 21;

        if (minor <= 16) return 8;
        if (minor <= 19) return 17;

        if (minor == 20)
        {
            var patchPart = parts.Length >= 3 ? parts[2].Split('-')[0] : "0";
            if (!int.TryParse(patchPart, out var patch)) patch = 0;
            return patch >= 5 ? 21 : 17;
        }

        return 21;
    }

    private static string? MapGcFlag(string? gc, int javaVersion, out string? warning)
    {
        warning = null;
        if (string.IsNullOrWhiteSpace(gc)) return null;

        switch (gc.ToLowerInvariant())
        {
            case "g1gc":
                return "-XX:+UseG1GC";
            case "parallel":
                return "-XX:+UseParallelGC";
            case "serial":
                return "-XX:+UseSerialGC";
            case "zgc":
                if (javaVersion < 15)
                {
                    warning = $"⚠ ZGC требует Java 15+. Используется Java {javaVersion}. Флаг -XX:+UseZGC пропущен, игра запустится с GC по умолчанию.";
                    return null;
                }
                return "-XX:+UseZGC";
            case "shenandoah":
                if (javaVersion < 12)
                {
                    warning = $"⚠ Shenandoah требует Java 12+. Используется Java {javaVersion}. Флаг -XX:+UseShenandoahGC пропущен, игра запустится с GC по умолчанию.";
                    return null;
                }
                return "-XX:+UseShenandoahGC";
            default:
                return null;
        }
    }

    private static IEnumerable<string> SplitArgs(string commandLine)
    {
        var result = new List<string>();
        var sb = new System.Text.StringBuilder();
        var inQuotes = false;
        foreach (var c in commandLine)
        {
            if (c == '"') inQuotes = !inQuotes;
            else if (c == ' ' && !inQuotes) { if (sb.Length > 0) { result.Add(sb.ToString()); sb.Clear(); } }
            else sb.Append(c);
        }
        if (sb.Length > 0) result.Add(sb.ToString());
        return result;
    }

    private static string? NormalizeJavaPath(string? path)
    {
        if (string.IsNullOrWhiteSpace(path)) return null;
        var trimmed = path.Trim().Trim('"');
        if (File.Exists(trimmed) && trimmed.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
            return trimmed;
        return null;
    }

    private static bool ContainsVersionToken(string name, string mcVersion)
    {
        var tokens = name.Split(new[] { '-', '_' }, StringSplitOptions.RemoveEmptyEntries);
        foreach (var t in tokens)
        {
            if (t.Equals(mcVersion, StringComparison.OrdinalIgnoreCase))
                return true;
        }
        return false;
    }

    private static bool LoaderVersionMatches(string name, string? targetLoaderVersion)
    {
        if (string.IsNullOrEmpty(targetLoaderVersion)) return true;
        return name.IndexOf(targetLoaderVersion, StringComparison.OrdinalIgnoreCase) >= 0;
    }

    private static string? NeoForgeVerToMcVersion(string nfVer)
    {
        if (nfVer.StartsWith("47.")) return "1.20.1";

        var parts = nfVer.Split('.');
        if (parts.Length < 2) return null;

        if (int.TryParse(parts[0], out var major) && int.TryParse(parts[1], out var minor))
        {
            if (major >= 26) return $"{major}.{minor}";
            if (minor == 0) return $"1.{major}";
            return $"1.{major}.{minor}";
        }
        return null;
    }

    private static string? ExtractNeoForgeVersion(string name)
    {
        var parts = name.Split('-', StringSplitOptions.RemoveEmptyEntries);
        for (int i = 0; i < parts.Length - 1; i++)
        {
            if (parts[i].Equals("neoforge", StringComparison.OrdinalIgnoreCase))
                return parts[i + 1];
        }
        return null;
    }

    private static bool MatchesNeoForge(string name, string mcVersion, string? targetLoaderVersion)
    {
        if (!name.Contains("neoforge", StringComparison.OrdinalIgnoreCase))
            return false;

        var nfVer = ExtractNeoForgeVersion(name);
        if (nfVer == null)
            return false;

        var hasMcToken = ContainsVersionToken(name, mcVersion);
        if (!hasMcToken)
        {
            var derived = NeoForgeVerToMcVersion(nfVer);
            if (derived == null || !derived.Equals(mcVersion, StringComparison.OrdinalIgnoreCase))
                return false;
        }

        if (!string.IsNullOrEmpty(targetLoaderVersion))
        {
            if (!nfVer.Equals(targetLoaderVersion, StringComparison.OrdinalIgnoreCase))
                return false;
        }

        return true;
    }

    private async Task<string> GetOrDownloadJavaAsync(int majorVersion, IProgress<DownloadProgressSink>? progress)
    {
        var javaDir = Path.Combine(RuntimeRoot, $"jre-{majorVersion}");
        var localJava = RuntimeSupport.FindLocalJava(majorVersion);
        if (localJava != null)
        {
            progress?.Report(new DownloadProgressSink("info", $"Найдена локальная Java {majorVersion}: {localJava}", null));
            return localJava;
        }

        if (Directory.Exists(javaDir))
        {
            var existing = Directory.GetFiles(javaDir, "javaw.exe", SearchOption.AllDirectories).FirstOrDefault();
            if (existing != null)
                return existing;
            try { Directory.Delete(javaDir, true); } catch { }
        }

        progress?.Report(new DownloadProgressSink("info", $"Скачивание Java {majorVersion} (Mojang)...", 91));

        try
        {
            await MojangJavaManager.EnsureJavaInstalled(majorVersion, javaDir);
            var foundJavaw = Directory.GetFiles(javaDir, "javaw.exe", SearchOption.AllDirectories).FirstOrDefault();
            if (foundJavaw != null)
                return foundJavaw;
            throw new Exception("javaw.exe не найден после установки Mojang JRE");
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"[JavaManager] Ошибка: {ex.Message}");
            progress?.Report(new DownloadProgressSink("warn", $"Не удалось скачать Java {majorVersion}: {ex.Message}", null));
        }

        var javaHome = Environment.GetEnvironmentVariable("JAVA_HOME");
        if (!string.IsNullOrEmpty(javaHome) && Directory.Exists(javaHome))
        {
            var exe = Path.Combine(javaHome, "bin", "javaw.exe");
            if (File.Exists(exe)) return exe;
        }

        progress?.Report(new DownloadProgressSink("warn", "Java не найдена автоматически, пробую из PATH", null));
        return "javaw.exe";
    }

    private void EnsureLauncherProfile()
    {
        var profilesPath = Path.Combine(DataRoot, "launcher_profiles.json");
        if (File.Exists(profilesPath)) return;

        var json = @"{
  ""profiles"": {},
  ""settings"": {
    ""enableSnapshots"": false,
    ""enableAdvanced"": false,
    ""keepLauncherOpen"": false,
    ""showMenu"": false,
    ""showPopupOnRefresh"": false,
    ""profileSorting"": ""ByLastUsed"",
    ""crashAssistance"": false
  },
  ""version"": 3
}";
        File.WriteAllText(profilesPath, json);
    }

    private async Task<string> ResolveForgeVersionAsync(string mcVersion, IProgress<DownloadProgressSink>? progress)
    {
        progress?.Report(new DownloadProgressSink("info", "Получение списка версий Forge...", 15));

        try
        {
            var promosJson = await RuntimeSupport.GetStringWithRetryAsync(Http, "https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json");
            var promos = JsonSerializer.Deserialize<ForgePromotions>(promosJson)?.Promos;

            if (promos != null)
            {
                if (promos.TryGetValue($"{mcVersion}-recommended", out var rec) && !string.IsNullOrEmpty(rec))
                    return rec;
                if (promos.TryGetValue($"{mcVersion}-latest", out var lat) && !string.IsNullOrEmpty(lat))
                    return lat;
            }
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"[ForgePromos] {ex.Message}");
        }

        progress?.Report(new DownloadProgressSink("info", "Поиск версии Forge через архив Maven...", 15));

        try
        {
            var xml = await RuntimeSupport.GetStringWithRetryAsync(Http, "https://files.minecraftforge.net/maven/net/minecraftforge/forge/maven-metadata.xml");
            var prefix = $"{mcVersion}-";
            string? best = null;

            var matches = System.Text.RegularExpressions.Regex.Matches(xml, @"<version>([^<]+)</version>");
            foreach (System.Text.RegularExpressions.Match match in matches)
            {
                var ver = match.Groups[1].Value.Trim();
                if (ver.StartsWith(prefix, StringComparison.Ordinal))
                {
                    best = ver.Substring(prefix.Length);
                }
            }

            if (!string.IsNullOrEmpty(best))
                return best;
        }
        catch (Exception ex)
        {
            throw new Exception($"Ошибка при поиске версии Forge: {ex.Message}");
        }

        var hint = mcVersion == "1.14" || mcVersion == "1.14.1"
            ? " Forge для этой версии не выпускался — используйте 1.14.4."
            : " Попробуйте другую минорную версию (Forge обычно стартует с версии .2, например 1.15.2, 1.16.5).";
        throw new Exception($"Не удалось найти версию Forge для {mcVersion}.{hint}");
    }

    public async Task<string> InstallVersionAsync(string mcVersion, string modLoader, string targetLoaderVersion = "", IProgress<DownloadProgressSink>? progress = null)
    {
        progress?.Report(new DownloadProgressSink("info", "Проверка установленной версии...", 10));

        var allVersions = await _launcher.GetAllVersionsAsync();

        if (modLoader == "vanilla")
        {
            if (allVersions.Any(v => v.Name.Equals(mcVersion, StringComparison.OrdinalIgnoreCase)))
            {
                progress?.Report(new DownloadProgressSink("success", "Ванильная версия уже установлена", 90));
                return mcVersion;
            }
            RuntimeSupport.EnsureFreeSpace(DataRoot, 1024L * 1024 * 1024);
            await _launcher.InstallAsync(mcVersion);
            progress?.Report(new DownloadProgressSink("success", "Ванильная версия установлена", 90));
            return mcVersion;
        }

        if (modLoader == "fabric")
        {
            var installed = allVersions
                .Select(v => v.Name)
                .FirstOrDefault(name => name.Contains("fabric", StringComparison.OrdinalIgnoreCase)
                                     && ContainsVersionToken(name, mcVersion)
                                     && LoaderVersionMatches(name, targetLoaderVersion));

            if (installed != null)
            {
                progress?.Report(new DownloadProgressSink("success", "Fabric уже установлен", 90));
                return installed;
            }

            progress?.Report(new DownloadProgressSink("info", "Установка Fabric...", 30));
            var fabricInstaller = new FabricInstaller(Http);
            string installedVersion;

            if (!string.IsNullOrEmpty(targetLoaderVersion))
                installedVersion = await fabricInstaller.Install(mcVersion, targetLoaderVersion, new MinecraftPath(DataRoot));
            else
                installedVersion = await fabricInstaller.Install(mcVersion, new MinecraftPath(DataRoot));

            progress?.Report(new DownloadProgressSink("success", "Fabric успешно установлен", 90));
            return installedVersion;
        }
        else if (modLoader == "forge")
        {
            var installed = allVersions
                .Select(v => v.Name)
                .FirstOrDefault(name => ContainsVersionToken(name, mcVersion)
                                     && name.Contains("forge", StringComparison.OrdinalIgnoreCase)
                                     && !name.Contains("neoforge", StringComparison.OrdinalIgnoreCase)
                                     && LoaderVersionMatches(name, targetLoaderVersion));

            if (installed != null)
            {
                progress?.Report(new DownloadProgressSink("success", "Forge уже установлен", 90));
                return installed;
            }

            var forgeVersion = !string.IsNullOrEmpty(targetLoaderVersion)
                ? targetLoaderVersion
                : await ResolveForgeVersionAsync(mcVersion, progress);

            progress?.Report(new DownloadProgressSink("info", $"Скачивание Forge {forgeVersion}...", 25));
            var installerUrl = $"https://maven.minecraftforge.net/net/minecraftforge/forge/{mcVersion}-{forgeVersion}/forge-{mcVersion}-{forgeVersion}-installer.jar";
            var installerPath = Path.Combine(Path.GetTempPath(), $"forge-{mcVersion}-{forgeVersion}-installer.jar");

            RuntimeSupport.EnsureFreeSpace(DataRoot, 512L * 1024 * 1024);
            var installerBytes = await RuntimeSupport.GetBytesWithRetryAsync(Http, installerUrl);
            await File.WriteAllBytesAsync(installerPath, installerBytes);

            progress?.Report(new DownloadProgressSink("info", "Тихая установка Forge...", 50));
            EnsureLauncherProfile();

            var javaMajorVersion = GetRequiredJavaMajorVersion(mcVersion);
            var javaPath = await GetOrDownloadJavaAsync(javaMajorVersion, progress);

            var psi = new ProcessStartInfo
            {
                FileName = javaPath,
                Arguments = $"-jar \"{installerPath}\" --installClient \"{DataRoot}\"",
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };

            using var process = Process.Start(psi);
            if (process == null) throw new Exception("Не удалось запустить Java для установки Forge");

            process.OutputDataReceived += (s, e) => { if (e.Data != null) Console.Error.WriteLine($"[ForgeInstaller] {e.Data}"); };
            process.ErrorDataReceived += (s, e) => { if (e.Data != null) Console.Error.WriteLine($"[ForgeInstaller Error] {e.Data}"); };
            process.BeginOutputReadLine();
            process.BeginErrorReadLine();

            await process.WaitForExitAsync();

            if (process.ExitCode != 0)
                throw new Exception($"Установщик Forge завершился с ошибкой (Код: {process.ExitCode})");

            allVersions = await _launcher.GetAllVersionsAsync();
            var newInstalled = allVersions
                .Select(v => v.Name)
                .FirstOrDefault(name => ContainsVersionToken(name, mcVersion)
                                     && name.Contains("forge", StringComparison.OrdinalIgnoreCase)
                                     && !name.Contains("neoforge", StringComparison.OrdinalIgnoreCase));

            if (string.IsNullOrEmpty(newInstalled))
                throw new Exception("Forge установлен, но ID версии не найден.");

            progress?.Report(new DownloadProgressSink("success", "Forge успешно установлен", 90));
            return newInstalled;
        }
        else if (modLoader == "neoforge")
        {
            var installed = allVersions
                .Select(v => v.Name)
                .FirstOrDefault(name => MatchesNeoForge(name, mcVersion, targetLoaderVersion));

            if (installed != null)
            {
                progress?.Report(new DownloadProgressSink("success", "NeoForge уже установлен", 90));
                return installed;
            }

            var neoForgeInstaller = new NeoForgeAssembly::CmlLib.Core.Installer.NeoForge.NeoForgeInstaller(_launcher);
            string installedVersion = "";
            int retries = 3;

            while (retries > 0)
            {
                try
                {
                    if (!string.IsNullOrEmpty(targetLoaderVersion))
                        installedVersion = await neoForgeInstaller.Install(mcVersion, targetLoaderVersion);
                    else
                        installedVersion = await neoForgeInstaller.Install(mcVersion);

                    break;
                }
                catch (Exception ex) when (ex.Message.Contains("maven.neoforged.net") || ex.InnerException is System.Net.Sockets.SocketException || ex is HttpRequestException)
                {
                    retries--;
                    if (retries == 0) throw new Exception("NETWORK_ERROR");
                    progress?.Report(new DownloadProgressSink("warn", $"Ошибка сети. Пробую еще раз...", null));
                    await Task.Delay(3000);
                }
            }

            if (string.IsNullOrEmpty(installedVersion))
                throw new Exception("NeoForge установлен, но ID версии не найден.");

            progress?.Report(new DownloadProgressSink("success", "NeoForge успешно установлен", 90));
            return installedVersion;
        }

        throw new Exception("Неизвестный загрузчик");
    }

public async Task<int> LaunchAsync(string versionId, string mcVersion, string username, string? accessToken, string? uuid, int ramMb, string? gameDir, string? gc, string? jvmArgs, string? userJavaPath, IProgress<DownloadProgressSink>? progress = null)
{
    progress?.Report(new DownloadProgressSink("info", "Запуск игры...", 95));

    var javaMajorVersion = GetRequiredJavaMajorVersion(mcVersion);

        var normalizedUserJava = NormalizeJavaPath(userJavaPath);
        string javaPath;
        if (normalizedUserJava != null)
        {
            javaPath = normalizedUserJava;
            progress?.Report(new DownloadProgressSink("info", $"Использую Java: {Path.GetFileName(normalizedUserJava)}", null));
        }
        else
        {
            if (!string.IsNullOrWhiteSpace(userJavaPath))
                progress?.Report(new DownloadProgressSink("warn", $"Java не найдена: {userJavaPath}. Скачиваю автоматически.", null));
            javaPath = await GetOrDownloadJavaAsync(javaMajorVersion, progress);
        }

        var root = string.IsNullOrEmpty(gameDir) ? DataRoot : gameDir;
        var path = new MinecraftPath(root);
        path.Versions = Path.Combine(DataRoot, "versions");
        path.Library = Path.Combine(DataRoot, "libraries");
        path.Assets = Path.Combine(DataRoot, "assets");

        var launcher = new MinecraftLauncher(path);

        int minRam = Math.Min(1024, Math.Max(256, ramMb / 2));
        if (ramMb <= minRam) minRam = Math.Max(256, ramMb / 2);

        MSession session;
        if (!string.IsNullOrEmpty(accessToken) && !string.IsNullOrEmpty(uuid))
        {
            session = new MSession(username, accessToken, uuid);
        }
        else
        {
            session = MSession.CreateOfflineSession(username);
        }

        var launchOption = new MLaunchOption
        {
            Session = session,
            MaximumRamMb = ramMb,
            MinimumRamMb = minRam,
            JavaPath = javaPath,
            GameLauncherName = "NewLauncher",
            GameLauncherVersion = "1.0"
        };

        var extraArgs = new List<MArgument>();

        if (versionId.StartsWith("26."))
            extraArgs.Add(new MArgument("-XX:+IgnoreUnrecognizedVMOptions"));

        if (normalizedUserJava != null)
            extraArgs.Add(new MArgument("-XX:+IgnoreUnrecognizedVMOptions"));

        var gcFlag = MapGcFlag(gc, javaMajorVersion, out var gcWarning);
        if (gcWarning != null)
            progress?.Report(new DownloadProgressSink("warn", gcWarning, null));
        if (gcFlag != null)
            extraArgs.Add(new MArgument(gcFlag));

        var userArgTokens = new HashSet<string>(StringComparer.Ordinal);
        if (!string.IsNullOrWhiteSpace(jvmArgs))
        {
            foreach (var a in SplitArgs(jvmArgs))
                userArgTokens.Add(a);
        }

        var mandatoryArgs = new List<string>
        {
            "-Dfile.encoding=UTF-8"
        };

        // sun.jnu.encoding must NOT be overridden: on Windows it controls how the JVM
        // converts file paths to the native codepage. Forcing UTF-8 breaks every path
        // that contains non-ASCII characters (e.g. a Cyrillic user profile), which makes
        // Minecraft unable to find its assets index and go completely silent.
        var hostileArgs = new[] { "-Dsun.jnu.encoding=UTF-8" };
        foreach (var hostile in hostileArgs)
        {
            userArgTokens.Remove(hostile);
        }

        foreach (var arg in mandatoryArgs)
        {
            if (!userArgTokens.Contains(arg))
                extraArgs.Add(new MArgument(arg));
        }

        foreach (var arg in userArgTokens)
        {
            if (!mandatoryArgs.Contains(arg))
                extraArgs.Add(new MArgument(arg));
        }

        if (extraArgs.Count > 0)
            launchOption.ExtraJvmArguments = extraArgs.ToArray();

        var process = await launcher.InstallAndBuildProcessAsync(versionId, launchOption);
        if (process == null) throw new Exception("Не удалось создать процесс игры.");
        if (!process.Start()) throw new Exception("Не удалось запустить процесс игры.");

        progress?.Report(new DownloadProgressSink("success", "Игра запущена!", 100));
        return process.Id;
    }
}