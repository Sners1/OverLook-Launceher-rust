use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Cursor, Read};
use tauri::command;
use serde::{Serialize, Deserialize};
use base64::Engine;
use zip::ZipArchive;

use crate::config::get_instances_dir;
use crate::models::{ModUpdateInfo, DuplicateInfo, ModConflict, DependencyInfo, MissingModDependency, ModVersionInfo, ModGraph, ModGraphNode, ModGraphEdge, ModAlternative};
use crate::utils::compute_sha512;

#[derive(Serialize)]
pub struct ModFileInfo {
    pub raw: String,
    pub clean: String,
}

fn clean_mod_name(filename: &str) -> String {
    let mut name = filename.to_lowercase().replace(".jar.disabled", "").replace(".jar", "");
    if let Some(idx) = name.find("-mc") { name.truncate(idx); }
    if let Some(idx) = name.find("-fabric") { name.truncate(idx); }
    if let Some(idx) = name.find("-forge") { name.truncate(idx); }
    if let Some(idx) = name.find("-neoforge") { name.truncate(idx); }
    if let Some(idx) = name.find("-1.") { name.truncate(idx); }
    if let Some(idx) = name.find("-2.") { name.truncate(idx); }
    if let Some(idx) = name.find("-3.") { name.truncate(idx); }
    name.replace(|c: char| !c.is_alphanumeric(), "")
}

#[command]
pub fn export_mod_list(instance_id: String, dest_path: String) -> Result<(), String> {
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    let mut list = String::new();
    if let Ok(entries) = fs::read_dir(mods_dir) {
        for entry in entries.flatten() {
            if let Ok(name) = entry.file_name().into_string() {
                if name.ends_with(".jar") && !name.ends_with(".disabled") {
                    list.push_str(&format!("{}\n", name));
                }
            }
        }
    }
    fs::write(dest_path, list).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn find_duplicate_mods(instance_id: String) -> Vec<DuplicateInfo> {
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    let mut files = Vec::new();
    if let Ok(entries) = fs::read_dir(mods_dir) {
        for entry in entries.flatten() {
            if let Ok(name) = entry.file_name().into_string() {
                if name.ends_with(".jar") {
                    files.push(name);
                }
            }
        }
    }

    let mut duplicates = Vec::new();
    let mut processed = std::collections::HashSet::new();

    for i in 0..files.len() {
        if processed.contains(&files[i]) { continue; }
        let mut similar = Vec::new();
        let base_1 = clean_mod_name(&files[i]);

        for j in (i+1)..files.len() {
            if processed.contains(&files[j]) { continue; }
            let base_2 = clean_mod_name(&files[j]);
            if base_1 == base_2 && base_1.len() > 3 {
                similar.push(files[j].clone());
                processed.insert(files[j].clone());
            }
        }

        if !similar.is_empty() {
            duplicates.push(DuplicateInfo {
                filename: files[i].clone(),
                similar,
            });
        }
    }
    duplicates
}

fn get_mod_id_from_jar(path: &std::path::Path) -> Option<String> {
    let file = fs::File::open(path).ok()?;
    let mut archive = ZipArchive::new(file).ok()?;

    if let Ok(mut f) = archive.by_name("fabric.mod.json") {
        let mut s = String::new();
        if f.read_to_string(&mut s).is_ok() {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(&s) {
                if let Some(id) = json.get("id").and_then(|v| v.as_str()) {
                    return Some(id.to_string());
                }
            }
        }
    }

    for name in &["META-INF/mods.toml", "META-INF/neoforge.mods.toml"] {
        if let Ok(mut f) = archive.by_name(name) {
            let mut s = String::new();
            if f.read_to_string(&mut s).is_ok() {
                for line in s.lines() {
                    let line = line.trim();
                    if line.starts_with("modId") && line.contains('=') {
                        let id = line.split('=').nth(1).unwrap_or("").trim().trim_matches('"').trim_matches('\'');
                        if !id.is_empty() {
                            return Some(id.to_string());
                        }
                    }
                }
            }
        }
    }

    None
}

#[derive(Clone)]
struct ModManifest {
    id: String,
    name: String,
    loader: String,
    breaks: Vec<String>,
    conflicts: Vec<String>,
    depends: Vec<String>,
}

fn read_zip_entry<R: Read + std::io::Seek>(archive: &mut ZipArchive<R>, name: &str) -> Option<String> {
    let mut file = archive.by_name(name).ok()?;
    let mut text = String::new();
    file.read_to_string(&mut text).ok()?;
    Some(text)
}

fn parse_fabric_manifest(text: &str) -> Option<ModManifest> {
    let json = serde_json::from_str::<serde_json::Value>(text).ok()?;
    let id = json.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if id.is_empty() {
        return None;
    }
    let name = json.get("name").and_then(|v| v.as_str()).unwrap_or(&id).to_string();
    let breaks = json.get("breaks").and_then(|v| v.as_object())
        .map(|obj| obj.keys().cloned().collect()).unwrap_or_default();
    let conflicts = json.get("conflicts").and_then(|v| v.as_object())
        .map(|obj| obj.keys().cloned().collect()).unwrap_or_default();
    let depends = json.get("depends").and_then(|v| v.as_object())
        .map(|obj| obj.keys().cloned().collect()).unwrap_or_default();
    Some(ModManifest { id, name, loader: "fabric".to_string(), breaks, conflicts, depends })
}

fn parse_toml_manifest(text: &str, fallback_loader: &str) -> Option<ModManifest> {
    let mut id = String::new();
    let mut name = String::new();
    let mut in_dependency = false;
    let mut dep_id = String::new();
    let mut dep_type = String::new();
    let mut entries: Vec<(String, String)> = Vec::new();

    for raw in text.lines() {
        let line = raw.trim();
        if line.starts_with("[[dependencies.") {
            if !dep_id.is_empty() && !dep_type.is_empty() {
                entries.push((dep_id.clone(), dep_type.clone()));
            }
            dep_id.clear();
            dep_type.clear();
            in_dependency = true;
            continue;
        }
        if in_dependency && line.starts_with('[') {
            if !dep_id.is_empty() && !dep_type.is_empty() {
                entries.push((dep_id.clone(), dep_type.clone()));
            }
            dep_id.clear();
            dep_type.clear();
            in_dependency = false;
            continue;
        }
        if in_dependency {
            if line.starts_with("modId") && line.contains('=') {
                dep_id = line.split('=').nth(1).unwrap_or("").trim().trim_matches('"').trim_matches('\'').to_string();
            }
            if line.starts_with("type") && line.contains('=') {
                dep_type = line.split('=').nth(1).unwrap_or("").trim().trim_matches('"').trim_matches('\'').to_lowercase();
            }
            continue;
        }
        if id.is_empty() && line.starts_with("modId") && line.contains('=') {
            id = line.split('=').nth(1).unwrap_or("").trim().trim_matches('"').trim_matches('\'').to_string();
        }
        if name.is_empty() && line.starts_with("displayName") && line.contains('=') {
            name = line.split('=').nth(1).unwrap_or("").trim().trim_matches('"').trim_matches('\'').to_string();
        }
    }
    if !dep_id.is_empty() && !dep_type.is_empty() {
        entries.push((dep_id, dep_type));
    }
    if id.is_empty() {
        return None;
    }
    let lower = text.to_lowercase();
    let loader = if lower.contains("neoforge") {
        "neoforge".to_string()
    } else if lower.contains("forge") {
        "forge".to_string()
    } else {
        fallback_loader.to_string()
    };
    let breaks = entries.iter().filter(|(_, kind)| kind == "incompatible")
        .map(|(dep, _)| dep.clone()).collect();
    let conflicts = entries.iter().filter(|(_, kind)| kind == "discouraged")
        .map(|(dep, _)| dep.clone()).collect();
    let depends = entries.iter().filter(|(_, kind)| kind == "required" || kind == "required_any")
        .map(|(dep, _)| dep.clone()).collect();
    Some(ModManifest { id, name: if name.is_empty() { "без названия".to_string() } else { name }, loader, breaks, conflicts, depends })
}

fn parse_mod_manifest_bytes(bytes: &[u8]) -> Option<ModManifest> {
    let mut archive = ZipArchive::new(Cursor::new(bytes)).ok()?;
    if let Some(text) = read_zip_entry(&mut archive, "fabric.mod.json") {
        return parse_fabric_manifest(&text);
    }
    if let Some(text) = read_zip_entry(&mut archive, "META-INF/neoforge.mods.toml") {
        return parse_toml_manifest(&text, "neoforge");
    }
    if let Some(text) = read_zip_entry(&mut archive, "META-INF/mods.toml") {
        return parse_toml_manifest(&text, "forge");
    }
    None
}

fn installed_mod_manifests(instance_id: &str) -> Vec<(String, String, ModManifest)> {
    let mods_dir = get_instances_dir().join(instance_id).join("mods");
    let mut result = Vec::new();
    if let Ok(entries) = fs::read_dir(mods_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) != Some("jar") {
                continue;
            }
            let filename = entry.file_name().to_string_lossy().to_string();
            if let Ok(bytes) = fs::read(&path) {
                if let Some(manifest) = parse_mod_manifest_bytes(&bytes) {
                    result.push((manifest.id.clone(), filename, manifest));
                }
            }
        }
    }
    result
}

fn loader_display(loader: &str) -> &str {
    match loader {
        "fabric" => "Fabric",
        "quilt" => "Quilt",
        "forge" => "Forge",
        "neoforge" => "NeoForge",
        _ => loader,
    }
}

fn instance_loader(instance_id: &str) -> String {
    let config = get_instances_dir().join(instance_id).join("instance.json");
    if let Ok(text) = fs::read_to_string(config) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) {
            return json.get("loader").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
        }
    }
    String::new()
}

#[command]
pub fn check_mod_conflicts(instance_id: String) -> Vec<ModConflict> {
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    let mut id_map: HashMap<String, Vec<String>> = HashMap::new();
    let mut manifests: Vec<(String, ModManifest)> = Vec::new();
    let loader = instance_loader(&instance_id);

    if let Ok(entries) = fs::read_dir(&mods_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) == Some("jar") {
                if let Some(filename) = entry.file_name().to_str() {
                    if let Some(mod_id) = get_mod_id_from_jar(&path) {
                        id_map.entry(mod_id).or_default().push(filename.to_string());
                    }
                    if let Ok(bytes) = fs::read(&path) {
                        if let Some(manifest) = parse_mod_manifest_bytes(&bytes) {
                            manifests.push((filename.to_string(), manifest));
                        }
                    }
                }
            }
        }
    }

    let mut conflicts = Vec::new();
    for (mod_id, files) in id_map {
        if files.len() > 1 {
            conflicts.push(ModConflict {
                mod_id,
                files,
                kind: "duplicate".to_string(),
                detail: "Установлено несколько версий одного мода.".to_string(),
            });
        }
    }
    for (filename, manifest) in &manifests {
        let compatible = match manifest.loader.as_str() {
            "fabric" => loader == "fabric" || loader == "quilt",
            "quilt" => loader == "fabric" || loader == "quilt",
            "forge" => loader == "forge",
            "neoforge" => loader == "neoforge",
            _ => true,
        };
        if !compatible && !loader.is_empty() {
            conflicts.push(ModConflict {
                mod_id: manifest.id.clone(),
                files: vec![filename.clone()],
                kind: "loader".to_string(),
                detail: format!("Мод для {}, сборка использует {}.", loader_display(&manifest.loader), loader_display(&loader)),
            });
        }
        for (other_name, other) in &manifests {
            if filename == other_name {
                continue;
            }
            if manifest.conflicts.iter().any(|id| id == &other.id)
                || other.conflicts.iter().any(|id| id == &manifest.id) {
                conflicts.push(ModConflict {
                    mod_id: manifest.id.clone(),
                    files: vec![filename.clone(), other_name.clone()],
                    kind: "manifest".to_string(),
                    detail: format!("«{}» и «{}» объявлены несовместимыми.", manifest.name, other.name),
                });
            }
        }
    }
    let mut seen = HashSet::new();
    conflicts.retain(|item| seen.insert(format!("{}:{}:{}", item.kind, item.mod_id, item.files.join("|"))));
    conflicts
}

#[command]
pub async fn get_missing_dependencies(project_id: String, mc_version: String, loader: String) -> Result<Vec<DependencyInfo>, String> {
    let client = crate::utils::http_client();
    let user_agent = "OverlookLauncher/1.0";

    let res = client.get(format!("https://api.modrinth.com/v2/project/{}/version", project_id))
        .query(&[
            ("game_versions", format!("[\"{}\"]", mc_version)),
            ("loaders", format!("[\"{}\"]", loader.to_lowercase())),
        ])
        .header("User-Agent", user_agent)
        .send().await.map_err(|e| e.to_string())?;

    if !res.status().is_success() { return Ok(vec![]); }

    let versions: Vec<serde_json::Value> = res.json().await.map_err(|e| e.to_string())?;
    let mut deps = Vec::new();

    if let Some(latest) = versions.first() {
        if let Some(deps_arr) = latest.get("dependencies").and_then(|d| d.as_array()) {
            for dep in deps_arr {
                if dep.get("dependency_type").and_then(|t| t.as_str()) == Some("required") {
                    if let Some(dep_id) = dep.get("project_id").and_then(|v| v.as_str()) {
                        let name_res = client.get(format!("https://api.modrinth.com/v2/project/{}", dep_id))
                            .header("User-Agent", user_agent)
                            .send().await;
                        let title = if let Ok(nr) = name_res {
                            if let Ok(nd) = nr.json::<serde_json::Value>().await {
                                nd.get("title").and_then(|t| t.as_str()).unwrap_or(dep_id).to_string()
                            } else { dep_id.to_string() }
                        } else { dep_id.to_string() };

                        deps.push(DependencyInfo { project_id: dep_id.to_string(), title });
                    }
                }
            }
        }
    }
    Ok(deps)
}

#[command]
pub fn get_screenshots(instance_id: String) -> Vec<String> {
    let dir = get_instances_dir().join(&instance_id).join("screenshots");
    let mut files = Vec::new();
    if dir.exists() {
        if let Ok(entries) = fs::read_dir(dir) {
            for entry in entries.flatten() {
                if let Ok(name) = entry.file_name().into_string() {
                    if name.ends_with(".png") || name.ends_with(".jpg") || name.ends_with(".jpeg") {
                        files.push(name);
                    }
                }
            }
        }
    }
    files.sort_by(|a, b| b.cmp(a));
    files
}

#[command]
pub fn delete_screenshot(instance_id: String, filename: String) -> Result<(), String> {
    let path = get_instances_dir().join(&instance_id).join("screenshots").join(filename);
    if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[command]
pub fn open_path(path: String) -> Result<(), String> {
    tauri_plugin_opener::open_path(path, None::<&str>).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn open_error_site() -> Result<(), String> {
    let dir = crate::config::get_launcher_dir().join("errors");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join("index.html");
    fs::write(&path, include_str!("../../src/public/errors/index.html")).map_err(|e| e.to_string())?;
    tauri_plugin_opener::open_path(path.to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn open_url(url: String) -> Result<(), String> {
    tauri_plugin_opener::open_url(url, None::<&str>).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn delete_mod_file(instance_id: String, filename: String) -> Result<(), String> {
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    let path = mods_dir.join(&filename);
    if path.exists() {
        fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[command]
pub async fn check_mod_update(instance_id: String, filename: String, mc_version: String, loader: String) -> Result<ModUpdateInfo, String> {
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    let file_path = mods_dir.join(&filename);
    if !file_path.exists() { return Err("Файл не найден".to_string()); }

    let client = crate::utils::http_client();
    let user_agent = "OverlookLauncher/1.0";
    let hash = compute_sha512(&file_path)?;

    let url = format!("https://api.modrinth.com/v2/version_file/{}", hash);
    let res = client.get(&url)
        .query(&[("algorithm", "sha512")])
        .header("User-Agent", user_agent)
        .send().await.map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        return Ok(ModUpdateInfo { has_update: false, is_compatible: true, download_url: None, new_filename: None });
    }

    let data: serde_json::Value = res.json().await.map_err(|e| e.to_string())?;
    let project_id = data.get("project_id").and_then(|v| v.as_str()).unwrap_or_default();
    let current_version_id = data.get("id").and_then(|v| v.as_str()).unwrap_or_default();

    let check_res = client.get(format!("https://api.modrinth.com/v2/project/{}/version", project_id))
        .query(&[
            ("game_versions", format!("[\"{}\"]", mc_version)),
            ("loaders", format!("[\"{}\"]", loader.to_lowercase())),
        ])
        .header("User-Agent", user_agent)
        .send().await.map_err(|e| e.to_string())?;

    if !check_res.status().is_success() {
        return Ok(ModUpdateInfo { has_update: false, is_compatible: false, download_url: None, new_filename: None });
    }

    let versions: Vec<serde_json::Value> = check_res.json().await.map_err(|e| e.to_string())?;

    if let Some(latest) = versions.first() {
        let latest_id = latest.get("id").and_then(|v| v.as_str()).unwrap_or_default();

        let mut download_url = None;
        let mut new_filename = None;

        if let Some(files) = latest.get("files").and_then(|f| f.as_array()) {
            if let Some(file) = files.first() {
                download_url = file.get("url").and_then(|u| u.as_str()).map(|s| s.to_string());
                new_filename = file.get("filename").and_then(|f| f.as_str()).map(|s| s.to_string());
            }
        }

        if latest_id != current_version_id {
            return Ok(ModUpdateInfo { has_update: true, is_compatible: true, download_url, new_filename });
        } else {
            return Ok(ModUpdateInfo { has_update: false, is_compatible: true, download_url: None, new_filename: None });
        }
    }

    Ok(ModUpdateInfo { has_update: false, is_compatible: false, download_url: None, new_filename: None })
}

#[command]
pub async fn update_mod_file(instance_id: String, old_filename: String, download_url: String, new_filename: String) -> Result<(), String> {
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    if !mods_dir.exists() {
        fs::create_dir_all(&mods_dir).map_err(|e| e.to_string())?;
    }

    let was_disabled = old_filename.ends_with(".disabled");
    let actual_new_name = if was_disabled && !new_filename.ends_with(".disabled") {
        format!("{}.disabled", new_filename)
    } else {
        new_filename.clone()
    };

    let client = crate::utils::http_client();
    let bytes = client.get(&download_url)
        .header("User-Agent", "OverlookLauncher/1.0")
        .send().await.map_err(|e| e.to_string())?
        .bytes().await.map_err(|e| e.to_string())?;

    fs::write(mods_dir.join(&actual_new_name), bytes).map_err(|e| e.to_string())?;

    if old_filename != actual_new_name {
        let old_path = mods_dir.join(&old_filename);
        if old_path.exists() {
            let _ = fs::remove_file(&old_path);
        }
    }

    Ok(())
}

#[command]
pub async fn check_mod_dependencies(instance_id: String, filename: String, mc_version: String, loader: String) -> Result<Vec<String>, String> {
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    let file_path = mods_dir.join(&filename);
    if !file_path.exists() { return Err("Файл не найден".to_string()); }

    let client = crate::utils::http_client();
    let user_agent = "OverlookLauncher/1.0";
    let hash = compute_sha512(&file_path)?;

    let url = format!("https://api.modrinth.com/v2/version_file/{}", hash);
    let res = client.get(&url)
        .query(&[("algorithm", "sha512")])
        .header("User-Agent", user_agent)
        .send().await.map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        return Err("Мод не найден на Modrinth".to_string());
    }

    let data: serde_json::Value = res.json().await.map_err(|e| e.to_string())?;

    let project_id = data.get("project_id").and_then(|v| v.as_str()).unwrap_or_default();
    let check_res = client.get(format!("https://api.modrinth.com/v2/project/{}/version", project_id))
        .query(&[
            ("game_versions", format!("[\"{}\"]", mc_version)),
            ("loaders", format!("[\"{}\"]", loader.to_lowercase())),
        ])
        .header("User-Agent", user_agent)
        .send().await.map_err(|e| e.to_string())?;
    let versions: Vec<serde_json::Value> = check_res.json().await.map_err(|e| e.to_string())?;

    if versions.is_empty() {
        return Ok(vec!["INCOMPATIBLE".to_string()]);
    }

    let mut missing_deps = Vec::new();

    if let Some(deps) = data.get("dependencies").and_then(|d| d.as_array()) {
        for dep in deps {
            if let Some(dep_project_id) = dep.get("project_id").and_then(|v| v.as_str()) {
                let mut found = false;
                if let Ok(entries) = fs::read_dir(&mods_dir) {
                    for entry in entries.flatten() {
                        let path = entry.path();
                        if path.is_file() && path.extension().and_then(|s| s.to_str()) == Some("jar") {
                            if let Ok(dep_hash) = compute_sha512(&path) {
                                let dep_url = format!("https://api.modrinth.com/v2/version_file/{}", dep_hash);
                                if let Ok(dep_res) = client.get(&dep_url)
                                    .query(&[("algorithm", "sha512")])
                                    .header("User-Agent", user_agent)
                                    .send().await
                                {
                                    if dep_res.status().is_success() {
                                        if let Ok(dep_data) = dep_res.json::<serde_json::Value>().await {
                                            if dep_data.get("project_id").and_then(|v| v.as_str()) == Some(dep_project_id) {
                                                found = true;
                                                break;
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                if !found {
                    let name_url = format!("https://api.modrinth.com/v2/project/{}", dep_project_id);
                    if let Ok(name_res) = client.get(&name_url).header("User-Agent", "OverlookLauncher/1.0").send().await {
                        if let Ok(name_data) = name_res.json::<serde_json::Value>().await {
                            let title = name_data.get("title").and_then(|t| t.as_str()).unwrap_or(dep_project_id);
                            missing_deps.push(title.to_string());
                        }
                    } else {
                        missing_deps.push(dep_project_id.to_string());
                    }
                }
            }
        }
    }
    Ok(missing_deps)
}

#[command]
pub fn get_folder_content(id: String, folder: String) -> Vec<ModFileInfo> {
    let dir = get_instances_dir().join(&id).join(&folder);
    let mut files = Vec::new();
    if dir.exists() {
        if let Ok(entries) = fs::read_dir(dir) {
            for entry in entries.flatten() {
                if let Ok(name) = entry.file_name().into_string() {
                    if name.ends_with(".jar") || name.ends_with(".jar.disabled") || name.ends_with(".zip") || name.ends_with(".zip.disabled") || (folder == "saves" && entry.path().is_dir()) {
                        files.push(ModFileInfo {
                            clean: clean_mod_name(&name),
                            raw: name,
                        });
                    }
                }
            }
        }
    }
    files.sort_by(|a, b| a.raw.cmp(&b.raw));
    files
}

#[command]
pub fn toggle_file(id: String, folder: String, filename: String) -> Result<bool, String> {
    let dir = get_instances_dir().join(&id).join(&folder);
    let path = dir.join(&filename);
    if !path.exists() { return Err("File not found".into()); }

    if path.is_dir() {
        return Ok(true);
    }

    if filename.ends_with(".disabled") {
        let new_name = filename.replace(".disabled", "");
        fs::rename(&path, dir.join(&new_name)).map_err(|e| e.to_string())?;
        Ok(true)
    } else {
        let new_name = format!("{}.disabled", filename);
        fs::rename(&path, dir.join(&new_name)).map_err(|e| e.to_string())?;
        Ok(false)
    }
}

#[command]
pub async fn search_modrinth(query: String, mc_version: String, loader: String, project_type: String, is_initial: bool, offset: usize) -> Result<String, String> {
    let client = crate::utils::http_client();

    let mut facets = format!(r#"[["project_type:{}"]]"#, project_type);
    if project_type == "mod" {
        facets = format!(r#"[["project_type:{}"],["versions:{}"],["categories:{}"]]"#, project_type, mc_version, loader.to_lowercase());
    }

    let mut req = client.get("https://api.modrinth.com/v2/search")
        .header("User-Agent", "OverlookLauncher/1.0")
        .query(&[("query", &query), ("facets", &facets), ("limit", &"20".to_string()), ("offset", &offset.to_string())]);

    if is_initial {
        req = req.query(&[("index", &"downloads".to_string())]);
    }

    let cache_key = format!("mr_search_{:x}_{}.json", md5::compute(format!("{}|{}|{}|{}|{}", query, mc_version, loader, project_type, offset).as_bytes()), if is_initial { 1 } else { 0 });
    if let Some(text) = crate::cache::load_cached_data::<String>(&cache_key, 900) {
        return Ok(text);
    }
    let res = req.send().await.map_err(|e| e.to_string())?;
    let text = res.text().await.map_err(|e| e.to_string())?;
    crate::cache::save_cached_data(&cache_key, text.clone());
    Ok(text)
}

fn curseforge_bases() -> Vec<String> {
    let mut bases = Vec::new();
    if let Ok(key) = std::env::var("OVERLOOK_CF_API_KEY") {
        if !key.trim().is_empty() {
            bases.push(format!("https://api.curseforge.com/v1|{}", key.trim()));
        }
    }
    if let Some(value) = crate::config::load_config("curseforge_api_key".to_string()) {
        if !value.trim().is_empty() {
            bases.push(format!("https://api.curseforge.com/v1|{}", value.trim()));
        }
    }
    bases.push("https://api.mcim.831113.xyz/curseforge/v1|".to_string());
    bases.push("https://api.curse.tools/v1/cf|".to_string());
    bases
}

pub(crate) async fn fetch_curseforge(client: &reqwest::Client, path: &str) -> Result<String, String> {
    let mut last_error = String::from("CurseForge недоступен");
    for base in curseforge_bases() {
        let mut parts = base.splitn(2, '|');
        let root = parts.next().unwrap_or("");
        let key = parts.next().unwrap_or("");
        if root.is_empty() { continue; }
        let url = format!("{}{}", root.trim_end_matches('/'), path);
        let mut request = client.get(&url)
            .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36")
            .header("Accept", "application/json");
        if !key.is_empty() {
            request = request.header("x-api-key", key);
        }
        match request.send().await {
            Ok(res) => {
                if res.status().is_success() {
                    if let Ok(text) = res.text().await {
                        return Ok(text);
                    }
                } else {
                    last_error = format!("{} HTTP {}", root, res.status());
                }
            }
            Err(e) => { last_error = format!("{}: {}", root, e); }
        }
    }
    Err(last_error)
}

#[command]
pub async fn search_curseforge(query: String, mc_version: String, loader: String, project_type: String, is_initial: bool, offset: usize) -> Result<String, String> {
    let client = crate::utils::http_client();

    let class_id = match project_type.as_str() {
        "mod" => 6,
        "shader" => 12,
        "resourcepack" => 17,
        _ => 6
    };

    let mod_loader_type = match loader.to_lowercase().as_str() {
        "forge" => 1,
        "fabric" => 4,
        "neoforge" => 6,
        "quilt" => 5,
        _ => 0
    };

    let cache_key = format!("cf_search_{:x}.json", md5::compute(format!("{}|{}|{}|{}|{}", query, mc_version, loader, project_type, offset).as_bytes()));
    if let Some(text) = crate::cache::load_cached_data::<String>(&cache_key, 900) {
        return Ok(text);
    }

    let mut path = format!(
        "/mods/search?gameId=432&classId={}&gameVersion={}&pageSize=20&index={}",
        class_id, mc_version, offset
    );
    if mod_loader_type > 0 && project_type == "mod" {
        path = format!("{}&modLoaderType={}", path, mod_loader_type);
    }
    if !query.is_empty() {
        path = format!("{}&searchFilter={}", path, urlencoding::encode(&query));
    }
    if is_initial {
        path = format!("{}&sortField=6&sortOrder=desc", path);
    }

    let mut text = fetch_curseforge(&client, &path).await?;
    if text.contains("\"data\":[]") && mod_loader_type > 0 && project_type == "mod" {
        let fallback = format!(
            "/mods/search?gameId=432&classId={}&gameVersion={}&pageSize=20&index={}{}{}",
            class_id, mc_version, offset,
            if query.is_empty() { String::new() } else { format!("&searchFilter={}", urlencoding::encode(&query)) },
            if is_initial { "&sortField=6&sortOrder=desc" } else { "" }
        );
        if let Ok(fallback_text) = fetch_curseforge(&client, &fallback).await {
            if !fallback_text.contains("\"data\":[]") {
                text = fallback_text;
            }
        }
    }
    crate::cache::save_cached_data(&cache_key, text.clone());
    Ok(text)
}

#[command]
pub async fn install_curseforge_mod(mod_id: i64, mc_version: String, loader: String, instance_id: String, project_type: String) -> Result<(), String> {
    let client = crate::utils::http_client();

    let mod_loader_type = match loader.to_lowercase().as_str() {
        "forge" => 1,
        "fabric" => 4,
        "neoforge" => 6,
        "quilt" => 5,
        _ => 0
    };

    let folder = match project_type.as_str() {
        "mod" => "mods",
        "shader" => "shaderpacks",
        "resourcepack" => "resourcepacks",
        _ => "mods"
    };

    let mut path = format!("/mods/{}/files?gameVersion={}&pageSize=50", mod_id, mc_version);
    if mod_loader_type > 0 && project_type == "mod" {
        path = format!("{}&modLoaderType={}", path, mod_loader_type);
    }
    let mut data: serde_json::Value = serde_json::from_str(&fetch_curseforge(&client, &path).await?)
        .map_err(|e| format!("Некорректный ответ CurseForge: {}", e))?;
    let mut files_opt = data.get("data").and_then(|d| d.as_array()).cloned().unwrap_or_default();
    if files_opt.is_empty() {
        let fallback = format!("/mods/{}/files?gameVersion={}&pageSize=50", mod_id, mc_version);
        if let Ok(text) = fetch_curseforge(&client, &fallback).await {
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) {
                files_opt = json.get("data").and_then(|d| d.as_array()).cloned().unwrap_or_default();
                data = json;
            }
        }
    }
    let _ = data;
    let file = files_opt.iter().find(|item| {
        item.get("gameVersions").and_then(|v| v.as_array())
            .map(|list| list.iter().any(|entry| entry.as_str() == Some(mc_version.as_str())))
            .unwrap_or(true)
    }).or_else(|| files_opt.first()).ok_or_else(|| "CurseForge не вернул файлов для этой версии Minecraft. Попробуйте скачать мод вручную.".to_string())?;

    let file_name = file.get("fileName").and_then(|f| f.as_str()).ok_or("У файла нет имени")?;
    let file_id = file.get("id").and_then(|i| i.as_i64()).unwrap_or(0);
    let download_url = file.get("downloadUrl").and_then(|u| u.as_str()).map(|value| value.to_string());
    let fallback_url = format!("https://mediafilez.forgecdn.net/files/{}/{}/{}", file_id / 1000, file_id % 1000, urlencoding::encode(file_name));
    let bytes = match download_url {
        Some(url) => client.get(url).header("User-Agent", "OverlookLauncher/1.0").send().await
            .map_err(|e| e.to_string())?.bytes().await.map_err(|e| e.to_string())?,
        None => client.get(&fallback_url).header("User-Agent", "OverlookLauncher/1.0").send().await
            .map_err(|e| e.to_string())?.bytes().await.map_err(|e| e.to_string())?,
    };

    let target_dir = get_instances_dir().join(&instance_id).join(folder);
    fs::create_dir_all(&target_dir).map_err(|e| e.to_string())?;
    fs::write(target_dir.join(file_name), bytes).map_err(|e| e.to_string())?;
    if project_type == "mod" {
        register_installed_mod(instance_id.clone(), mod_id.to_string(), "curseforge".to_string(), file_name.to_string(), file_name.to_string());
    }
    Ok(())
}

#[command]
pub async fn install_modrinth_mod(project_id: String, mc_version: String, loader: String, instance_id: String, project_type: String) -> Result<(), String> {
    let client = crate::utils::http_client();
    let folder = match project_type.as_str() {
        "mod" => "mods",
        "shader" => "shaderpacks",
        "resourcepack" => "resourcepacks",
        _ => "mods"
    };
    let mods_dir = get_instances_dir().join(&instance_id).join(folder);
    fs::create_dir_all(&mods_dir).map_err(|e| e.to_string())?;

    let mut queue: Vec<(String, bool, Option<String>)> = vec![(project_id.clone(), true, None)];
    let mut visited: HashSet<String> = HashSet::new();

    while let Some((current_project_id, is_root, exact_version_id)) = queue.pop() {
        if !visited.insert(current_project_id.clone()) { continue; }
        let slug = project_slug(&client, &current_project_id).await;
        if !is_root && dependency_already_installed(&instance_id, &current_project_id, &slug) {
            continue;
        }
        let selected_loader = if project_type == "mod" { loader.clone() } else { String::new() };
        let version = match exact_version_id {
            Some(id) => match fetch_modrinth_version(&client, &id).await {
                Ok(value) => {
                    let mc_ok = value.get("game_versions").and_then(|v| v.as_array())
                        .map(|list| list.iter().any(|item| item.as_str() == Some(mc_version.as_str()))).unwrap_or(true);
                    if mc_ok { value } else { pick_modrinth_version(&client, &current_project_id, &mc_version, &selected_loader).await? }
                }
                Err(_) => pick_modrinth_version(&client, &current_project_id, &mc_version, &selected_loader).await?,
            },
            None => pick_modrinth_version(&client, &current_project_id, &mc_version, &selected_loader).await?,
        };
        let filename = download_modrinth_value(&client, &mods_dir, &version, None, false).await?;
        if project_type == "mod" {
            register_installed_mod(instance_id.clone(), current_project_id.clone(), "modrinth".to_string(), slug.clone(), filename);
        }
        if project_type != "mod" { continue; }
        if let Some(deps) = version.get("dependencies").and_then(|d| d.as_array()) {
            for dep in deps {
                if dep.get("dependency_type").and_then(|t| t.as_str()) != Some("required") { continue; }
                let dep_project_id = dep.get("project_id").and_then(|v| v.as_str()).unwrap_or("");
                if dep_project_id.is_empty() { continue; }
                if dependency_already_installed(&instance_id, dep_project_id, "") { continue; }
                let version_id = dep.get("version_id").and_then(|v| v.as_str()).map(|v| v.to_string());
                queue.push((dep_project_id.to_string(), false, version_id));
            }
        }
    }
    Ok(())
}

async fn fetch_modrinth_version(client: &reqwest::Client, version_id: &str) -> Result<serde_json::Value, String> {
    let res = client.get(format!("https://api.modrinth.com/v2/version/{}", version_id))
        .header("User-Agent", "OverlookLauncher/1.0")
        .send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("Версия Modrinth не найдена: HTTP {}", res.status()));
    }
    res.json().await.map_err(|e| e.to_string())
}

async fn find_modrinth_project_id(client: &reqwest::Client, file_path: &std::path::Path) -> Result<String, String> {
    let hash = compute_sha512(&file_path.to_path_buf())?;
    let res = client.get(format!("https://api.modrinth.com/v2/version_file/{}", hash))
        .query(&[("algorithm", "sha512")])
        .header("User-Agent", "OverlookLauncher/1.0")
        .send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err("Мод не найден на Modrinth".to_string());
    }
    let data: serde_json::Value = res.json().await.map_err(|e| e.to_string())?;
    data.get("project_id").and_then(|v| v.as_str()).map(|v| v.to_string())
        .ok_or_else(|| "У мода нет project_id".to_string())
}

#[command]
pub async fn get_mod_versions(instance_id: String, filename: String, mc_version: String, loader: String) -> Result<Vec<ModVersionInfo>, String> {
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    let file_path = mods_dir.join(&filename);
    if !file_path.exists() {
        return Err("Файл мода не найден".to_string());
    }

    let client = crate::utils::http_client();
    let project_id = find_modrinth_project_id(&client, &file_path).await?;
    let res = client.get(format!("https://api.modrinth.com/v2/project/{}/version", project_id))
        .query(&[
            ("game_versions", format!("[\"{}\"]", mc_version)),
            ("loaders", format!("[\"{}\"]", loader.to_lowercase())),
        ])
        .header("User-Agent", "OverlookLauncher/1.0")
        .send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("Не удалось получить версии мода: HTTP {}", res.status()));
    }
    let mut versions: Vec<serde_json::Value> = res.json().await.map_err(|e| e.to_string())?;
    if versions.is_empty() {
        let fallback = client.get(format!("https://api.modrinth.com/v2/project/{}/version", project_id))
            .query(&[("game_versions", format!("[\"{}\"]", mc_version))])
            .header("User-Agent", "OverlookLauncher/1.0")
            .send().await.map_err(|e| e.to_string())?;
        if fallback.status().is_success() {
            versions = fallback.json().await.map_err(|e| e.to_string())?;
        }
    }
    Ok(versions.into_iter().map(|v| ModVersionInfo {
        id: v.get("id").and_then(|x| x.as_str()).unwrap_or_default().to_string(),
        version_number: v.get("version_number").and_then(|x| x.as_str()).unwrap_or_default().to_string(),
        name: v.get("name").and_then(|x| x.as_str()).unwrap_or_default().to_string(),
        game_versions: v.get("game_versions").and_then(|x| x.as_array())
            .map(|a| a.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect()).unwrap_or_default(),
        loaders: v.get("loaders").and_then(|x| x.as_array())
            .map(|a| a.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect()).unwrap_or_default(),
        date_published: v.get("date_published").and_then(|x| x.as_str()).unwrap_or_default().to_string(),
    }).collect())
}

#[command]
pub async fn install_modrinth_version(instance_id: String, old_filename: String, version_id: String, mc_version: String, loader: String) -> Result<(), String> {
    let client = crate::utils::http_client();
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    let was_disabled = old_filename.ends_with(".disabled");
    let version = fetch_modrinth_version(&client, &version_id).await?;
    let filename = download_modrinth_value(&client, &mods_dir, &version, Some(&old_filename), was_disabled).await?;
    let project_id = version.get("project_id").and_then(|v| v.as_str()).unwrap_or("");
    if !project_id.is_empty() {
        let slug = project_slug(&client, project_id).await;
        register_installed_mod(instance_id.clone(), project_id.to_string(), "modrinth".to_string(), slug, filename);
    }
    if let Some(deps) = version.get("dependencies").and_then(|d| d.as_array()) {
        for dep in deps {
            if dep.get("dependency_type").and_then(|t| t.as_str()) != Some("required") { continue; }
            let dep_project_id = dep.get("project_id").and_then(|v| v.as_str()).unwrap_or("");
            if dep_project_id.is_empty() { continue; }
            let dep_slug = project_slug(&client, dep_project_id).await;
            if dependency_already_installed(&instance_id, dep_project_id, &dep_slug) { continue; }
            if let Ok(dep_version) = pick_modrinth_version(&client, dep_project_id, &mc_version, &loader).await {
                if let Ok(dep_name) = download_modrinth_value(&client, &mods_dir, &dep_version, None, false).await {
                    register_installed_mod(instance_id.clone(), dep_project_id.to_string(), "modrinth".to_string(), dep_slug, dep_name);
                }
            }
        }
    }
    Ok(())
}

fn read_jar_entry(path: &std::path::Path, entry_name: &str) -> Option<String> {
    let file = fs::File::open(path).ok()?;
    let mut archive = ZipArchive::new(file).ok()?;
    let mut f = archive.by_name(entry_name).ok()?;
    let mut text = String::new();
    f.read_to_string(&mut text).ok()?;
    Some(text)
}

#[command]
pub fn check_missing_mod_dependencies(instance_id: String) -> Vec<MissingModDependency> {
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    let mut installed = std::collections::HashSet::new();
    let mut requirements: Vec<(String, String)> = Vec::new();

    if let Ok(entries) = fs::read_dir(&mods_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) != Some("jar") {
                continue;
            }
            let filename = entry.file_name().to_string_lossy().to_string();
            let own_id = get_mod_id_from_jar(&path);
            if let Some(own) = &own_id {
                installed.insert(own.clone());
            }

            if let Some(text) = read_jar_entry(&path, "fabric.mod.json") {
                if let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) {
                    if let Some(depends) = json.get("depends").and_then(|v| v.as_object()) {
                        for key in depends.keys() {
                            if key != "minecraft" && key != "fabricloader" && key != "java" {
                                requirements.push((key.clone(), filename.clone()));
                            }
                        }
                    }
                }
            }

            for entry_name in ["META-INF/mods.toml", "META-INF/neoforge.mods.toml"] {
                if let Some(text) = read_jar_entry(&path, entry_name) {
                    let mut mod_ids = Vec::new();
                    for line in text.lines() {
                        let line = line.trim();
                        if line.starts_with("modId") && line.contains('=') {
                            let id = line.split('=').nth(1).unwrap_or("").trim().trim_matches('"').trim_matches('\'');
                            if !id.is_empty() {
                                mod_ids.push(id.to_string());
                            }
                        }
                    }
                    for id in mod_ids.into_iter().skip(1) {
                        requirements.push((id, filename.clone()));
                    }
                }
            }
        }
    }

    let mut missing = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for (dependency, required_by) in requirements {
        if installed.contains(&dependency) { continue; }
        let key = format!("{}:{}", dependency, required_by);
        if seen.insert(key) {
            missing.push(MissingModDependency { mod_id: dependency, required_by });
        }
    }
    missing
}


#[command]
pub async fn get_mod_icon(instance_id: String, filename: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || read_mod_icon(instance_id, filename)).await.ok().flatten()
}

fn read_mod_icon(instance_id: String, filename: String) -> Option<String> {
    let mods_dir = get_instances_dir().join(&instance_id).join("mods");
    let mut path = mods_dir.join(&filename);
    if !path.exists() {
        path = mods_dir.join(format!("{}.disabled", filename));
    }
    let file = fs::File::open(path).ok()?;
    let mut archive = ZipArchive::new(file).ok()?;
    let mut icon_name: Option<(u8, usize, String)> = None;
    for index in 0..archive.len() {
        let entry = match archive.by_index(index) { Ok(value) => value, Err(_) => continue };
        let name = entry.name().replace('\\', "/");
        let lower = name.to_lowercase();
        if !lower.ends_with(".png") || lower.contains("__macosx") { continue; }
        let score = if lower == "icon.png" { 0 }
            else if lower.ends_with("/icon.png") { 1 }
            else if lower.contains("icon") { 2 }
            else if lower == "logo.png" || lower.ends_with("/logo.png") || lower.contains("logo") { 3 }
            else if lower.ends_with("pack.png") { 4 }
            else { 5 };
        if score >= 5 { continue; }
        let candidate = (score, name.len(), name);
        let better = match &icon_name {
            Some((best_score, best_len, _)) => candidate.0 < *best_score || (candidate.0 == *best_score && candidate.1 < *best_len),
            None => true,
        };
        if better { icon_name = Some(candidate); }
    }
    let icon_name = icon_name?.2;
    let mut entry = archive.by_name(&icon_name).ok()?;
    if entry.size() > 2 * 1024 * 1024 { return None; }
    let mut bytes = Vec::new();
    entry.read_to_end(&mut bytes).ok()?;
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    Some(format!("data:image/png;base64,{}", encoded))
}


#[command]
pub fn get_mod_graph(instance_id: String) -> ModGraph {
    let manifests = installed_mod_manifests(&instance_id);
    let installed: HashSet<String> = manifests.iter().map(|(_, _, m)| m.id.clone()).collect();
    let mut nodes: Vec<ModGraphNode> = Vec::new();
    let mut seen_nodes: HashSet<String> = HashSet::new();
    for (_, filename, manifest) in &manifests {
        if !seen_nodes.insert(manifest.id.clone()) { continue; }
        nodes.push(ModGraphNode {
            id: manifest.id.clone(),
            name: manifest.name.clone(),
            filename: filename.clone(),
            loader: manifest.loader.clone(),
        });
    }
    let mut edges: Vec<ModGraphEdge> = Vec::new();
    let mut seen_edges: HashSet<String> = HashSet::new();
    for (_, _, manifest) in &manifests {
        for dep in &manifest.depends {
            if dep == &manifest.id || !installed.contains(dep) { continue; }
            if ["minecraft", "fabricloader", "java", "forge", "neoforge", "quilt_loader"].contains(&dep.as_str()) { continue; }
            if seen_edges.insert(format!("dep:{}:{}", manifest.id, dep)) {
                edges.push(ModGraphEdge { from: manifest.id.clone(), to: dep.clone(), kind: "dependency".to_string() });
            }
        }
        for dep in &manifest.conflicts {
            if dep == &manifest.id || !installed.contains(dep) { continue; }
            let mut key_pair = [manifest.id.clone(), dep.clone()];
            key_pair.sort();
            if seen_edges.insert(format!("conf:{}:{}", key_pair[0], key_pair[1])) {
                edges.push(ModGraphEdge { from: manifest.id.clone(), to: dep.clone(), kind: "conflict".to_string() });
            }
        }
    }
    ModGraph { nodes, edges }
}

#[command]
pub fn suggest_mod_alternatives(instance_id: String, filename: String) -> Vec<ModAlternative> {
    let key = filename.to_lowercase();
    let loader = instance_loader(&instance_id);
    let mut result: Vec<ModAlternative> = Vec::new();
    fn push(result: &mut Vec<ModAlternative>, title: &str, query: &str, reason: &str) {
        result.push(ModAlternative { title: title.to_string(), query: query.to_string(), reason: reason.to_string() });
    }
    if key.contains("optifine") || key.contains("optifabric") {
        push(&mut result, "Sodium", "sodium", "Современный рендер с высоким FPS для Fabric/NeoForge.");
        push(&mut result, "Iris Shaders", "iris", "Шейдеры вместо OptiFine, совместимо с Sodium.");
        push(&mut result, "Embeddium", "embeddium", "Аналог Sodium для Forge-сборок.");
    } else if key.contains("iris") {
        push(&mut result, "Oculus", "oculus", "Порт Iris для Forge.");
    } else if key.contains("sodium") {
        push(&mut result, "Embeddium", "embeddium", "Sodium-совместимый рендер для Forge.");
        push(&mut result, "Sodium Extra", "sodium-extra", "Дополнительные настройки графики.");
    } else if key.contains("jei") {
        push(&mut result, "REI", "roughly-enough-items", "Современный просмотр рецептов.");
        push(&mut result, "EMI", "emi", "Лёгкая альтернатива JEI с поддержкой рецептов.");
    } else if key.contains("rei") {
        push(&mut result, "EMI", "emi", "Более быстрый просмотр рецептов.");
        push(&mut result, "JEI", "jei", "Классический просмотр рецептов.");
    } else if key.contains("journeymap") || key.contains("journey-map") {
        push(&mut result, "Xaero's Minimap", "xaeros-minimap", "Активно развиваемая карта и миникарта.");
    } else if key.contains("inventorytweaks") || key.contains("inventory-tweaks") {
        push(&mut result, "Inventory Profiles Next", "inventory-profiles-next", "Сортировка и профили инвентаря.");
    } else if key.contains("foamfix") {
        push(&mut result, "ModernFix", "modernfix", "Современная оптимизация памяти и запуска.");
    } else if key.contains("phosphor") {
        push(&mut result, "Starlight", "starlight", "Быстрый и совместимый движок освещения.");
    } else if key.contains("betterfps") {
        push(&mut result, "FerriteCore", "ferritecore", "Снижает потребление памяти.");
        push(&mut result, "ModernFix", "modernfix", "Комплексная оптимизация загрузки.");
    } else if key.contains("ctm") || key.contains("connectedtextures") {
        push(&mut result, "Continuity", "continuity", "Соединённые текстуры для Fabric.");
    } else if key.contains("mousetweaks") {
        push(&mut result, "Mouse Tweaks", "mouse-tweaks", "Актуальная версия управления инвентарём.");
    } else {
        let base = key.replace(".jar.disabled", "").replace(".jar", "");
        let short = base.split('-').next().unwrap_or(&base).to_string();
        push(&mut result, "Поиск форков", &short, "Мод не в списке известных — поищем актуальный форк по имени.");
    }
    if loader == "forge" || loader == "neoforge" {
        if result.iter().any(|item| item.query == "sodium") {
            result.retain(|item| item.query != "sodium");
            push(&mut result, "Embeddium", "embeddium", "Forge-совместимый рендер вместо Sodium.");
        }
    }
    result
}


#[derive(Serialize, Deserialize, Clone)]
pub struct InstalledModRef {
    pub project_id: String,
    pub source: String,
    pub title: String,
    pub filename: String,
}

fn installed_refs_path(instance_id: &str) -> std::path::PathBuf {
    get_instances_dir().join(instance_id).join("installed_mods.json")
}

fn load_installed_refs(instance_id: &str) -> Vec<InstalledModRef> {
    fs::read_to_string(installed_refs_path(instance_id))
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn save_installed_refs(instance_id: &str, refs: &[InstalledModRef]) {
    let path = installed_refs_path(instance_id);
    if let Some(parent) = path.parent() { let _ = fs::create_dir_all(parent); }
    let _ = fs::write(path, serde_json::to_string_pretty(refs).unwrap_or_default());
}

#[command]
pub fn get_installed_mod_refs(instance_id: String) -> Vec<InstalledModRef> {
    load_installed_refs(&instance_id)
}

#[command]
pub fn register_installed_mod(instance_id: String, project_id: String, source: String, title: String, filename: String) {
    let mut refs = load_installed_refs(&instance_id);
    refs.retain(|item| item.filename != filename);
    refs.push(InstalledModRef { project_id, source, title, filename });
    save_installed_refs(&instance_id, &refs);
}

#[command]
pub fn remove_installed_mod_ref(instance_id: String, filename: String) {
    let mut refs = load_installed_refs(&instance_id);
    refs.retain(|item| item.filename != filename);
    save_installed_refs(&instance_id, &refs);
}

fn normalized_name(value: &str) -> String {
    value.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect()
}

fn dependency_already_installed(instance_id: &str, project_id: &str, project_slug: &str) -> bool {
    let refs = load_installed_refs(instance_id);
    if refs.iter().any(|item| item.project_id == project_id) {
        return true;
    }
    let slug = normalized_name(project_slug);
    if slug.is_empty() {
        return false;
    }
    let mods_dir = get_instances_dir().join(instance_id).join("mods");
    if let Ok(entries) = fs::read_dir(mods_dir) {
        for entry in entries.flatten() {
            let name = normalized_name(&entry.file_name().to_string_lossy());
            if name.contains(&slug) {
                return true;
            }
        }
    }
    false
}

async fn project_slug(client: &reqwest::Client, project_id: &str) -> String {
    let key = format!("modrinth_project_{:x}.json", md5::compute(project_id.as_bytes()));
    if let Some(value) = crate::cache::load_cached_data::<String>(&key, 86_400) {
        return value;
    }
    let mut slug = String::new();
    if let Ok(res) = client.get(format!("https://api.modrinth.com/v2/project/{}", project_id))
        .header("User-Agent", "OverlookLauncher/1.0")
        .send().await {
        if let Ok(json) = res.json::<serde_json::Value>().await {
            slug = json.get("slug").and_then(|v| v.as_str()).unwrap_or("").to_string();
        }
    }
    if !slug.is_empty() {
        crate::cache::save_cached_data(&key, slug.clone());
    }
    slug
}

async fn pick_modrinth_version(client: &reqwest::Client, project_id: &str, mc_version: &str, loader: &str) -> Result<serde_json::Value, String> {
    let cache_key = format!("mr_versions_{:x}_{}_{}_{}.json", md5::compute(project_id.as_bytes()), mc_version, loader.to_lowercase(), 0);
    let versions: Vec<serde_json::Value> = if let Some(cached) = crate::cache::load_cached_data::<Vec<serde_json::Value>>(&cache_key, 600) {
        cached
    } else {
        let res = client.get(format!("https://api.modrinth.com/v2/project/{}/version", project_id))
            .header("User-Agent", "OverlookLauncher/1.0")
            .send().await.map_err(|e| e.to_string())?;
        if !res.status().is_success() {
            return Err(format!("Modrinth: HTTP {}", res.status()));
        }
        let value = res.json::<Vec<serde_json::Value>>().await.map_err(|e| e.to_string())?;
        crate::cache::save_cached_data(&cache_key, value.clone());
        value
    };
    if versions.is_empty() {
        return Err("У мода нет опубликованных версий.".to_string());
    }
    let loader_lower = loader.to_lowercase();
    let matches_mc = |version: &serde_json::Value| version.get("game_versions").and_then(|v| v.as_array())
        .map(|list| list.iter().any(|item| item.as_str() == Some(mc_version))).unwrap_or(false);
    let matches_loader = |version: &serde_json::Value| {
        let list = version.get("loaders").and_then(|v| v.as_array());
        match list {
            Some(items) => items.iter().any(|item| item.as_str().map(|value| {
                let value = value.to_lowercase();
                value == loader_lower || (loader_lower == "quilt" && value == "fabric") || (loader_lower == "fabric" && value == "quilt")
            }).unwrap_or(false)),
            None => true,
        }
    };
    if let Some(found) = versions.iter().find(|v| matches_mc(v) && matches_loader(v)) {
        return Ok(found.clone());
    }
    if let Some(found) = versions.iter().find(|v| matches_mc(v)) {
        return Ok(found.clone());
    }
    if let Some(found) = versions.iter().find(|v| matches_loader(v)) {
        return Ok(found.clone());
    }
    versions.first().cloned().ok_or_else(|| "Нет подходящей версии мода.".to_string())
}

async fn download_modrinth_value(client: &reqwest::Client, mods_dir: &std::path::Path, version: &serde_json::Value, replace_filename: Option<&str>, disabled: bool) -> Result<String, String> {
    let files = version.get("files").and_then(|v| v.as_array()).ok_or_else(|| "У версии мода нет файлов".to_string())?;
    let file = files.iter().find(|f| f.get("primary").and_then(|v| v.as_bool()).unwrap_or(false))
        .or_else(|| files.first())
        .ok_or_else(|| "У версии мода нет файлов".to_string())?;
    let download_url = file.get("url").and_then(|v| v.as_str()).ok_or_else(|| "У файла мода нет ссылки".to_string())?;
    let filename = file.get("filename").and_then(|v| v.as_str()).ok_or_else(|| "У файла мода нет имени".to_string())?;
    let target_name = if disabled && !filename.ends_with(".disabled") { format!("{}.disabled", filename) } else { filename.to_string() };
    let bytes = client.get(download_url)
        .header("User-Agent", "OverlookLauncher/1.0")
        .send().await.map_err(|e| e.to_string())?
        .bytes().await.map_err(|e| e.to_string())?;
    fs::create_dir_all(mods_dir).map_err(|e| e.to_string())?;
    fs::write(mods_dir.join(&target_name), bytes).map_err(|e| e.to_string())?;
    if let Some(old_name) = replace_filename {
        if old_name != target_name {
            let old_path = mods_dir.join(old_name);
            if old_path.exists() { let _ = fs::remove_file(old_path); }
        }
    }
    Ok(target_name)
}
