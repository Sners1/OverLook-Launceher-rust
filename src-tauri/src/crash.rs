use std::fs;
use std::path::PathBuf;
use serde::{Serialize, Deserialize};
use tauri::command;
use tauri::Emitter;

use crate::config::{get_launcher_dir, get_instances_dir, save_config};
use crate::logs::launcher_log;

const DEFAULT_SIGNATURES_JSON: &str = r#"{
  "version": 1,
  "signatures": [
    {
      "id": "oom_java_heap",
      "title": "Не хватило памяти (OutOfMemoryError)",
      "description": "Игра упёрлась в лимит -Xmx. Увеличь ОЗУ в настройках инстанса или закрой тяжёлые приложения.",
      "patterns": ["java.lang.OutOfMemoryError", "There is insufficient memory", "Could not reserve enough space for object heap", "GC overhead limit exceeded"],
      "match_mode": "any",
      "context": { "exit_codes": [1, -1, 137], "loaders": ["forge", "fabric", "neoforge", "vanilla", "quilt"] },
      "actions": [
        { "label": "Увеличить ОЗУ до рекомендуемого", "run": "set --ram auto" },
        { "label": "Открыть настройки инстанса", "run": "browse --folder instance-settings" }
      ]
    },
    {
      "id": "missing_fabric_api",
      "title": "Не найден Fabric API",
      "description": "Мод требует Fabric API, но он не установлен. Скачай его с Modrinth и положи в папку mods.",
      "patterns": ["fabric-api is missing", "Fabric API is required", "requires fabric-api", "net.fabricmc.fabric.api", "FabricLoader.*fabric-api", "Fabric API is not installed"],
      "match_mode": "any",
      "context": { "loaders": ["fabric", "quilt"] },
      "actions": [
        { "label": "Скачать Fabric API с Modrinth", "run": "browse --www https://modrinth.com/mod/fabric-api/versions" },
        { "label": "Открыть папку mods", "run": "browse --folder mods" }
      ]
    },
    {
      "id": "missing_mod_dependency",
      "title": "Отсутствует зависимость мода",
      "description": "Какой-то мод требует другой мод (например, Sodium требует Indium на NeoForge, или GeckoLib). Проверь лог и скачай недостающий мод.",
      "patterns": ["Missing or unsupported mandatory dependencies", "requires any version of", "Missing dependencies:", "NoClassDefFoundError", "ModResolutionException", "MissingDependencyException", "ClassNotFoundException"],
      "match_mode": "any",
      "context": {},
      "actions": [
        { "label": "Открыть папку mods", "run": "browse --folder mods" },
        { "label": "Поиск мода на Modrinth", "run": "browse --www https://modrinth.com/mods" }
      ]
    },
    {
      "id": "java_not_found",
      "title": "Java не найдена или сломана",
      "description": "Java не установлена или путь к ней неверный. Скачай Adoptium Temurin (JDK) и укажи путь в настройках.",
      "patterns": ["java is not recognized", "Could not find Java", "No Java executable found", "NoSuchFileException.*java", "Error: could not open.*jvm.cfg"],
      "match_mode": "any",
      "context": {},
      "actions": [
        { "label": "Скачать Java 21 (Adoptium)", "run": "browse --www https://adoptium.net/temurin/releases/" },
        { "label": "Открыть настройки инстанса", "run": "browse --folder instance-settings" }
      ]
    },
    {
      "id": "out_of_disk",
      "title": "Не хватает места на диске",
      "description": "На диске, где установлен лаунчер, закончилось место. Освободи хотя бы 1-2 ГБ.",
      "patterns": ["No space left on device", "There is not enough space on the disk", "not enough disk space", "Insufficient disk space"],
      "match_mode": "any",
      "context": {},
      "actions": [
        { "label": "Открыть папку лаунчера", "run": "browse --folder launcher-root" }
      ]
    },
    {
      "id": "opengl_too_old",
      "title": "Слишком старые драйвера видеокарты",
      "description": "OpenGL слишком старый. Скачай свежие драйвера у производителя видеокарты.",
      "patterns": ["OpenGL 3.2 or newer is required", "OpenGL is too old", "OpenGL context could not be created", "org.lwjgl.opengl.GLException", "GLFW error"],
      "match_mode": "any",
      "context": {},
      "actions": [
        { "label": "Скачать драйвер NVIDIA", "run": "browse --www https://www.nvidia.ru/Download/index.aspx" },
        { "label": "Скачать драйвер AMD", "run": "browse --www https://www.amd.com/en/support" },
        { "label": "Скачать драйвер Intel", "run": "browse --www https://www.intel.ru/content/www/ru/ru/download-center/home.html" }
      ]
    },
    {
      "id": "forge_crash_generic",
      "title": "Forge упал на старте",
      "description": "Лоадер Forge не смог загрузиться. Скорее всего, проблема в моде или в несовместимости версий.",
      "patterns": ["Forge mod loading failed", "ModLoadingException", "net.minecraftforge.fml.LoadingFailedException", "cpw.mods.modlauncher.Launcher"],
      "match_mode": "any",
      "context": { "loaders": ["forge"] },
      "actions": [
        { "label": "Открыть папку mods", "run": "browse --folder mods" },
        { "label": "Открыть папку логов", "run": "browse --folder logs" }
      ]
    },
    {
      "id": "neoforge_crash_generic",
      "title": "NeoForge упал на старте",
      "description": "Лоадер NeoForge не смог загрузиться. Проверь совместимость модов.",
      "patterns": ["net.neoforged.fml.LoadingFailedException", "net.neoforged.neoforgespi.transformation", "ModLoadingException"],
      "match_mode": "any",
      "context": { "loaders": ["neoforge"] },
      "actions": [
        { "label": "Открыть папку mods", "run": "browse --folder mods" },
        { "label": "Открыть папку логов", "run": "browse --folder logs" }
      ]
    },
    {
      "id": "fabric_crash_generic",
      "title": "Fabric упал на старте",
      "description": "Fabric Loader не смог загрузиться. Проверь совместимость модов и наличие Fabric API.",
      "patterns": ["net.fabricmc.loader.impl.FormattedException", "Fabric Loader has crashed", "InvalidInjectionException"],
      "match_mode": "any",
      "context": { "loaders": ["fabric", "quilt"] },
      "actions": [
        { "label": "Открыть папку mods", "run": "browse --folder mods" },
        { "label": "Скачать Fabric API", "run": "browse --www https://modrinth.com/mod/fabric-api/versions" }
      ]
    },
    {
      "id": "duplicate_mods",
      "title": "Дубликаты модов",
      "description": "В папке mods найдены несколько версий одного мода. Удали старую версию.",
      "patterns": ["Duplicate mod", "duplicate mods detected", "Found multiple candidates for", "DuplicateModsFoundException"],
      "match_mode": "any",
      "context": {},
      "actions": [
        { "label": "Открыть папку mods", "run": "browse --folder mods" }
      ]
    },
    {
      "id": "corrupted_library",
      "title": "Повреждённые файлы игры",
      "description": "Один из файлов библиотеки или версии игры повреждён. Запусти проверку целостности.",
      "patterns": ["Invalid or corrupt jarfile", "zip END header not found", "Invalid signature file digest", "Error while extracting"],
      "match_mode": "any",
      "context": {},
      "actions": [
        { "label": "Проверить целостность инстанса", "run": "force-update" }
      ]
    }
  ]
}"#;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CrashContext {
    #[serde(default)]
    pub os: Vec<String>,
    #[serde(default)]
    pub exit_codes: Vec<i32>,
    #[serde(default)]
    pub arch: Vec<String>,
    #[serde(default)]
    pub java_min: Option<u32>,
    #[serde(default)]
    pub java_max: Option<u32>,
    #[serde(default)]
    pub loaders: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CrashAction {
    pub label: String,
    pub run: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CrashSignature {
    pub id: String,
    pub title: String,
    pub description: String,
    pub patterns: Vec<String>,
    pub match_mode: String,
    pub context: CrashContext,
    pub actions: Vec<CrashAction>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SignaturesFile {
    pub version: u32,
    pub signatures: Vec<CrashSignature>,
}

#[derive(Debug, Serialize, Clone)]
pub struct CrashMatch {
    pub id: String,
    pub title: String,
    pub description: String,
    pub actions: Vec<CrashAction>,
}

fn get_signatures_path() -> PathBuf {
    get_launcher_dir().join("signatures.json")
}

fn ensure_signatures_file() -> Result<(), String> {
    let path = get_signatures_path();
    if !path.exists() {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        fs::write(&path, DEFAULT_SIGNATURES_JSON)
            .map_err(|e| format!("Не удалось создать signatures.json: {}", e))?;
        launcher_log(&format!("Created default signatures.json at {:?}", path));
    }
    Ok(())
}

fn load_signatures() -> Vec<CrashSignature> {
    let _ = ensure_signatures_file();
    let path = get_signatures_path();
    let content = match fs::read_to_string(&path) {
        Ok(c) => c,
        Err(e) => {
            launcher_log(&format!("[CRASH] Failed to read signatures.json: {}", e));
            return vec![];
        }
    };
    match serde_json::from_str::<SignaturesFile>(&content) {
        Ok(f) => f.signatures,
        Err(e) => {
            launcher_log(&format!("[CRASH] Failed to parse signatures.json: {}", e));
            vec![]
        }
    }
}

fn context_matches(ctx: &CrashContext, exit_code: Option<i32>, loader: Option<&str>, java_version: Option<u32>) -> bool {
    if !ctx.exit_codes.is_empty() {
        if let Some(code) = exit_code {
            if !ctx.exit_codes.contains(&code) {
                return false;
            }
        }
    }

    if !ctx.loaders.is_empty() {
        if let Some(l) = loader {
            let lc = l.to_lowercase();
            if !ctx.loaders.iter().any(|x| x.to_lowercase() == lc) {
                return false;
            }
        } else {
            return false;
        }
    }

    if let Some(jv) = java_version {
        if let Some(min) = ctx.java_min {
            if jv < min { return false; }
        }
        if let Some(max) = ctx.java_max {
            if jv > max { return false; }
        }
    }

    true
}

fn pattern_matches(sig: &CrashSignature, logs: &str) -> bool {
    if sig.patterns.is_empty() { return false; }

    let match_one = |p: &str| -> bool {
        if let Ok(re) = regex::Regex::new(p) {
            re.is_match(logs)
        } else {
            logs.contains(p)
        }
    };

    match sig.match_mode.as_str() {
        "all" => sig.patterns.iter().all(|p| match_one(p)),
        _ => sig.patterns.iter().any(|p| match_one(p)),
    }
}

#[command]
pub fn match_crash(
    logs: String,
    exit_code: Option<i32>,
    loader: Option<String>,
    java_version: Option<u32>,
) -> Vec<CrashMatch> {
    let signatures = load_signatures();
    let mut matches = Vec::new();

    for sig in &signatures {
        if !context_matches(&sig.context, exit_code, loader.as_deref(), java_version) {
            continue;
        }
        if pattern_matches(sig, &logs) {
            launcher_log(&format!("[CRASH] Matched signature: {}", sig.id));
            matches.push(CrashMatch {
                id: sig.id.clone(),
                title: sig.title.clone(),
                description: sig.description.clone(),
                actions: sig.actions.clone(),
            });
        }
    }

    launcher_log(&format!("[CRASH] Total matches: {}", matches.len()));
    matches
}

fn parse_action(s: &str) -> Option<(String, Vec<String>)> {
    let parts: Vec<&str> = s.split_whitespace().collect();
    if parts.is_empty() { return None; }
    let kind = parts[0].to_string();
    let args = parts[1..].iter().map(|x| x.to_string()).collect();
    Some((kind, args))
}

fn set_options_txt(instance_id: Option<&str>, key: &str, value: &str) -> Result<(), String> {
    let path = match instance_id {
        Some(id) => get_instances_dir().join(id).join("options.txt"),
        None => PathBuf::from(std::env::var("APPDATA").unwrap_or_default()).join(".minecraft").join("options.txt"),
    };

    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }

    let mut lines: Vec<String> = if path.exists() {
        fs::read_to_string(&path).unwrap_or_default().lines().map(|s| s.to_string()).collect()
    } else {
        Vec::new()
    };

    let prefix = format!("{}:", key);
    let mut found = false;
    for line in lines.iter_mut() {
        if line.starts_with(&prefix) {
            *line = format!("{}:{}", key, value);
            found = true;
            break;
        }
    }
    if !found {
        lines.push(format!("{}:{}", key, value));
    }

    let content = lines.join("\n") + "\n";
    fs::write(&path, content).map_err(|e| e.to_string())?;
    Ok(())
}

fn update_ram_in_instance(instance_id: &str, ram_mb: u64) -> Result<(), String> {
    let dir = get_instances_dir().join(instance_id);
    let cfg = dir.join("instance.json");
    if !cfg.exists() {
        return Err("instance.json не найден".to_string());
    }
    let content = fs::read_to_string(&cfg).map_err(|e| e.to_string())?;
    let mut val: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    val["ram"] = serde_json::Value::Number(serde_json::Number::from(ram_mb));
    fs::write(&cfg, serde_json::to_string_pretty(&val).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub async fn run_crash_action(
    app: tauri::AppHandle,
    action: String,
    instance_id: Option<String>,
    loader: Option<String>,
) -> Result<(), String> {
    launcher_log(&format!("[CRASH-ACTION] {}", action));

    let parsed = parse_action(&action).ok_or_else(|| "Пустое действие".to_string())?;
    let (kind, args) = parsed;

    match kind.as_str() {
        "browse" => {
            if args.len() < 2 {
                return Err("browse требует --www/--folder <value>".to_string());
            }
            let target = &args[0];
            let value = &args[1];
            match target.as_str() {
                "--www" => {
                    tauri_plugin_opener::open_url(value, None::<&str>).map_err(|e| e.to_string())?;
                }
                "--folder" => match value.as_str() {
                    "mods" | "saves" | "logs" | "config" | "resourcepacks" | "shaderpacks" => {
                        let base = match &instance_id {
                            Some(id) => get_instances_dir().join(id),
                            None => PathBuf::from(std::env::var("APPDATA").unwrap_or_default()).join(".minecraft"),
                        };
                        let p = base.join(value);
                        if !p.exists() { let _ = fs::create_dir_all(&p); }
                        tauri_plugin_opener::open_path(p.to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())?;
                    }
                    "launcher-root" => {
                        tauri_plugin_opener::open_path(get_launcher_dir().to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())?;
                    }
                    "instance-settings" => {
                        if let Some(id) = &instance_id {
                            let _ = app.emit("crash-open-instance-settings", id.clone());
                        } else {
                            let _ = app.emit("crash-open-launcher-settings", ());
                        }
                    }
                    _ => return Err(format!("Неизвестная папка: {}", value)),
                },
                _ => return Err(format!("Неизвестный browse target: {}", target)),
            }
        }
        "set" => {
            if args.len() < 2 {
                return Err("set требует --ram <value>".to_string());
            }
            let target = &args[0];
            let value = &args[1];
            if target == "--ram" {
                let ram_mb: u64 = if value == "auto" {
                    let info = crate::memory::get_recommended_memory(
                        loader.clone(),
                        None,
                    );
                    info.recommended_mb
                } else {
                    value.parse::<u64>().map_err(|_| "Неверное значение RAM".to_string())?
                };

                if let Some(id) = &instance_id {
                    update_ram_in_instance(id, ram_mb)?;
                    launcher_log(&format!("[CRASH-ACTION] Set RAM to {} MB in instance {}", ram_mb, id));
                } else {
                    save_config("mc_ram".to_string(), ram_mb.to_string())?;
                    launcher_log(&format!("[CRASH-ACTION] Set global RAM to {} MB", ram_mb));
                }
            } else {
                return Err(format!("Неизвестный set: {}", target));
            }
        }
        "option" => {
            if args.len() < 2 {
                return Err("option требует --<key> <value>".to_string());
            }
            let key = args[0].trim_start_matches("--");
            let value = &args[1];
            set_options_txt(instance_id.as_deref(), key, value)?;
            launcher_log(&format!("[CRASH-ACTION] Set options.txt {}={}", key, value));
        }
        "force-update" => {
            let id = instance_id.ok_or_else(|| "force-update требует инстанс".to_string())?;
            crate::modpacks::verify_instance_files(app.clone(), id).await?;
        }
        _ => return Err(format!("Неизвестное действие: {}", kind)),
    }

    Ok(())
}