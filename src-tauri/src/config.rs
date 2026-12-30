use std::path::PathBuf;
use std::fs;
use tauri::command;

pub fn get_launcher_dir() -> PathBuf {
    let appdata = std::env::var("APPDATA").unwrap_or_default();
    let mut path = PathBuf::from(appdata);
    path.push("OverlookLauncher");
    if !path.exists() { let _ = fs::create_dir_all(&path); }
    path
}

pub fn get_instances_dir() -> PathBuf {
    let mut path = get_launcher_dir();
    path.push("instances");
    if !path.exists() { let _ = fs::create_dir_all(&path); }
    path
}

pub fn get_assets_dir() -> PathBuf {
    let mut path = get_launcher_dir();
    path.push("assets");
    if !path.exists() { let _ = fs::create_dir_all(&path); }
    path
}

pub fn get_logs_dir() -> PathBuf {
    let mut path = get_launcher_dir();
    path.push("logs");
    if !path.exists() { let _ = fs::create_dir_all(&path); }
    path
}

pub fn get_config_path() -> PathBuf {
    let mut path = get_launcher_dir();
    path.push("config.json");
    path
}

pub fn get_launcher_log_path() -> PathBuf {
    get_logs_dir().join("launcher.log")
}

#[command]
pub fn save_config(key: String, value: String) -> Result<(), String> {
    let path = get_config_path();
    let mut config: serde_json::Value = if path.exists() {
        let content = fs::read_to_string(&path).unwrap_or_default();
        serde_json::from_str(&content).unwrap_or(serde_json::json!({}))
    } else {
        serde_json::json!({})
    };

    config[&key] = serde_json::Value::String(value);
    let pretty = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    fs::write(path, pretty).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn load_config(key: String) -> Option<String> {
    let path = get_config_path();
    if path.exists() {
        if let Ok(content) = fs::read_to_string(path) {
            if let Ok(config) = serde_json::from_str::<serde_json::Value>(&content) {
                return config.get(&key).and_then(|v| v.as_str()).map(|s| s.to_string());
            }
        }
    }
    None
}