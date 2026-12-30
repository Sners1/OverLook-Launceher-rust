use std::fs;
use std::io::Read;
use std::sync::atomic::Ordering;
use std::time::Instant;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, AtomicU64};
use tauri::{command, Emitter};
use futures::stream::{self, StreamExt};

use crate::config::get_instances_dir;
use crate::models::{Instance, ModpackProgress};
use crate::utils::sanitize_instance_id;
use crate::logs::launcher_log;

static CANCEL_MODPACK: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

#[command]
pub async fn search_modrinth_modpacks(query: String, is_initial: bool, offset: usize) -> Result<String, String> {
    let client = reqwest::Client::new();
    let facets = r#"[["project_type:modpack"]]"#.to_string();

    let mut req = client.get("https://api.modrinth.com/v2/search")
        .header("User-Agent", "OverlookLauncher/1.0")
        .query(&[
            ("facets", facets),
            ("limit", "20".to_string()),
            ("offset", offset.to_string()),
        ]);

    if !query.trim().is_empty() {
        req = req.query(&[("query", query)]);
        if is_initial {
            req = req.query(&[("index", "downloads".to_string())]);
        }
    } else {
        req = req.query(&[("index", "downloads".to_string())]);
    }

    let res = req.send().await.map_err(|_| "NETWORK_ERROR".to_string())?;

    if !res.status().is_success() {
        return Err(format!("Modrinth API error: {}", res.status()));
    }

    let text = res.text().await.map_err(|_| "NETWORK_ERROR".to_string())?;
    Ok(text)
}

#[command]
pub async fn install_modrinth_modpack(app: tauri::AppHandle, project_id: String, instance_name: String, icon_url: String) -> Result<Instance, String> {
    CANCEL_MODPACK.store(false, Ordering::Relaxed);
    launcher_log(&format!("Installing modpack: {} ({})", instance_name, project_id));

    let client = reqwest::Client::new();
    let user_agent = "OverlookLauncher/1.0";

    let base_id = sanitize_instance_id(&instance_name);
    let mut id = base_id.clone();
    let mut counter = 1;
    while get_instances_dir().join(&id).exists() {
        id = format!("{}_{}", base_id, counter);
        counter += 1;
    }

    let dir = get_instances_dir().join(&id);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let _ = app.emit("modpack-progress", ModpackProgress {
        phase: "fetch".to_string(),
        percent: 0.0,
        category_percent: 0.0,
        current: 0,
        total: 0,
        current_file: String::new(),
        speed_bps: 0.0,
        message: "Получение информации о модпаке...".to_string(),
    });

    let proj_res = client.get(format!("https://api.modrinth.com/v2/project/{}", project_id))
        .header("User-Agent", user_agent)
        .send().await.map_err(|_| {
        let _ = fs::remove_dir_all(&dir);
        "NETWORK_ERROR".to_string()
    })?;

    if !proj_res.status().is_success() {
        let _ = fs::remove_dir_all(&dir);
        return Err(format!("Не удалось получить информацию о модпаке: {}", proj_res.status()));
    }

    let proj_data: serde_json::Value = proj_res.json().await.map_err(|e| {
        let _ = fs::remove_dir_all(&dir);
        e.to_string()
    })?;
    let title = proj_data.get("title").and_then(|t| t.as_str()).unwrap_or(&instance_name).to_string();

    let ver_res = client.get(format!("https://api.modrinth.com/v2/project/{}/version", project_id))
        .header("User-Agent", user_agent)
        .send().await.map_err(|_| {
        let _ = fs::remove_dir_all(&dir);
        "NETWORK_ERROR".to_string()
    })?;

    if !ver_res.status().is_success() {
        let _ = fs::remove_dir_all(&dir);
        return Err(format!("Не удалось получить версии модпака: {}", ver_res.status()));
    }

    let versions: Vec<serde_json::Value> = ver_res.json().await.map_err(|e| {
        let _ = fs::remove_dir_all(&dir);
        e.to_string()
    })?;
    let version = versions.first().ok_or_else(|| {
        let _ = fs::remove_dir_all(&dir);
        "Не найдено версий модпака".to_string()
    })?;

    let mc_version = version.get("game_versions").and_then(|gv| gv.as_array())
        .and_then(|a| a.first()).and_then(|v| v.as_str()).unwrap_or("1.20.1").to_string();
    let loader_raw = version.get("loaders").and_then(|l| l.as_array())
        .and_then(|a| a.first()).and_then(|v| v.as_str()).unwrap_or("vanilla").to_lowercase();
    let display_loader = match loader_raw.as_str() {
        "fabric" => "Fabric",
        "forge" => "Forge",
        "neoforge" => "NeoForge",
        "quilt" => "Quilt",
        _ => "Vanilla",
    }.to_string();

    let files_arr = version.get("files").and_then(|f| f.as_array()).ok_or_else(|| {
        let _ = fs::remove_dir_all(&dir);
        "У модпака нет файлов".to_string()
    })?;
    let primary_file = files_arr.iter().find(|f| f.get("primary").and_then(|p| p.as_bool()).unwrap_or(false))
        .or_else(|| files_arr.first())
        .ok_or_else(|| {
            let _ = fs::remove_dir_all(&dir);
            "Не найден файл модпака".to_string()
        })?;

    let download_url = primary_file.get("url").and_then(|u| u.as_str()).ok_or_else(|| {
        let _ = fs::remove_dir_all(&dir);
        "Нет URL модпака".to_string()
    })?.to_string();

    let _ = app.emit("modpack-progress", ModpackProgress {
        phase: "download".to_string(),
        percent: 0.0,
        category_percent: 0.0,
        current: 0,
        total: 1,
        current_file: "modpack.mrpack".to_string(),
        speed_bps: 0.0,
        message: "Скачивание модпака...".to_string(),
    });

    let bytes = client.get(&download_url).header("User-Agent", user_agent).send().await
        .map_err(|_| {
            let _ = fs::remove_dir_all(&dir);
            "NETWORK_ERROR".to_string()
        })?.bytes().await.map_err(|_| {
        let _ = fs::remove_dir_all(&dir);
        "NETWORK_ERROR".to_string()
    })?;

    if CANCEL_MODPACK.load(Ordering::Relaxed) {
        let _ = fs::remove_dir_all(&dir);
        return Err("Установка отменена".to_string());
    }

    let cursor = std::io::Cursor::new(bytes.to_vec());
    let mut archive = zip::ZipArchive::new(cursor).map_err(|e| {
        let _ = fs::remove_dir_all(&dir);
        format!("Не удалось открыть архив: {}", e)
    })?;

    let _ = app.emit("modpack-progress", ModpackProgress {
        phase: "extract".to_string(),
        percent: 0.0,
        category_percent: 0.0,
        current: 0,
        total: archive.len(),
        current_file: String::new(),
        speed_bps: 0.0,
        message: "Распаковка модпака...".to_string(),
    });

    let mut index_json: Option<serde_json::Value> = None;
    for i in 0..archive.len() {
        let mut file = archive.by_index(i).map_err(|e| e.to_string())?;
        if file.name() == "modrinth.index.json" {
            let mut s = String::new();
            file.read_to_string(&mut s).map_err(|e| e.to_string())?;
            index_json = Some(serde_json::from_str(&s).map_err(|e| {
                let _ = fs::remove_dir_all(&dir);
                format!("Неверный modrinth.index.json: {}", e)
            })?);
            break;
        }
    }

    let index = index_json.ok_or_else(|| {
        let _ = fs::remove_dir_all(&dir);
        "В архиве нет modrinth.index.json".to_string()
    })?;
    fs::write(dir.join("modrinth.index.json"), serde_json::to_string_pretty(&index).unwrap()).map_err(|e| e.to_string())?;

    for i in 0..archive.len() {
        if CANCEL_MODPACK.load(Ordering::Relaxed) {
            let _ = fs::remove_dir_all(&dir);
            return Err("Установка отменена".to_string());
        }

        let mut file = archive.by_index(i).map_err(|e| e.to_string())?;
        let name = file.name().to_string();

        if name == "modrinth.index.json" || name == "MODRINTH.MD" {
            continue;
        }

        let rel_path = if let Some(stripped) = name.strip_prefix("overrides/") {
            stripped.to_string()
        } else if let Some(stripped) = name.strip_prefix("client-overrides/") {
            stripped.to_string()
        } else {
            continue;
        };

        if rel_path.is_empty() { continue; }

        let outpath = dir.join(&rel_path);
        if file.is_dir() || rel_path.ends_with('/') {
            fs::create_dir_all(&outpath).map_err(|e| e.to_string())?;
        } else {
            if let Some(p) = outpath.parent() {
                if !p.exists() { fs::create_dir_all(p).map_err(|e| e.to_string())?; }
            }
            let mut outfile = fs::File::create(&outpath).map_err(|e| e.to_string())?;
            std::io::copy(&mut file, &mut outfile).map_err(|e| e.to_string())?;
        }
    }

    let files_to_download = index.get("files").and_then(|f| f.as_array()).cloned().unwrap_or_default();
    let total = files_to_download.len();
    let start_time = Instant::now();
    let mut downloaded_bytes = 0u64;

    for (idx, entry) in files_to_download.iter().enumerate() {
        if CANCEL_MODPACK.load(Ordering::Relaxed) {
            let _ = fs::remove_dir_all(&dir);
            return Err("Установка отменена".to_string());
        }

        let env = entry.get("env").and_then(|e| e.get("client")).and_then(|c| c.as_str()).unwrap_or("required");
        if env == "unsupported" { continue; }

        let rel_path = entry.get("path").and_then(|p| p.as_str()).unwrap_or("");
        if rel_path.is_empty() { continue; }

        let target = dir.join(rel_path);
        if target.exists() { continue; }

        let url = match entry.get("downloads").and_then(|d| d.as_array()).and_then(|d| d.first()).and_then(|u| u.as_str()) {
            Some(u) => u.to_string(),
            None => continue,
        };

        if let Some(parent) = target.parent() {
            let _ = fs::create_dir_all(parent);
        }

        let resp_result = client.get(&url).header("User-Agent", user_agent).send().await;
        match resp_result {
            Ok(resp) => {
                if resp.status().is_success() {
                    if let Ok(b) = resp.bytes().await {
                        downloaded_bytes += b.len() as u64;
                        if let Err(e) = fs::write(&target, b) {
                            let _ = fs::remove_dir_all(&dir);
                            return Err(format!("Ошибка записи файла: {}", e));
                        }
                    } else {
                        let _ = fs::remove_dir_all(&dir);
                        return Err("NETWORK_ERROR".to_string());
                    }
                } else {
                    let _ = fs::remove_dir_all(&dir);
                    return Err(format!("NETWORK_ERROR: HTTP {}", resp.status()));
                }
            }
            Err(_) => {
                let _ = fs::remove_dir_all(&dir);
                return Err("NETWORK_ERROR".to_string());
            }
        }

        let done = idx + 1;
        let elapsed = start_time.elapsed().as_secs_f64();
        let speed = if elapsed > 0.1 { downloaded_bytes as f64 / elapsed } else { 0.0 };
        let percent = if total > 0 { (done as f64 / total as f64) * 100.0 } else { 100.0 };

        let _ = app.emit("modpack-progress", ModpackProgress {
            phase: "download".to_string(),
            percent,
            category_percent: percent,
            current: done,
            total,
            current_file: rel_path.to_string(),
            speed_bps: speed,
            message: format!("Скачивание файлов... ({}/{})", done, total),
        });
    }

    let icon_value = if !icon_url.is_empty() {
        match client.get(&icon_url).header("User-Agent", user_agent).send().await {
            Ok(resp) if resp.status().is_success() => {
                if let Ok(b) = resp.bytes().await {
                    let icon_path = dir.join("icon.png");
                    if fs::write(&icon_path, b).is_ok() {
                        icon_path.to_string_lossy().to_string()
                    } else { String::new() }
                } else { String::new() }
            }
            _ => String::new(),
        }
    } else {
        String::new()
    };

    let inst = Instance {
        id: id.clone(),
        name: title,
        version: mc_version,
        loader: display_loader,
        loader_version: String::new(),
        icon: icon_value,
        ram: 4096,
        java_path: String::new(),
        group: "Без группы".to_string(),
        gc: String::new(),
        jvm_args: String::new(),
        notes: String::new(),
        favorite: false,
        tags: Vec::new(),
        sort_order: 0,
        wallpaper_preset: String::new(),
    };

    fs::write(dir.join("instance.json"), serde_json::to_string_pretty(&inst).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;

    let _ = app.emit("modpack-progress", ModpackProgress {
        phase: "done".to_string(),
        percent: 100.0,
        category_percent: 100.0,
        current: total,
        total,
        current_file: String::new(),
        speed_bps: 0.0,
        message: "Установка завершена!".to_string(),
    });

    launcher_log(&format!("Modpack installed: {} ({})", inst.name, inst.id));

    Ok(inst)
}

#[command]
pub fn cancel_modpack_install() {
    CANCEL_MODPACK.store(true, Ordering::Relaxed);
}

#[command]
pub async fn verify_instance_files(app: tauri::AppHandle, instance_id: String) -> Result<(), String> {
    let dir = get_instances_dir().join(&instance_id);
    let index_path = dir.join("modrinth.index.json");

    if !index_path.exists() {
        return Err("Файл modrinth.index.json не найден. Подготовка возможна только для сборок Modrinth.".to_string());
    }

    let _ = app.emit("modpack-progress", ModpackProgress {
        phase: "verify".to_string(),
        percent: 0.0,
        category_percent: 0.0,
        current: 0,
        total: 0,
        current_file: String::new(),
        speed_bps: 0.0,
        message: "Подготовка модпака...".to_string(),
    });

    let content = fs::read_to_string(index_path).map_err(|e| e.to_string())?;
    let index: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    let files_arr = index.get("files").and_then(|f| f.as_array()).cloned().unwrap_or_default();
    let client_files: Vec<serde_json::Value> = files_arr.into_iter().filter(|entry| {
        let env = entry.get("env").and_then(|e| e.get("client")).and_then(|c| c.as_str()).unwrap_or("required");
        env != "unsupported"
    }).collect();

    let total = client_files.len();
    let client = reqwest::Client::new();
    let app_handle = app.clone();
    let dir_clone = dir.clone();
    let start_time = Instant::now();

    let completed = Arc::new(AtomicUsize::new(0));
    let bytes_downloaded = Arc::new(AtomicU64::new(0));

    let futures = stream::iter(client_files).map(|entry| {
        let client = client.clone();
        let app = app_handle.clone();
        let dir = dir_clone.clone();
        let completed = completed.clone();
        let bytes_downloaded = bytes_downloaded.clone();
        async move {
            let rel_path = entry.get("path").and_then(|p| p.as_str()).unwrap_or_default();
            let target_path = dir.join(rel_path);

            let needs_download = if !target_path.exists() {
                true
            } else {
                let expected_size = entry.get("fileSize").and_then(|s| s.as_u64()).unwrap_or(0);
                if expected_size > 0 {
                    if let Ok(meta) = fs::metadata(&target_path) {
                        meta.len() != expected_size
                    } else { true }
                } else { false }
            };

            if needs_download {
                let url = entry.get("downloads").and_then(|d| d.as_array()).and_then(|d| d.first()).and_then(|u| u.as_str());
                if let Some(url) = url {
                    if let Some(parent) = target_path.parent() { let _ = fs::create_dir_all(parent); }
                    if let Ok(resp) = client.get(url).header("User-Agent", "OverlookLauncher/1.0").send().await {
                        if let Ok(bytes) = resp.bytes().await {
                            let size = bytes.len() as u64;
                            if fs::write(&target_path, bytes).is_ok() {
                                bytes_downloaded.fetch_add(size, Ordering::Relaxed);
                            }
                        }
                    }
                }
            }

            let done = completed.fetch_add(1, Ordering::Relaxed) + 1;

            let elapsed = start_time.elapsed().as_secs_f64();
            let total_bytes = bytes_downloaded.load(Ordering::Relaxed) as f64;
            let speed = if elapsed > 0.1 { total_bytes / elapsed } else { 0.0 };

            let percent = (done as f64 / total as f64) * 100.0;
            let _ = app.emit("modpack-progress", ModpackProgress {
                phase: "verify".to_string(),
                percent,
                category_percent: percent,
                current: done,
                total,
                current_file: rel_path.to_string(),
                speed_bps: speed,
                message: format!("Подготовка файлов... ({}/{})", done, total),
            });
        }
    }).buffer_unordered(50);

    futures.collect::<Vec<()>>().await;

    let _ = app.emit("modpack-progress", ModpackProgress {
        phase: "done".to_string(),
        percent: 100.0,
        category_percent: 100.0,
        current: total,
        total,
        current_file: String::new(),
        speed_bps: 0.0,
        message: "Подготовка завершена! Все файлы на месте.".to_string(),
    });

    Ok(())
}

#[command]
pub async fn import_instance_zip(source_path: String) -> Result<Instance, String> {
    let file = fs::File::open(&source_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;

    let mut instance_json = None;
    let mut mrpack_index = None;
    for i in 0..archive.len() {
        let mut file = archive.by_index(i).map_err(|e| e.to_string())?;
        if file.name() == "instance.json" {
            let mut s = String::new();
            file.read_to_string(&mut s).map_err(|e| e.to_string())?;
            instance_json = Some(s);
            break;
        }
        if file.name() == "modrinth.index.json" {
            let mut s = String::new();
            file.read_to_string(&mut s).map_err(|e| e.to_string())?;
            let value = serde_json::from_str(&s)
                .map_err(|e| format!("Неверный modrinth.index.json: {}", e))?;
            mrpack_index = Some(value);
            break;
        }
    }
    drop(archive);

    if let Some(json) = instance_json {
        return import_legacy_archive(&source_path, &json);
    }
    if let Some(index) = mrpack_index {
        return import_mrpack_archive(&source_path, index).await;
    }

    Err("В архиве нет instance.json или modrinth.index.json".to_string())
}

fn import_legacy_archive(source_path: &str, json: &str) -> Result<Instance, String> {
    let mut inst: Instance = serde_json::from_str(json)
        .map_err(|e| format!("Неверный instance.json: {}", e))?;

    let file = fs::File::open(source_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;

    let (id, dir) = unique_instance_dir(&inst.name);
    inst.id = id.clone();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    for i in 0..archive.len() {
        let mut file = archive.by_index(i).map_err(|e| e.to_string())?;
        let outpath = match file.enclosed_name() {
            Some(path) => dir.join(path),
            None => continue,
        };

        if file.name().ends_with('/') {
            fs::create_dir_all(&outpath).map_err(|e| e.to_string())?;
        } else {
            if let Some(p) = outpath.parent() {
                if !p.exists() {
                    fs::create_dir_all(p).map_err(|e| e.to_string())?;
                }
            }
            let mut outfile = fs::File::create(&outpath).map_err(|e| e.to_string())?;
            std::io::copy(&mut file, &mut outfile).map_err(|e| e.to_string())?;
        }
    }

    if !inst.icon.is_empty() && !std::path::PathBuf::from(&inst.icon).exists() {
        inst.icon = String::new();
    }

    fs::write(dir.join("instance.json"), serde_json::to_string(&inst).unwrap()).map_err(|e| e.to_string())?;
    launcher_log(&format!("Imported instance from zip: {} ({})", inst.name, inst.id));
    Ok(inst)
}

async fn import_mrpack_archive(source_path: &str, index: serde_json::Value) -> Result<Instance, String> {
    let name = index.get("name").and_then(|v| v.as_str()).unwrap_or("Импортированный модпак").to_string();
    let version = index.pointer("/dependencies/minecraft")
        .and_then(|v| v.as_str()).unwrap_or("1.20.1").to_string();

    let loader_keys = [
        ("fabric-loader", "Fabric"),
        ("quilt-loader", "Quilt"),
        ("neoforge", "NeoForge"),
        ("forge", "Forge"),
    ];
    let mut loader = "Vanilla".to_string();
    let mut loader_version = String::new();
    if let Some(deps) = index.get("dependencies").and_then(|v| v.as_object()) {
        for (key, display) in loader_keys {
            if let Some(value) = deps.get(key).and_then(|v| v.as_str()) {
                loader = display.to_string();
                loader_version = value.to_string();
                break;
            }
        }
    }

    let (id, dir) = unique_instance_dir(&name);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let result = async {
        let file = fs::File::open(source_path).map_err(|e| e.to_string())?;
        let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;

        for i in 0..archive.len() {
            let mut file = archive.by_index(i).map_err(|e| e.to_string())?;
            let entry_name = file.name().to_string();
            let rel_path = if let Some(rest) = entry_name.strip_prefix("overrides/") {
                rest.to_string()
            } else if let Some(rest) = entry_name.strip_prefix("client-overrides/") {
                rest.to_string()
            } else {
                continue;
            };
            if rel_path.is_empty() { continue; }

            let outpath = safe_archive_path(&dir, &rel_path)
                .ok_or_else(|| format!("Небезопасный путь в архиве: {}", rel_path))?;

            if file.is_dir() || rel_path.ends_with('/') {
                fs::create_dir_all(&outpath).map_err(|e| e.to_string())?;
            } else {
                if let Some(parent) = outpath.parent() {
                    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
                }
                let mut outfile = fs::File::create(&outpath).map_err(|e| e.to_string())?;
                std::io::copy(&mut file, &mut outfile).map_err(|e| e.to_string())?;
            }
        }

        fs::write(dir.join("modrinth.index.json"), serde_json::to_string_pretty(&index).unwrap())
            .map_err(|e| e.to_string())?;

        let files = index.get("files").and_then(|v| v.as_array()).cloned().unwrap_or_default();
        let client = reqwest::Client::builder()
            .user_agent("OverlookLauncher/1.0")
            .build()
            .map_err(|e| e.to_string())?;

        for entry in files {
            let env = entry.pointer("/env/client").and_then(|v| v.as_str()).unwrap_or("required");
            if env == "unsupported" { continue; }

            let rel_path = entry.get("path").and_then(|v| v.as_str()).unwrap_or("");
            if rel_path.is_empty() { continue; }
            let target = safe_archive_path(&dir, rel_path)
                .ok_or_else(|| format!("Небезопасный путь в modrinth.index.json: {}", rel_path))?;
            if target.exists() { continue; }

            let url = entry.get("downloads").and_then(|v| v.as_array())
                .and_then(|v| v.first()).and_then(|v| v.as_str())
                .ok_or_else(|| format!("Нет ссылки для файла: {}", rel_path))?;

            let response = client.get(url).send().await
                .map_err(|e| format!("Ошибка скачивания {}: {}", rel_path, e))?;
            if !response.status().is_success() {
                return Err(format!("Ошибка скачивания {}: HTTP {}", rel_path, response.status()));
            }
            let bytes = response.bytes().await
                .map_err(|e| format!("Ошибка чтения {}: {}", rel_path, e))?;

            if let Some(parent) = target.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            fs::write(&target, bytes).map_err(|e| format!("Ошибка записи {}: {}", rel_path, e))?;
        }

        Ok::<(), String>(())
    }.await;

    if let Err(e) = result {
        let _ = fs::remove_dir_all(&dir);
        return Err(e);
    }

    let inst = Instance {
        id: id.clone(),
        name,
        version,
        loader,
        loader_version,
        icon: String::new(),
        ram: 4096,
        java_path: String::new(),
        group: "Без группы".to_string(),
        gc: String::new(),
        jvm_args: String::new(),
        notes: "Импортировано из .mrpack".to_string(),
        favorite: false,
        tags: Vec::new(),
        sort_order: 0,
        wallpaper_preset: String::new(),
    };

    fs::write(dir.join("instance.json"), serde_json::to_string(&inst).unwrap()).map_err(|e| e.to_string())?;
    launcher_log(&format!("Imported mrpack: {} ({})", inst.name, inst.id));
    Ok(inst)
}

fn unique_instance_dir(name: &str) -> (String, std::path::PathBuf) {
    let base_id = sanitize_instance_id(name);
    let mut id = base_id.clone();
    let mut counter = 1;
    while get_instances_dir().join(&id).exists() {
        id = format!("{}_{}", base_id, counter);
        counter += 1;
    }
    let dir = get_instances_dir().join(&id);
    (id, dir)
}

fn safe_archive_path(root: &std::path::Path, rel_path: &str) -> Option<std::path::PathBuf> {
    use std::path::Component;
    let path = std::path::Path::new(rel_path);
    if path.is_absolute() { return None; }
    if path.components().any(|c| matches!(c, Component::ParentDir | Component::RootDir | Component::Prefix(_))) {
        return None;
    }
    Some(root.join(path))
}
