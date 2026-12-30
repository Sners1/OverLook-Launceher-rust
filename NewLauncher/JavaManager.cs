using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text.Json;
using System.Threading.Tasks;
using SharpCompress.Compressors.LZMA;

public class MojangJavaManager
{
    private static readonly HttpClient client = new HttpClient();
    private const string ManifestUrl = "https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json";

    public static async Task EnsureJavaInstalled(int majorVersion, string targetDir)
    {
        if (Directory.Exists(targetDir))
        {
            var binDir = Path.Combine(targetDir, "bin");
            if (Directory.Exists(binDir) && (File.Exists(Path.Combine(binDir, "java.exe")) || File.Exists(Path.Combine(binDir, "java"))))
            {
                Console.WriteLine($"[JavaManager] Java {majorVersion} уже установлена в {targetDir}");
                return;
            }
        }

        Console.WriteLine($"[JavaManager] Поиск и скачивание Java {majorVersion}...");

        var manifestJson = await client.GetStringAsync(ManifestUrl);
        using var doc = JsonDocument.Parse(manifestJson);
        var root = doc.RootElement;

        string? manifestUrl = null;

        if (root.TryGetProperty("windows-x64", out var platformBlock))
        {
            var candidates = new List<(int Major, string Url)>();

            foreach (var runtimeProp in platformBlock.EnumerateObject())
            {
                if (runtimeProp.Value.GetArrayLength() > 0)
                {
                    var runtimeData = runtimeProp.Value[0];
                    if (runtimeData.TryGetProperty("version", out var verProp) && verProp.TryGetProperty("name", out var nameProp))
                    {
                        string? name = nameProp.GetString();
                        if (!string.IsNullOrEmpty(name))
                        {
                            string majorStr = name.Split('.')[0];
                            if (int.TryParse(majorStr, out int parsedMajor))
                            {
                                if (runtimeData.TryGetProperty("manifest", out var manProp) && manProp.TryGetProperty("url", out var urlProp))
                                {
                                    string? url = urlProp.GetString();
                                    if (!string.IsNullOrEmpty(url))
                                    {
                                        candidates.Add((parsedMajor, url));
                                    }
                                }
                            }
                        }
                    }
                }
            }

            var sortedCandidates = candidates.OrderByDescending(c => c.Major).ToList();
            var exactMatch = sortedCandidates.FirstOrDefault(c => c.Major == majorVersion);

            if (exactMatch.Url != null)
            {
                manifestUrl = exactMatch.Url;
            }
            else
            {
                var fallback = sortedCandidates.FirstOrDefault(c => c.Major >= majorVersion);
                if (fallback.Url != null)
                {
                    manifestUrl = fallback.Url;
                    Console.WriteLine($"[JavaManager] Точная версия Java {majorVersion} не найдена, используется {fallback.Major}");
                }
            }
        }

        if (string.IsNullOrEmpty(manifestUrl))
            throw new Exception($"Java {majorVersion}+ не найдена в манифесте Mojang.");

        var versionManifest = await client.GetStringAsync(manifestUrl);
        using var vDoc = JsonDocument.Parse(versionManifest);
        var files = vDoc.RootElement.GetProperty("files");

        Directory.CreateDirectory(targetDir);

        foreach (var fileProp in files.EnumerateObject())
        {
            var path = fileProp.Name;
            var fileObj = fileProp.Value;

            if (fileObj.TryGetProperty("type", out var typeProp) && typeProp.GetString() == "directory")
            {
                Directory.CreateDirectory(Path.Combine(targetDir, path));
                continue;
            }

            if (!fileObj.TryGetProperty("downloads", out var downloads)) continue;
            if (!downloads.TryGetProperty("raw", out var rawObj)) continue;

            var url = rawObj.GetProperty("url").GetString();
            var sha1 = rawObj.GetProperty("sha1").GetString();

            if (string.IsNullOrEmpty(url) || string.IsNullOrEmpty(sha1)) continue;

            string finalPath = Path.Combine(targetDir, path);
            var dir = Path.GetDirectoryName(finalPath);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);

            if (File.Exists(finalPath))
            {
                using var sha1Existing = SHA1.Create();
                using var fs = File.OpenRead(finalPath);
                var existingHash = BitConverter.ToString(sha1Existing.ComputeHash(fs)).Replace("-", "").ToLower();
                if (existingHash == sha1.ToLower()) continue;
            }

            byte[] fileBytes;
            bool isLzma = rawObj.TryGetProperty("lzma", out var lzmaObj);
            string? sourceUrl = isLzma ? lzmaObj.GetProperty("url").GetString() : url;

            if (string.IsNullOrEmpty(sourceUrl)) continue;

            var compressed = await client.GetByteArrayAsync(sourceUrl);
            if (isLzma)
            {
                if (compressed.Length < 13)
                    throw new Exception($"LZMA-файл слишком короткий: {path}");

                byte[] properties = new byte[5];
                Array.Copy(compressed, 0, properties, 0, 5);
                long outputSize = BitConverter.ToInt64(compressed, 5);

                using var ms = new MemoryStream(compressed, 13, compressed.Length - 13);
                using var lzma = LzmaStream.Create(properties, ms, -1, outputSize);
                using var outMs = new MemoryStream();
                lzma.CopyTo(outMs);
                fileBytes = outMs.ToArray();
            }
            else
            {
                fileBytes = compressed;
            }

            using var sha1Hash = SHA1.Create();
            var computedHash = BitConverter.ToString(sha1Hash.ComputeHash(fileBytes)).Replace("-", "").ToLower();
            if (computedHash != sha1.ToLower())
                throw new Exception($"SHA-1 не совпадает для {path}");

            File.WriteAllBytes(finalPath, fileBytes);
        }

        Console.WriteLine($"[JavaManager] Java {majorVersion} установлена в {targetDir}");
    }
}