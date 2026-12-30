using System;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace NewLauncher;

public static class RuntimeSupport
{
    public static async Task<string> GetStringWithRetryAsync(HttpClient client, string url, int attempts = 3, CancellationToken token = default)
    {
        Exception? last = null;
        for (var attempt = 1; attempt <= attempts; attempt++)
        {
            try
            {
                using var response = await client.GetAsync(url, token);
                response.EnsureSuccessStatusCode();
                return await response.Content.ReadAsStringAsync(token);
            }
            catch (Exception ex)
            {
                last = ex;
                await Task.Delay(TimeSpan.FromMilliseconds(350 * attempt * attempt), token);
            }
        }
        throw new Exception($"Не удалось загрузить {url}: {last?.Message}");
    }

    public static async Task<byte[]> GetBytesWithRetryAsync(HttpClient client, string url, int attempts = 3, CancellationToken token = default)
    {
        Exception? last = null;
        for (var attempt = 1; attempt <= attempts; attempt++)
        {
            try
            {
                using var response = await client.GetAsync(url, token);
                response.EnsureSuccessStatusCode();
                return await response.Content.ReadAsByteArrayAsync(token);
            }
            catch (Exception ex)
            {
                last = ex;
                await Task.Delay(TimeSpan.FromMilliseconds(350 * attempt * attempt), token);
            }
        }
        throw new Exception($"Не удалось скачать {url}: {last?.Message}");
    }

    public static string? FindLocalJava(int major)
    {
        var candidates = new System.Collections.Generic.List<string>();
        var javaHome = Environment.GetEnvironmentVariable("JAVA_HOME");
        if (!string.IsNullOrWhiteSpace(javaHome))
            candidates.Add(Path.Combine(javaHome, "bin", "javaw.exe"));

        foreach (var root in new[]
                 {
                     Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Java"),
                     Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Eclipse Adoptium"),
                     Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft"),
                     Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "BellSoft"),
                     Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Java")
                 })
        {
            if (!Directory.Exists(root)) continue;
            foreach (var dir in Directory.GetDirectories(root))
            {
                var exe = Path.Combine(dir, "bin", "javaw.exe");
                if (File.Exists(exe)) candidates.Add(exe);
            }
        }

        foreach (var exe in candidates)
        {
            try
            {
                var info = System.Diagnostics.FileVersionInfo.GetVersionInfo(exe);
                var text = info.ProductVersion ?? info.FileVersion ?? "";
                var version = text.Split('+')[0].Split('-')[0];
                if (version.StartsWith("1."))
                    version = version.Substring(2);
                var majorParsed = int.TryParse(version.Split('.')[0], out var parsed) ? parsed : 0;
                if (majorParsed == major || (majorParsed >= major && majorParsed <= major + 4))
                    return exe;
            }
            catch
            {
            }
        }
        return null;
    }

    public static void EnsureFreeSpace(string path, long requiredBytes)
    {
        try
        {
            var root = Path.GetPathRoot(Path.GetFullPath(path));
            if (string.IsNullOrEmpty(root)) return;
            var drive = new DriveInfo(root);
            if (drive.AvailableFreeSpace < requiredBytes)
                throw new Exception($"Мало места на диске {root}: свободно {drive.AvailableFreeSpace / 1024 / 1024} МБ, нужно минимум {requiredBytes / 1024 / 1024} МБ.");
        }
        catch (Exception ex) when (ex is not Exception || !(ex.Message.StartsWith("Мало места")))
        {
        }
    }

    public static string FormatBytes(long bytes)
    {
        string[] units = { "Б", "КБ", "МБ", "ГБ" };
        double value = bytes;
        var index = 0;
        while (value >= 1024 && index < units.Length - 1) { value /= 1024; index++; }
        return $"{value:0.#} {units[index]}";
    }
}
