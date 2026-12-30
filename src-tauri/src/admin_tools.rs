use std::fs;
use std::path::PathBuf;
use serde::Serialize;
use tauri::command;
use crate::config::{get_instances_dir, get_launcher_dir, get_logs_dir, get_config_path};
use crate::utils::http_client;
#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[derive(Serialize)]
pub struct LauncherOverview {
    pub instances: usize,
    pub mods_total: usize,
    pub instances_bytes: u64,
    pub cache_bytes: u64,
    pub logs_bytes: u64,
    pub launcher_bytes: u64,
    pub data_dir: String,
}

#[derive(Serialize)]
pub struct InstanceAudit {
    pub id: String,
    pub name: String,
    pub version: String,
    pub loader: String,
    pub mods: usize,
    pub disabled_mods: usize,
    pub duplicates: usize,
    pub bytes: u64,
    pub version_installed: bool,
}

fn directory_size(path: &std::path::Path) -> u64 {
    let mut total = 0u64;
    if let Ok(entries) = fs::read_dir(path) {
        for entry in entries.flatten() {
            let meta = match entry.metadata() { Ok(value) => value, Err(_) => continue };
            if meta.is_dir() {
                total += directory_size(&entry.path());
            } else {
                total += meta.len();
            }
        }
    }
    total
}

fn cache_dir() -> PathBuf {
    let mut path = std::env::temp_dir();
    path.push("overlook_launcher_cache");
    path
}

#[command]
pub fn get_launcher_overview() -> LauncherOverview {
    let instances_dir = get_instances_dir();
    let mut instances = 0usize;
    let mut mods_total = 0usize;
    if let Ok(entries) = fs::read_dir(&instances_dir) {
        for entry in entries.flatten() {
            if !entry.path().is_dir() { continue; }
            instances += 1;
            let mods_dir = entry.path().join("mods");
            if let Ok(mods) = fs::read_dir(mods_dir) {
                mods_total += mods.flatten().filter(|item| {
                    let name = item.file_name().to_string_lossy().to_lowercase();
                    name.ends_with(".jar") || name.ends_with(".jar.disabled")
                }).count();
            }
        }
    }
    let logs_dir = get_logs_dir();
    LauncherOverview {
        instances,
        mods_total,
        instances_bytes: directory_size(&instances_dir),
        cache_bytes: directory_size(&cache_dir()),
        logs_bytes: directory_size(&logs_dir),
        launcher_bytes: directory_size(&get_launcher_dir()),
        data_dir: get_launcher_dir().to_string_lossy().to_string(),
    }
}

#[command]
pub fn clear_launcher_cache() -> Result<u64, String> {
    let dir = cache_dir();
    let freed = directory_size(&dir);
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    Ok(freed)
}

#[command]
pub fn audit_instances() -> Vec<InstanceAudit> {
    let mut result = Vec::new();
    let instances_dir = get_instances_dir();
    let shared_versions = PathBuf::from(std::env::var("APPDATA").unwrap_or_default()).join(".minecraft").join("versions");
    if let Ok(entries) = fs::read_dir(&instances_dir) {
        for entry in entries.flatten() {
            let dir = entry.path();
            if !dir.is_dir() { continue; }
            let config_path = dir.join("instance.json");
            let config_text = match fs::read_to_string(&config_path) { Ok(value) => value, Err(_) => continue };
            let config: serde_json::Value = match serde_json::from_str(&config_text) { Ok(value) => value, Err(_) => continue };
            let mods_dir = dir.join("mods");
            let mut enabled = 0usize;
            let mut disabled = 0usize;
            let mut ids: Vec<String> = Vec::new();
            if let Ok(mods) = fs::read_dir(&mods_dir) {
                for item in mods.flatten() {
                    let name = item.file_name().to_string_lossy().to_lowercase();
                    if name.ends_with(".jar") { enabled += 1; ids.push(name.replace(".jar", "").split('-').next().unwrap_or("").to_string()); }
                    else if name.ends_with(".jar.disabled") { disabled += 1; }
                }
            }
            ids.sort();
            let mut duplicates = 0usize;
            let mut previous = String::new();
            for id in &ids {
                if !id.is_empty() && id == &previous { duplicates += 1; }
                previous = id.clone();
            }
            let version = config.get("version").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let version_installed = shared_versions.join(&version).exists() || dir.join("versions").join(&version).exists();
            result.push(InstanceAudit {
                id: config.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                name: config.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                version,
                loader: config.get("loader").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                mods: enabled,
                disabled_mods: disabled,
                duplicates,
                bytes: directory_size(&dir),
                version_installed,
            });
        }
    }
    result.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    result
}

#[command]
pub fn cleanup_old_logs(days: u64) -> Result<usize, String> {
    let cutoff = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|value| value.as_secs())
        .unwrap_or(0)
        .saturating_sub(days.saturating_mul(86_400));
    let mut removed = 0usize;
    let logs_dir = get_logs_dir();
    if let Ok(entries) = fs::read_dir(&logs_dir) {
        for entry in entries.flatten() {
            let meta = match entry.metadata() { Ok(value) => value, Err(_) => continue };
            let modified = meta.modified().ok()
                .and_then(|value| value.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|value| value.as_secs())
                .unwrap_or(0);
            if modified < cutoff && fs::remove_file(entry.path()).is_ok() { removed += 1; }
        }
    }
    Ok(removed)
}

#[command]
pub fn read_config_raw() -> String {
    fs::read_to_string(get_config_path()).unwrap_or_else(|_| "{}".to_string())
}

#[command]
pub fn write_config_raw(content: String) -> Result<(), String> {
    serde_json::from_str::<serde_json::Value>(&content).map_err(|e| format!("Некорректный JSON: {}", e))?;
    fs::write(get_config_path(), content).map_err(|e| e.to_string())
}

#[command]
pub fn set_all_mods(instance_id: String, enabled: bool) -> Result<usize, String> {
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    let mut changed = 0usize;
    if let Ok(entries) = fs::read_dir(&mods_dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            let target = if enabled {
                if name.ends_with(".jar.disabled") { Some(name.replace(".jar.disabled", ".jar")) } else { None }
            } else {
                if name.ends_with(".jar") { Some(format!("{}.disabled", name)) } else { None }
            };
            if let Some(target_name) = target {
                if fs::rename(entry.path(), mods_dir.join(target_name)).is_ok() { changed += 1; }
            }
        }
    }
    Ok(changed)
}

#[command]
pub fn open_launcher_data_dir() -> Result<(), String> {
    tauri_plugin_opener::open_path(get_launcher_dir().to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())
}

#[command]
pub async fn fetch_remote_json(url: String) -> Result<String, String> {
    if !url.starts_with("https://") { return Err("Разрешены только HTTPS-адреса".to_string()); }
    let client = http_client();
    let res = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() { return Err(format!("HTTP {}", res.status())); }
    res.text().await.map_err(|e| e.to_string())
}


#[derive(Serialize)]
pub struct CoreHealth {
    pub dotnet_installed: bool,
    pub dotnet_version: String,
    pub data_writable: bool,
    pub network_ok: bool,
    pub network_detail: String,
    pub antivirus: String,
    pub sidecar_present: bool,
    pub sidecar_path: String,
}

#[command]
pub async fn core_health_check(app: tauri::AppHandle) -> CoreHealth {
    let mut dotnet_installed = false;
    let mut dotnet_version = String::new();
    for command in ["dotnet"] {
        if let Ok(output) = std::process::Command::new(command)
            .arg("--version")
            .creation_flags(0x08000000)
            .output()
        {
            if output.status.success() {
                dotnet_installed = true;
                dotnet_version = String::from_utf8_lossy(&output.stdout).trim().to_string();
            }
        }
    }
    if !dotnet_installed {
        dotnet_version = "не найден (используется self-contained ядро)".to_string();
    }

    let data_dir = get_launcher_dir();
    let probe = data_dir.join(".health_probe");
    let data_writable = fs::write(&probe, b"ok").is_ok();
    let _ = fs::remove_file(&probe);

    let client = http_client();
    let (network_ok, network_detail) = match client
        .get("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
        .send()
        .await
    {
        Ok(res) => (res.status().is_success(), format!("Mojang: HTTP {}", res.status())),
        Err(err) => (false, format!("Сеть недоступна: {}", err)),
    };

    let antivirus = detect_antivirus();
    let sidecar_path = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(|dir| dir.join("NewLauncher.exe").to_string_lossy().to_string()))
        .unwrap_or_default();
    let sidecar_present = !sidecar_path.is_empty() && std::path::Path::new(&sidecar_path).exists();
    let _ = app;

    CoreHealth {
        dotnet_installed,
        dotnet_version,
        data_writable,
        network_ok,
        network_detail,
        antivirus,
        sidecar_present,
        sidecar_path,
    }
}

fn detect_antivirus() -> String {
    let output = std::process::Command::new("powershell")
        .args(["-NoProfile", "-Command", "Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct | Select-Object -ExpandProperty displayName"])
        .creation_flags(0x08000000)
        .output();
    match output {
        Ok(result) => {
            let text = String::from_utf8_lossy(&result.stdout).trim().to_string();
            if text.is_empty() { "не обнаружен".to_string() } else { text.replace('\r', "").replace('\n', ", ") }
        }
        Err(_) => "не удалось определить".to_string(),
    }
}


#[command]
pub fn export_ui_diagnostics(content: String) -> Result<String, String> {
    let dir = get_launcher_dir().join("reports");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|value| value.as_secs())
        .unwrap_or(0);
    let path = dir.join(format!("ui_diagnostics_{}.json", stamp));
    fs::write(&path, content).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

#[command]
pub fn capture_window_screenshot() -> Result<String, String> {
    let dir = get_launcher_dir().join("reports");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|value| value.as_secs())
        .unwrap_or(0);
    let path = dir.join(format!("ui_screenshot_{}.png", stamp));
    let script = format!(
        "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $bmp.Save('{}',[System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()",
        path.to_string_lossy().replace('\'', "''")
    );
    let output = std::process::Command::new("powershell")
        .args(["-NoProfile", "-Command", &script])
        .creation_flags(0x08000000)
        .output()
        .map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).to_string());
    }
    Ok(path.to_string_lossy().to_string())
}

#[command]
pub fn log_admin_action(action: String) -> Result<(), String> {
    let path = get_launcher_dir().join("admin_actions.log");
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|value| value.as_secs())
        .unwrap_or(0);
    use std::io::Write;
    let mut file = fs::OpenOptions::new().create(true).append(true).open(path).map_err(|e| e.to_string())?;
    writeln!(file, "[{}] {}", stamp, action).map_err(|e| e.to_string())
}

#[command]
pub fn read_admin_actions() -> Vec<String> {
    let path = get_launcher_dir().join("admin_actions.log");
    match fs::read_to_string(path) {
        Ok(text) => {
            let mut lines: Vec<String> = text.lines().map(|line| line.to_string()).collect();
            lines.reverse();
            lines.truncate(200);
            lines
        }
        Err(_) => Vec::new(),
    }
}
