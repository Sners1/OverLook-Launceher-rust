using System.Text;
using NewLauncher;

Console.OutputEncoding = Encoding.UTF8;

static string Esc(string s)
{
    var sb = new StringBuilder(s.Length + 16);
    foreach (var c in s)
    {
        switch (c)
        {
            case '\\': sb.Append("\\\\"); break;
            case '"': sb.Append("\\\""); break;
            case '\n': sb.Append("\\n"); break;
            case '\r': sb.Append("\\r"); break;
            case '\t': sb.Append("\\t"); break;
            case '\b': sb.Append("\\b"); break;
            case '\f': sb.Append("\\f"); break;
            default:
                if (c < 0x20)
                    sb.Append("\\u").Append(((int)c).ToString("x4"));
                else
                    sb.Append(c);
                break;
        }
    }
    return sb.ToString();
}

static void Emit(string status, string message, int? progress = null, string? version = null)
{
    var payload = new StringBuilder();
    payload.Append('{');
    payload.Append("\"status\":\"").Append(Esc(status)).Append('\"');
    payload.Append(",\"message\":\"").Append(Esc(message)).Append('\"');
    if (progress.HasValue) payload.Append(",\"progress\":").Append(progress.Value);
    if (version is not null) payload.Append(",\"version\":\"").Append(Esc(version)).Append('\"');
    payload.Append('}');
    Console.WriteLine(payload.ToString());
    Console.Out.Flush();
}

static void EmitPid(int pid)
{
    Console.WriteLine($"{{\"status\":\"info\",\"message\":\"game_pid\",\"pid\":{pid}}}");
    Console.Out.Flush();
}
string? accessTokenArg = null;
string? uuidArg = null;
string? versionArg = null;
string? loaderArg = "vanilla";
string? loaderVersionArg = "";
string? usernameArg = "Player";
string? ramArg = "4096";
string? gameDirArg = null;
string? gcArg = null;
string? jvmArgsArg = null;
string? javaPathArg = null;

for (var i = 0; i < args.Length; i++)
{
    switch (args[i])
    {
        case "--access-token":
          if (i + 1 < args.Length) accessTokenArg = args[++i];
            break;
        case "--uuid":
         if (i + 1 < args.Length) uuidArg = args[++i];
            break;
        case "--launch":
        case "-l":
            if (i + 1 < args.Length) versionArg = args[++i];
            break;
        case "--loader":
            if (i + 1 < args.Length) loaderArg = args[++i];
            break;
        case "--loader-version":
            if (i + 1 < args.Length) loaderVersionArg = args[++i];
            break;
        case "--username":
        case "-u":
            if (i + 1 < args.Length) usernameArg = args[++i];
            break;
        case "--ram":
            if (i + 1 < args.Length) ramArg = args[++i];
            break;
        case "--game-dir":
            if (i + 1 < args.Length) gameDirArg = args[++i];
            break;
        case "--gc":
            if (i + 1 < args.Length) gcArg = args[++i];
            break;
        case "--jvm-args":
            if (i + 1 < args.Length) jvmArgsArg = args[++i];
            break;
        case "--java-path":
            if (i + 1 < args.Length) javaPathArg = args[++i];
            break;
        case "--help":
        case "-h":
            Emit("info", "Usage: CoreEngine.exe --launch <version> --loader <loader> --loader-version <ver> --username <name> --ram <mb> --game-dir <path> --gc <gc> --jvm-args <args> --java-path <path>");
            return 0;
        default:
            if (!args[i].StartsWith("-") && versionArg is null)
                versionArg = args[i];
            break;
    }
}

if (versionArg is null)
{
    Emit("error", "Не указана версия. Использование: --launch <version> --loader <loader> --username <name>");
    return 1;
}

try
{
    int ramMb = int.TryParse(ramArg, out var parsedRam) ? parsedRam : 4096;
    var manager = new VersionManager();

    var progress = new Progress<DownloadProgressSink>(p =>
        Emit(p.Status, p.Message, p.Percent, versionArg));

    Emit("info", $"Подготовка {versionArg} ({loaderArg})...", 5, versionArg);
    if (!string.IsNullOrEmpty(jvmArgsArg)) Emit("info", $"JVM аргументы: {jvmArgsArg}");
    if (!string.IsNullOrEmpty(javaPathArg)) Emit("info", $"Java: {javaPathArg}");

    if (!string.IsNullOrEmpty(loaderVersionArg) && loaderVersionArg != "Автоматически (Рекомендуемая)")
    {
         Emit("info", $"Используется версия загрузчика: {loaderVersionArg}");
    }

    string actualVersionId = await manager.InstallVersionAsync(versionArg, loaderArg, loaderVersionArg, progress);

    Emit("info", "Запуск игры...", 95, actualVersionId);

int pid = await manager.LaunchAsync(actualVersionId, versionArg, usernameArg, accessTokenArg, uuidArg, ramMb, gameDirArg, gcArg, jvmArgsArg, javaPathArg, progress);

    EmitPid(pid);
    Emit("success", "Игра запущена!", 100, actualVersionId);
    return 0;
}
catch (Exception ex)
{
    Emit("error", $"Ошибка: {ex.Message}");
    Console.Error.WriteLine($"[CoreEngine] Exception: {ex}");
    return 3;
}