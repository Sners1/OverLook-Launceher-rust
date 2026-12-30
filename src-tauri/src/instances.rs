use std::path::PathBuf;
use std::fs;
use tauri::command;
use fs_extra::dir::{copy, CopyOptions};
use zip::write::FileOptions;

use crate::config::{get_instances_dir, get_assets_dir};
use crate::models::Instance;
use crate::utils::{sanitize_instance_id, png_to_ico};
use crate::logs::launcher_log;

const MAX_FILE_BYTES: u64 = 150 * 1024 * 1024;

#[command]
pub fn get_instances() -> Vec<Instance> {
    let mut instances = Vec::new();
    let dir = get_instances_dir();
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            if entry.path().is_dir() {
                let config_path = entry.path().join("instance.json");
                if config_path.exists() {
                    if let Ok(content) = fs::read_to_string(&config_path) {
                        if let Ok(mut inst) = serde_json::from_str::<Instance>(&content) {
                            if !inst.icon.is_empty() && !PathBuf::from(&inst.icon).exists() {
                                inst.icon = String::new();
                                let _ = fs::write(&config_path, serde_json::to_string(&inst).unwrap());
                            }
                            instances.push(inst);
                        }
                    }
                }
            }
        }
    }
    instances
}

#[command]
pub async fn create_instance(name: String, version: String, loader: String) -> Result<Instance, String> {
    let base_id = sanitize_instance_id(&name);
    let mut id = base_id.clone();
    let mut counter = 1;
    while get_instances_dir().join(&id).exists() {
        id = format!("{}_{}", base_id, counter);
        counter += 1;
    }

    let dir = get_instances_dir().join(&id);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let timestamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis();
    let file_name = format!("icon_{}.png", timestamp);
    let icon_path = dir.join(&file_name);

    let icon_url = "https://mcheads.ru/heads/medium/front/powq.png";
    let icon_saved = if let Ok(resp) = reqwest::get(icon_url).await {
        if let Ok(bytes) = resp.bytes().await {
            fs::write(&icon_path, bytes).is_ok()
        } else { false }
    } else { false };

    let icon_value = if icon_saved { icon_path.to_string_lossy().to_string() } else { String::new() };

    let inst = Instance {
        id: id.clone(),
        name: name.clone(),
        version,
        loader,
        loader_version: "".to_string(),
        icon: icon_value,
        ram: 4096,
        java_path: "".to_string(),
        group: "Без группы".to_string(),
        gc: "".to_string(),
        jvm_args: "".to_string(),
        notes: "".to_string(),
        favorite: false,
        tags: Vec::new(),
        sort_order: 0,
        wallpaper_preset: String::new(),
    };

    let config_path = dir.join("instance.json");
    fs::write(&config_path, serde_json::to_string(&inst).unwrap()).map_err(|e| e.to_string())?;

    launcher_log(&format!("Created instance: {} ({})", inst.name, inst.id));

    Ok(inst)
}

#[command]
pub fn delete_instance(id: String) -> Result<(), String> {
    let dir = get_instances_dir().join(&id);
    if dir.exists() { fs::remove_dir_all(dir).map_err(|e| e.to_string())?; }
    launcher_log(&format!("Deleted instance: {}", id));
    Ok(())
}

#[command]
pub fn update_instance_config(id: String, new_name: String, ram: u32, java_path: String, group: String, version: String, loader: String, loader_version: String, gc: String, jvm_args: String, notes: String) -> Result<(), String> {
    let dir = get_instances_dir().join(&id);
    let config_path = dir.join("instance.json");
    if config_path.exists() {
        if let Ok(content) = fs::read_to_string(&config_path) {
            if let Ok(mut inst) = serde_json::from_str::<Instance>(&content) {
                inst.name = new_name;
                inst.ram = ram;
                inst.java_path = java_path;
                inst.group = group;
                inst.version = version;
                inst.loader = loader;
                inst.loader_version = loader_version;
                inst.gc = gc;
                inst.jvm_args = jvm_args;
                inst.notes = notes;
                fs::write(&config_path, serde_json::to_string(&inst).unwrap()).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

#[command]
pub fn save_instance_icon(id: String, source_path: String) -> Result<String, String> {
    let dir = get_instances_dir().join(&id);
    let timestamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis();
    let file_name = format!("icon_{}.png", timestamp);
    let dest_path = dir.join(&file_name);
    fs::copy(&source_path, &dest_path).map_err(|e| e.to_string())?;

    let config_path = dir.join("instance.json");
    if config_path.exists() {
        if let Ok(content) = fs::read_to_string(&config_path) {
            if let Ok(mut inst) = serde_json::from_str::<Instance>(&content) {
                inst.icon = dest_path.to_string_lossy().to_string();
                fs::write(&config_path, serde_json::to_string(&inst).unwrap()).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(dest_path.to_string_lossy().to_string())
}

#[command]
pub async fn reset_instance_icon(id: String) -> Result<String, String> {
    let dir = get_instances_dir().join(&id);
    let timestamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis();
    let file_name = format!("icon_{}.png", timestamp);
    let dest_path = dir.join(&file_name);

    let icon_url = "https://mcheads.ru/heads/medium/front/powq.png";
    if let Ok(resp) = reqwest::get(icon_url).await {
        if let Ok(bytes) = resp.bytes().await {
            fs::write(&dest_path, bytes).map_err(|e| e.to_string())?;
        }
    }

    let config_path = dir.join("instance.json");
    if config_path.exists() {
        if let Ok(content) = fs::read_to_string(&config_path) {
            if let Ok(mut inst) = serde_json::from_str::<Instance>(&content) {
                inst.icon = dest_path.to_string_lossy().to_string();
                fs::write(&config_path, serde_json::to_string(&inst).unwrap()).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(dest_path.to_string_lossy().to_string())
}

#[command]
pub fn file_exists(path: String) -> bool {
    if path.is_empty() { return false; }
    if path.starts_with("solid:") { return true; }
    PathBuf::from(&path).exists()
}

#[command]
pub fn read_file_base64(path: String) -> Result<String, String> {
    use base64::{engine::general_purpose, Engine as _};
    let p = PathBuf::from(&path);
    if !p.exists() { return Err(format!("Файл не найден: {}", path)); }
    if !p.is_file() { return Err("Указанный путь не является файлом".to_string()); }
    if let Ok(meta) = fs::metadata(&p) {
        if meta.len() > MAX_FILE_BYTES {
            return Err(format!("Файл слишком большой: {:.1} МБ (максимум 150 МБ)", meta.len() as f64 / 1024.0 / 1024.0));
        }
    }
    let bytes = fs::read(&p).map_err(|e| format!("Не удалось прочитать файл: {}", e))?;
    Ok(general_purpose::STANDARD.encode(&bytes))
}

#[command]
pub fn archive_background(source_path: String) -> Result<String, String> {
    let src = PathBuf::from(&source_path);
    if !src.exists() { return Err(format!("Файл не найден: {}", source_path)); }
    if !src.is_file() { return Err("Указанный путь не является файлом".to_string()); }

    let assets = get_assets_dir();
    let ext = src.extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_else(|| "png".to_string());

    use sha2::{Digest, Sha256};
    let bytes = fs::read(&src).map_err(|e| format!("Не удалось прочитать файл: {}", e))?;
    let hash = format!("{:x}", Sha256::digest(&bytes));
    let short_hash = &hash[..24];
    let unique_name = format!("bg_{}.{}", short_hash, ext);
    let dest_path = assets.join(&unique_name);

    if dest_path.exists() {
        return Ok(dest_path.to_string_lossy().to_string());
    }

    fs::write(&dest_path, bytes).map_err(|e| format!("Не удалось скопировать: {}", e))?;
    Ok(dest_path.to_string_lossy().to_string())
}

#[command]
pub fn open_instance_folder(id: String) -> Result<(), String> {
    let dir = get_instances_dir().join(&id);
    tauri_plugin_opener::open_path(dir.to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn open_instances_root() -> Result<(), String> {
    let dir = get_instances_dir();
    tauri_plugin_opener::open_path(dir.to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn export_instance(id: String, dest_path: String) -> Result<(), String> {
    let dir = get_instances_dir().join(&id);
    if !dir.exists() { return Err("Инстанс не найден".to_string()); }

    let file = fs::File::create(&dest_path).map_err(|e| e.to_string())?;
    let mut zip = zip::ZipWriter::new(file);
    let options = FileOptions::default().compression_method(zip::CompressionMethod::Stored);

    let mut stack = vec![dir.clone()];
    while let Some(current_dir) = stack.pop() {
        for entry in fs::read_dir(&current_dir).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            let path = entry.path();
            let name = path.strip_prefix(&dir).unwrap().to_string_lossy().to_string();

            if path.is_dir() {
                zip.add_directory(&name, options).map_err(|e| e.to_string())?;
                stack.push(path);
            } else {
                zip.start_file(&name, options).map_err(|e| e.to_string())?;
                let mut f = fs::File::open(&path).map_err(|e| e.to_string())?;
                std::io::copy(&mut f, &mut zip).map_err(|e| e.to_string())?;
            }
        }
    }
    zip.finish().map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn copy_instance(id: String) -> Result<Instance, String> {
    let src_dir = get_instances_dir().join(&id);
    if !src_dir.exists() { return Err("Инстанс не найден".to_string()); }

    let mut new_id = format!("{}_copy", id);
    let mut dest_dir = get_instances_dir().join(&new_id);
    let mut counter = 1;
    while dest_dir.exists() {
        new_id = format!("{}_copy_{}", id, counter);
        dest_dir = get_instances_dir().join(&new_id);
        counter += 1;
    }

    let mut options = CopyOptions::new();
    options.copy_inside = true;
    copy(&src_dir, &dest_dir, &options).map_err(|e| e.to_string())?;

    let config_path = dest_dir.join("instance.json");
    if config_path.exists() {
        if let Ok(content) = fs::read_to_string(&config_path) {
            if let Ok(mut inst) = serde_json::from_str::<Instance>(&content) {
                inst.id = new_id;
                inst.name = format!("{} (Копия)", inst.name);
                fs::write(&config_path, serde_json::to_string(&inst).unwrap()).map_err(|e| e.to_string())?;
                return Ok(inst);
            }
        }
    }
    Err("Ошибка при копировании".to_string())
}

#[command]
pub fn create_shortcut(id: String) -> Result<(), String> {
    let dir = get_instances_dir().join(&id);
    let config_path = dir.join("instance.json");
    let content = fs::read_to_string(config_path).map_err(|e| e.to_string())?;
    let inst: Instance = serde_json::from_str(&content).map_err(|e| e.to_string())?;

    if inst.icon.is_empty() || !PathBuf::from(&inst.icon).exists() {
        return Err("Иконка инстанса не найдена".to_string());
    }

    let desktop = std::env::var("USERPROFILE").unwrap_or_default() + "\\Desktop";
    let shortcut_path = format!("{}\\{}.lnk", desktop, inst.name);
    let exe_path = std::env::current_exe().map_err(|e| e.to_string())?;

    let ico_path = dir.join("icon.ico");
    png_to_ico(&inst.icon, ico_path.to_str().unwrap()).map_err(|e| e.to_string())?;

    let ps_script = format!(
        "$WshShell = New-Object -ComObject WScript.Shell; $Shortcut = $WshShell.CreateShortcut('{}'); $Shortcut.TargetPath = '{}'; $Shortcut.Arguments = '--instance \"{}\"'; $Shortcut.IconLocation = '{}'; $Shortcut.Save()",
        shortcut_path, exe_path.to_string_lossy(), id, ico_path.to_string_lossy()
    );

    let mut cmd = std::process::Command::new("powershell");
    cmd.args(["-Command", &ps_script]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    cmd.output().map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn get_instance_path(id: String) -> String {
    get_instances_dir().join(&id).to_string_lossy().to_string()
}

fn directory_size(path: &std::path::Path) -> u64 {
    let mut total = 0u64;
    if let Ok(entries) = fs::read_dir(path) {
        for entry in entries.flatten() {
            let item = entry.path();
            if item.is_dir() {
                total += directory_size(&item);
            } else if let Ok(meta) = item.metadata() {
                total += meta.len();
            }
        }
    }
    total
}

#[command]
pub async fn get_instance_size(id: String) -> u64 {
    tauri::async_runtime::spawn_blocking(move || directory_size(&get_instances_dir().join(id))).await.unwrap_or(0)
}

#[command]
pub fn set_instance_safe_mode(id: String, enabled: bool) -> Result<(), String> {
    let dir = get_instances_dir().join(id);
    let mods_dir = dir.join("mods");
    let disabled_dir = dir.join("mods_safe_disabled");
    if enabled {
        if mods_dir.exists() && !disabled_dir.exists() {
            fs::rename(&mods_dir, &disabled_dir).map_err(|e| e.to_string())?;
        }
    } else if disabled_dir.exists() && !mods_dir.exists() {
        fs::rename(&disabled_dir, &mods_dir).map_err(|e| e.to_string())?;
    }
    Ok(())
}


#[command]
pub fn set_instance_favorite(id: String, favorite: bool) -> Result<(), String> {
    let config_path = get_instances_dir().join(&id).join("instance.json");
    let content = fs::read_to_string(&config_path).map_err(|e| e.to_string())?;
    let mut value: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    value["favorite"] = serde_json::Value::Bool(favorite);
    fs::write(&config_path, serde_json::to_string_pretty(&value).unwrap()).map_err(|e| e.to_string())
}

#[command]
pub fn set_instance_tags(id: String, tags: Vec<String>) -> Result<(), String> {
    let config_path = get_instances_dir().join(&id).join("instance.json");
    let content = fs::read_to_string(&config_path).map_err(|e| e.to_string())?;
    let mut value: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    let clean: Vec<String> = tags.into_iter().map(|tag| tag.trim().to_lowercase()).filter(|tag| !tag.is_empty()).collect();
    value["tags"] = serde_json::json!(clean);
    fs::write(&config_path, serde_json::to_string_pretty(&value).unwrap()).map_err(|e| e.to_string())
}

#[command]
pub fn set_instances_order(ids: Vec<String>) -> Result<(), String> {
    for (index, id) in ids.iter().enumerate() {
        let config_path = get_instances_dir().join(id).join("instance.json");
        if !config_path.exists() { continue; }
        let content = fs::read_to_string(&config_path).map_err(|e| e.to_string())?;
        let mut value: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
        value["sort_order"] = serde_json::json!(index as i64);
        let _ = fs::write(&config_path, serde_json::to_string_pretty(&value).unwrap());
    }
    Ok(())
}


#[command]
pub fn set_instance_wallpaper(id: String, preset: String) -> Result<(), String> {
    let config_path = get_instances_dir().join(&id).join("instance.json");
    let content = fs::read_to_string(&config_path).map_err(|e| e.to_string())?;
    let mut value: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    value["wallpaper_preset"] = serde_json::Value::String(preset);
    fs::write(&config_path, serde_json::to_string_pretty(&value).unwrap()).map_err(|e| e.to_string())
}
