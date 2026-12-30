use std::fs;
use std::io::Write;
use std::path::PathBuf;
use tauri::command;

use crate::config::{get_logs_dir, get_launcher_log_path, get_instances_dir};

const MAX_LOG_BYTES: u64 = 2 * 1024 * 1024;
const KEEP_LOG_BYTES: usize = 512 * 1024;

fn rotate_if_needed(path: &PathBuf) {
    let Ok(meta) = fs::metadata(path) else { return };
    if meta.len() <= MAX_LOG_BYTES { return; }
    let Ok(content) = fs::read_to_string(path) else { return };
    let keep = if content.len() > KEEP_LOG_BYTES {
        let mut start = content.len() - KEEP_LOG_BYTES;
        while start < content.len() && !content.is_char_boundary(start) { start += 1; }
        content[start..].to_string()
    } else {
        content
    };
    let _ = fs::write(path, format!("--- log rotated ---\n{}", keep));
}

pub fn launcher_log(msg: &str) {
    let path = get_launcher_log_path();
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let line = format!("[{}] {}\n", secs, msg);
    rotate_if_needed(&path);
    if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(&path) {
        let _ = f.write_all(line.as_bytes());
    }
}

#[command]
pub fn log_launcher(message: String) {
    launcher_log(&message);
}

#[command]
pub fn get_launcher_log_path_cmd() -> String {
    get_launcher_log_path().to_string_lossy().to_string()
}

#[command]
pub fn open_launcher_log() -> Result<(), String> {
    let path = get_launcher_log_path();
    if !path.exists() {
        let _ = fs::write(&path, "");
    }
    tauri_plugin_opener::open_path(path.to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn open_launcher_log_dir() -> Result<(), String> {
    let dir = get_logs_dir();
    tauri_plugin_opener::open_path(dir.to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn save_crash_bundle(instance_id: Option<String>) -> Result<String, String> {
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let bundle_dir = match &instance_id {
        Some(id) => get_instances_dir().join(id).join("crashes").join(format!("crash_{}", timestamp)),
        None => get_logs_dir().join(format!("crash_{}", timestamp)),
    };
    fs::create_dir_all(&bundle_dir).map_err(|e| e.to_string())?;

    let log_path = get_launcher_log_path();
    if log_path.exists() {
        let _ = fs::copy(&log_path, bundle_dir.join("launcher.log"));
    }

    let game_dir = match &instance_id {
        Some(id) => get_instances_dir().join(id),
        None => PathBuf::from(std::env::var("APPDATA").unwrap_or_default()).join(".minecraft"),
    };

    let crash_reports = game_dir.join("crash-reports");
    if crash_reports.exists() {
        if let Ok(entries) = fs::read_dir(&crash_reports) {
            for entry in entries.flatten() {
                if entry.path().is_file() {
                    if let Some(name) = entry.file_name().to_str() {
                        let _ = fs::copy(entry.path(), bundle_dir.join(format!("crash-report_{}", name)));
                    }
                }
            }
        }
    }

    let latest_log = game_dir.join("logs").join("latest.log");
    if latest_log.exists() {
        let _ = fs::copy(&latest_log, bundle_dir.join("latest.log"));
    }

    launcher_log(&format!("Saved crash bundle to {:?}", bundle_dir));

    Ok(bundle_dir.to_string_lossy().to_string())
}

#[command]
pub fn read_logs(id: String) -> Result<String, String> {
    let inst_dir = get_instances_dir().join(&id);
    let appdata = std::env::var("APPDATA").unwrap_or_default();

    let candidates = vec![
        inst_dir.join("logs").join("latest.log"),
        inst_dir.join(".minecraft").join("logs").join("latest.log"),
        inst_dir.join("minecraft").join("logs").join("latest.log"),
        PathBuf::from(&appdata).join(".minecraft").join("logs").join("latest.log"),
    ];

    for path in candidates {
        if path.exists() {
            if let Ok(content) = fs::read_to_string(&path) {
                if !content.trim().is_empty() {
                    return Ok(content);
                }
            }
        }
    }

    Ok(String::new())
}

#[command]
pub fn clear_logs(id: String) -> Result<(), String> {
    let inst_log = get_instances_dir().join(&id).join("logs").join("latest.log");
    let global_log = PathBuf::from(std::env::var("APPDATA").unwrap_or_default()).join(".minecraft").join("logs").join("latest.log");

    if inst_log.exists() { let _ = fs::remove_file(inst_log); }
    if global_log.exists() { let _ = fs::remove_file(global_log); }
    Ok(())
}

#[command]
pub fn open_instance_logs(instance_id: Option<String>) -> Result<(), String> {
    let dir = match instance_id {
        Some(id) => get_instances_dir().join(id).join("logs"),
        None => std::path::PathBuf::from(std::env::var("APPDATA").unwrap_or_default()).join(".minecraft").join("logs"),
    };
    if !dir.exists() { let _ = fs::create_dir_all(&dir); }
    tauri_plugin_opener::open_path(dir.to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())?;
    Ok(())
}
