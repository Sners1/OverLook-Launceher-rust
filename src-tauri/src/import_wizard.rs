use std::fs;
use std::io::Read;
use serde::Serialize;
use tauri::command;
use crate::config::get_instances_dir;
use crate::utils::sanitize_instance_id;

#[derive(Serialize, Clone)]
pub struct ImportedFilePreview {
    pub path: String,
    pub url: String,
    pub required: bool,
    pub kind: String,
}

#[derive(Serialize, Clone)]
pub struct ImportConflict {
    pub path: String,
    pub reason: String,
}

#[derive(Serialize, Clone)]
pub struct ImportPreview {
    pub format: String,
    pub name: String,
    pub version: String,
    pub loader: String,
    pub loader_version: String,
    pub files: Vec<ImportedFilePreview>,
    pub conflicts: Vec<ImportConflict>,
    pub overrides: usize,
    pub warnings: Vec<String>,
    pub raw_index: String,
}

#[derive(Serialize)]
pub struct ImportResultReport {
    pub instance_id: String,
    pub name: String,
    pub format: String,
    pub files_written: usize,
    pub files_failed: usize,
    pub log: Vec<String>,
}

fn detect_format(names: &[String]) -> String {
    if names.iter().any(|name| name.ends_with("modrinth.index.json")) { return "modrinth".to_string(); }
    if names.iter().any(|name| name.eq_ignore_ascii_case("manifest.json")) && names.iter().any(|name| name.starts_with("overrides/")) { return "curseforge".to_string(); }
    if names.iter().any(|name| name.eq_ignore_ascii_case("mmc-pack.json")) || names.iter().any(|name| name.eq_ignore_ascii_case("instance.cfg")) { return "prism".to_string(); }
    if names.iter().any(|name| name.eq_ignore_ascii_case("instance.json")) { return "overlook".to_string(); }
    "unknown".to_string()
}

fn read_zip_text<R: Read + std::io::Seek>(archive: &mut zip::ZipArchive<R>, name: &str) -> Option<String> {
    let mut file = archive.by_name(name).ok()?;
    let mut text = String::new();
    file.read_to_string(&mut text).ok()?;
    Some(text)
}

#[command]
pub async fn preview_import(source_path: String) -> Result<ImportPreview, String> {
    let file = fs::File::open(&source_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| format!("Не удалось открыть архив: {}", e))?;
    let names: Vec<String> = (0..archive.len()).filter_map(|index| archive.by_index(index).ok().map(|entry| entry.name().to_string())).collect();
    let format = detect_format(&names);
    let overrides = names.iter().filter(|name| name.starts_with("overrides/") || name.starts_with("client-overrides/")).count();
    let mut warnings = Vec::new();

    if format == "unknown" {
        return Err("Формат не распознан. Поддерживаются Modrinth (.mrpack), CurseForge, Prism и архивы Overlook.".to_string());
    }

    if format == "overlook" {
        let text = read_zip_text(&mut archive, "instance.json").ok_or_else(|| "Не найден instance.json".to_string())?;
        let json: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
        return Ok(ImportPreview {
            format,
            name: json.get("name").and_then(|v| v.as_str()).unwrap_or("Импорт").to_string(),
            version: json.get("version").and_then(|v| v.as_str()).unwrap_or("1.20.1").to_string(),
            loader: json.get("loader").and_then(|v| v.as_str()).unwrap_or("Vanilla").to_string(),
            loader_version: json.get("loader_version").and_then(|v| v.as_str()).unwrap_or("").to_string(),
            files: Vec::new(),
            conflicts: Vec::new(),
            overrides,
            warnings,
            raw_index: text,
        });
    }

    if format == "prism" {
        let pack = read_zip_text(&mut archive, "mmc-pack.json").unwrap_or_default();
        let cfg = read_zip_text(&mut archive, "instance.cfg").unwrap_or_default();
        let mut version = String::from("1.20.1");
        let mut loader = String::from("Vanilla");
        let mut loader_version = String::new();
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&pack) {
            if let Some(components) = json.get("components").and_then(|v| v.as_array()) {
                for component in components {
                    let uid = component.get("uid").and_then(|v| v.as_str()).unwrap_or("");
                    let ver = component.get("version").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    if uid == "net.minecraft" { version = ver.clone(); }
                    if uid.contains("fabric") { loader = "Fabric".to_string(); loader_version = ver.clone(); }
                    if uid.contains("forge") && !uid.contains("neoforge") { loader = "Forge".to_string(); loader_version = ver.clone(); }
                    if uid.contains("neoforge") { loader = "NeoForge".to_string(); loader_version = ver.clone(); }
                }
            }
        }
        let name = cfg.lines().find(|line| line.starts_with("name=")).map(|line| line.trim_start_matches("name=").to_string())
            .unwrap_or_else(|| "Prism импорт".to_string());
        if names.iter().any(|name| name.starts_with(".minecraft/")) {
            warnings.push("В архиве Prism найдена папка .minecraft — моды и конфиги будут импортированы.".to_string());
        }
        return Ok(ImportPreview {
            format,
            name,
            version,
            loader,
            loader_version,
            files: Vec::new(),
            conflicts: Vec::new(),
            overrides,
            warnings,
            raw_index: pack,
        });
    }

    if format == "curseforge" {
        let text = read_zip_text(&mut archive, "manifest.json").ok_or_else(|| "Не найден manifest.json".to_string())?;
        let json: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
        let mut files = Vec::new();
        if let Some(list) = json.get("files").and_then(|v| v.as_array()) {
            for entry in list {
                let project = entry.get("projectID").and_then(|v| v.as_i64()).unwrap_or(0);
                let file_id = entry.get("fileID").and_then(|v| v.as_i64()).unwrap_or(0);
                let required = entry.get("required").and_then(|v| v.as_bool()).unwrap_or(true);
                files.push(ImportedFilePreview {
                    path: format!("curseforge:{}/{}", project, file_id),
                    url: String::new(),
                    required,
                    kind: "curseforge".to_string(),
                });
            }
        }
        let name = json.get("name").and_then(|v| v.as_str()).unwrap_or("CurseForge импорт").to_string();
        let version = json.pointer("/minecraft/version").and_then(|v| v.as_str()).unwrap_or("1.20.1").to_string();
        let loader = json.pointer("/minecraft/modLoaders/0/id").and_then(|v| v.as_str()).unwrap_or("vanilla").to_string();
        let loader = match loader.as_str() {
            "forge" => "Forge", "fabric" => "Fabric", "neoforge" => "NeoForge", "quilt" => "Quilt", _ => "Vanilla"
        }.to_string();
        let loader_version = json.pointer("/minecraft/modLoaders/0/primary").and_then(|v| v.as_bool()).unwrap_or(false).to_string();
        return Ok(ImportPreview {
            format,
            name,
            version,
            loader,
            loader_version,
            files,
            conflicts: Vec::new(),
            overrides,
            warnings,
            raw_index: text,
        });
    }

    let text = read_zip_text(&mut archive, "modrinth.index.json").ok_or_else(|| "Не найден modrinth.index.json".to_string())?;
    let json: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let mut files = Vec::new();
    let mut conflicts = Vec::new();
    let existing_mods = fs::read_dir(get_instances_dir()).ok().map(|entries| {
        entries.flatten().filter_map(|entry| {
            let mods = entry.path().join("mods");
            fs::read_dir(mods).ok().map(|list| list.flatten().count())
        }).sum::<usize>()
    }).unwrap_or(0);
    if existing_mods > 0 {
        warnings.push(format!("В других сборках уже есть {} модов — проверьте пересечения.", existing_mods));
    }
    if let Some(list) = json.get("files").and_then(|v| v.as_array()) {
        for entry in list {
            let path = entry.get("path").and_then(|v| v.as_str()).unwrap_or("").to_string();
            if path.is_empty() { continue; }
            let url = entry.get("downloads").and_then(|v| v.as_array()).and_then(|v| v.first()).and_then(|v| v.as_str()).unwrap_or("").to_string();
            let env = entry.pointer("/env/client").and_then(|v| v.as_str()).unwrap_or("required");
            if env == "unsupported" { continue; }
            if url.is_empty() {
                conflicts.push(ImportConflict { path: path.clone(), reason: "Нет ссылки на скачивание".to_string() });
            }
            files.push(ImportedFilePreview { path, url, required: env == "required", kind: "modrinth".to_string() });
        }
    }
    let name = json.get("name").and_then(|v| v.as_str()).unwrap_or("Modrinth импорт").to_string();
    let version = json.pointer("/dependencies/minecraft").and_then(|v| v.as_str()).unwrap_or("1.20.1").to_string();
    let mut loader = "Vanilla".to_string();
    let mut loader_version = String::new();
    if let Some(deps) = json.get("dependencies").and_then(|v| v.as_object()) {
        for (key, display) in [("fabric-loader", "Fabric"), ("quilt-loader", "Quilt"), ("neoforge", "NeoForge"), ("forge", "Forge")] {
            if let Some(value) = deps.get(key).and_then(|v| v.as_str()) {
                loader = display.to_string();
                loader_version = value.to_string();
                break;
            }
        }
    }
    Ok(ImportPreview { format, name, version, loader, loader_version, files, conflicts, overrides, warnings, raw_index: text })
}

#[command]
pub async fn apply_import(source_path: String, name: String, format: String) -> Result<ImportResultReport, String> {
    let mut log = Vec::new();
    let file = fs::File::open(&source_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
    let names: Vec<String> = (0..archive.len()).filter_map(|index| archive.by_index(index).ok().map(|entry| entry.name().to_string())).collect();
    let effective_format = if format.is_empty() || format == "auto" { detect_format(&names) } else { format.clone() };

    if effective_format == "curseforge" {
        drop(archive);
        let result = crate::modpacks::import_instance_zip(source_path).await?;
        log.push(format!("CurseForge: импортировано как «{}»", result.name));
        return Ok(ImportResultReport { instance_id: result.id, name: result.name, format: effective_format, files_written: 0, files_failed: 0, log });
    }

    let existing: Vec<String> = fs::read_dir(get_instances_dir()).ok().map(|entries| entries.flatten().filter_map(|entry| entry.file_name().into_string().ok()).collect()).unwrap_or_default();
    let base_id = sanitize_instance_id(&name);
    let mut id = base_id.clone();
    let mut counter = 1;
    while existing.contains(&id) { id = format!("{}_{}", base_id, counter); counter += 1; }
    let dir = get_instances_dir().join(&id);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let stage_dir = get_instances_dir().join(format!(".import_{}", id));
    if stage_dir.exists() { let _ = fs::remove_dir_all(&stage_dir); }
    fs::create_dir_all(&stage_dir).map_err(|e| e.to_string())?;

    let mut files_written = 0usize;
    let mut files_failed = 0usize;
    for index in 0..archive.len() {
        let mut entry = archive.by_index(index).map_err(|e| e.to_string())?;
        let entry_name = entry.name().to_string();
        let rel = if let Some(rest) = entry_name.strip_prefix("overrides/") { rest.to_string() }
        else if let Some(rest) = entry_name.strip_prefix("client-overrides/") { rest.to_string() }
        else if let Some(rest) = entry_name.strip_prefix(".minecraft/") { rest.to_string() }
        else { continue };
        if rel.is_empty() || rel.ends_with('/') { continue; }
        let target = stage_dir.join(&rel);
        if let Some(parent) = target.parent() { let _ = fs::create_dir_all(parent); }
        match fs::File::create(&target).and_then(|mut out| std::io::copy(&mut entry, &mut out).map(|_| ())) {
            Ok(_) => files_written += 1,
            Err(_) => files_failed += 1,
        }
    }
    drop(archive);

    let index_json = if effective_format == "modrinth" {
        fs::read_to_string(&source_path).ok();
        let file = fs::File::open(&source_path).map_err(|e| e.to_string())?;
        let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
        read_zip_text(&mut archive, "modrinth.index.json").unwrap_or_default()
    } else { String::new() };

    if !index_json.is_empty() {
        let _ = fs::write(stage_dir.join("modrinth.index.json"), &index_json);
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&index_json) {
            if let Some(list) = json.get("files").and_then(|v| v.as_array()) {
                let client = crate::utils::http_client();
                for entry in list {
                    let env = entry.pointer("/env/client").and_then(|v| v.as_str()).unwrap_or("required");
                    if env == "unsupported" { continue; }
                    let rel = entry.get("path").and_then(|v| v.as_str()).unwrap_or("");
                    if rel.is_empty() { continue; }
                    let target = stage_dir.join(rel);
                    if target.exists() { continue; }
                    let url = entry.get("downloads").and_then(|v| v.as_array()).and_then(|v| v.first()).and_then(|v| v.as_str()).unwrap_or("");
                    if url.is_empty() { files_failed += 1; continue; }
                    match client.get(url).send().await {
                        Ok(response) if response.status().is_success() => {
                            match response.bytes().await {
                                Ok(bytes) => {
                                    if let Some(parent) = target.parent() { let _ = fs::create_dir_all(parent); }
                                    if fs::write(&target, bytes).is_ok() { files_written += 1; } else { files_failed += 1; }
                                }
                                Err(_) => files_failed += 1,
                            }
                        }
                        _ => files_failed += 1,
                    }
                }
            }
        }
    }

    if let Ok(entries) = fs::read_dir(&stage_dir) {
        for entry in entries.flatten() {
            let target = dir.join(entry.file_name());
            if target.exists() {
                if target.is_dir() { let _ = fs::remove_dir_all(&target); } else { let _ = fs::remove_file(&target); }
            }
            if fs::rename(entry.path(), &target).is_err() {
                files_failed += 1;
            }
        }
    }
    let _ = fs::remove_dir_all(&stage_dir);

    let preview = preview_import(source_path.clone()).await?;
    let inst = crate::models::Instance {
        id: id.clone(),
        name: if name.trim().is_empty() { preview.name.clone() } else { name.clone() },
        version: preview.version,
        loader: preview.loader,
        loader_version: preview.loader_version,
        icon: String::new(),
        ram: 4096,
        java_path: String::new(),
        group: "Без группы".to_string(),
        gc: String::new(),
        jvm_args: String::new(),
        notes: format!("Импортировано через мастер ({})", effective_format),
        favorite: false,
        tags: Vec::new(),
        sort_order: 0,
        wallpaper_preset: String::new(),
    };
    fs::write(dir.join("instance.json"), serde_json::to_string(&inst).unwrap()).map_err(|e| e.to_string())?;
    fs::write(dir.join("import.log"), log.join("\n")).map_err(|e| e.to_string())?;
    log.push(format!("Создана сборка «{}» ({})", inst.name, inst.id));
    log.push(format!("Файлов записано: {}, ошибок: {}", files_written, files_failed));
    Ok(ImportResultReport { instance_id: inst.id, name: inst.name, format: effective_format, files_written, files_failed, log })
}

#[command]
pub fn cancel_import(instance_id: String) -> Result<(), String> {
    let dir = get_instances_dir().join(&instance_id);
    if dir.exists() { fs::remove_dir_all(dir).map_err(|e| e.to_string())?; }
    Ok(())
}
