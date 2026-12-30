use futures::stream::{self, StreamExt};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::Arc;
use tauri::command;
use tauri::{AppHandle, Emitter};

const OBJECT_HOST: &str = "https://resources.download.minecraft.net";

pub fn appdata_dir() -> PathBuf {
    if let Ok(value) = std::env::var("APPDATA") {
        if !value.trim().is_empty() {
            return PathBuf::from(value);
        }
    }
    if let Ok(profile) = std::env::var("USERPROFILE") {
        if !profile.trim().is_empty() {
            return PathBuf::from(profile).join("AppData").join("Roaming");
        }
    }
    if let (Ok(drive), Ok(path)) = (std::env::var("HOMEDRIVE"), std::env::var("HOMEPATH")) {
        if !drive.trim().is_empty() && !path.trim().is_empty() {
            return PathBuf::from(format!("{}{}", drive, path)).join("AppData").join("Roaming");
        }
    }
    PathBuf::from(".")
}

pub fn shared_root() -> PathBuf {
    appdata_dir().join(".minecraft")
}

fn index_paths_from_game_log(game_dir: &std::path::Path, index_id: &str) -> Vec<PathBuf> {
    let mut found: Vec<PathBuf> = Vec::new();
    let log = game_dir.join("logs").join("latest.log");
    let Ok(bytes) = std::fs::read(&log) else { return found };
    let content = String::from_utf8_lossy(&bytes);

    let marker = "Can't find the resource index file:";
    let suffix = format!("{}.json", index_id);

    for line in content.lines() {
        let Some(position) = line.find(marker) else { continue };
        let rest = line[position + marker.len()..].trim().trim_matches('"');
        if rest.ends_with(&suffix) && rest.len() > 3 {
            let path = PathBuf::from(rest);
            if !found.contains(&path) {
                found.push(path);
            }
        }
    }

    found
}

fn write_index_everywhere(game_dir: &std::path::Path, index_id: &str, text: &str, primary: &std::path::Path) -> Vec<String> {
    let mut written: Vec<String> = Vec::new();

    if let Some(parent) = primary.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if std::fs::write(primary, text).is_ok() {
        written.push(primary.to_string_lossy().to_string());
    }

    for path in index_paths_from_game_log(game_dir, index_id) {
        if path == primary { continue; }
        if let Some(parent) = path.parent() {
            if std::fs::create_dir_all(parent).is_err() { continue; }
        }
        if std::fs::write(&path, text).is_ok() {
            crate::logs::launcher_log(&format!("[ASSETS] index also written to game path {}", path.to_string_lossy()));
            written.push(path.to_string_lossy().to_string());
        }
    }

    written
}

pub fn game_dir_for(instance_id: Option<&str>) -> PathBuf {
    match instance_id {
        Some(id) => crate::config::get_instances_dir().join(id),
        None => shared_root(),
    }
}

pub fn assets_dir() -> PathBuf {
    shared_root().join("assets")
}

fn find_version_json(instance_id: Option<&str>, version: &str) -> Option<PathBuf> {
    let name = format!("{}.json", version);
    let candidates = [
        shared_root().join("versions").join(version).join(&name),
        game_dir_for(instance_id).join("versions").join(version).join(&name),
    ];
    candidates.into_iter().find(|path| path.exists())
}

async fn ensure_version_json(instance_id: Option<&str>, version: &str) -> Result<PathBuf, String> {
    if let Some(path) = find_version_json(instance_id, version) {
        return Ok(path);
    }

    let client = crate::utils::http_client();
    let manifest: serde_json::Value = client
        .get("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
        .send().await.map_err(|e| e.to_string())?
        .json().await.map_err(|e| e.to_string())?;

    let url = manifest.get("versions").and_then(|v| v.as_array())
        .and_then(|list| list.iter().find(|item| item.get("id").and_then(|id| id.as_str()) == Some(version)))
        .and_then(|item| item.get("url"))
        .and_then(|url| url.as_str())
        .ok_or_else(|| format!("Версия {} не найдена в манифесте Mojang", version))?
        .to_string();

    let text = client.get(&url).send().await.map_err(|e| e.to_string())?
        .text().await.map_err(|e| e.to_string())?;

    let target = shared_root().join("versions").join(version).join(format!("{}.json", version));
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&target, &text).map_err(|e| e.to_string())?;
    crate::logs::launcher_log(&format!("[ASSETS] downloaded version json {}", target.to_string_lossy()));

    Ok(target)
}

#[derive(Serialize)]
pub struct AssetStatus {
    pub version: String,
    pub index_id: String,
    pub index_present: bool,
    pub expected: usize,
    pub present: usize,
    pub missing: usize,
    pub assets_dir: String,
    pub version_json: String,
}

#[derive(Serialize)]
pub struct AssetRepairReport {
    pub index_id: String,
    pub total: usize,
    pub downloaded: usize,
    pub skipped: usize,
    pub failed: usize,
    pub bytes: u64,
    pub assets_dir: String,
}

fn load_index(instance_id: Option<&str>, version: &str) -> Result<(String, String, serde_json::Value), String> {
    let mut current = version.to_string();
    let mut depth = 0;

    loop {
        let path = find_version_json(instance_id, &current)
            .ok_or_else(|| format!("Не найден JSON версии {}", current))?;
        let raw = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
        let json: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;

        if let Some(index) = json.get("assetIndex") {
            let id = index.get("id").and_then(|v| v.as_str()).unwrap_or("legacy").to_string();
            let url = index.get("url").and_then(|v| v.as_str()).unwrap_or("").to_string();
            return Ok((id, url, json));
        }

        depth += 1;
        if depth > 5 {
            return Err("Не удалось найти assetIndex в цепочке inheritsFrom".to_string());
        }

        match json.get("inheritsFrom").and_then(|v| v.as_str()) {
            Some(parent) => current = parent.to_string(),
            None => return Err(format!("В JSON версии {} нет assetIndex", version)),
        }
    }
}

#[command]
pub async fn verify_minecraft_assets(version: String, instance_id: Option<String>) -> Result<AssetStatus, String> {
    let version_json = find_version_json(instance_id.as_deref(), &version)
        .unwrap_or_else(|| shared_root().join("versions").join(&version).join(format!("{}.json", version)));
    let (index_id, _url) = resolve_index_info(instance_id.as_deref(), &version).await?;

    let dir = assets_dir();
    let index_path = dir.join("indexes").join(format!("{}.json", index_id));
    let index_present = index_path.exists();

    let mut expected = 0usize;
    let mut present = 0usize;

    if index_present {
        if let Ok(text) = std::fs::read_to_string(&index_path) {
            if let Ok(index) = serde_json::from_str::<serde_json::Value>(&text) {
                if let Some(objects) = index.get("objects").and_then(|v| v.as_object()) {
                    for entry in objects.values() {
                        if let Some(hash) = entry.get("hash").and_then(|v| v.as_str()) {
                            expected += 1;
                            if hash.len() >= 2 {
                                let target = dir.join("objects").join(&hash[0..2]).join(hash);
                                if target.exists() { present += 1; }
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(AssetStatus {
        version,
        index_id,
        index_present,
        expected,
        present,
        missing: expected.saturating_sub(present),
        assets_dir: dir.to_string_lossy().to_string(),
        version_json: version_json.to_string_lossy().to_string(),
    })
}

#[command]
pub async fn repair_minecraft_assets(app: AppHandle, version: String, instance_id: Option<String>) -> Result<AssetRepairReport, String> {
    let (index_id, index_url) = resolve_index_info(instance_id.as_deref(), &version).await?;

    let dir = assets_dir();
    let indexes_dir = dir.join("indexes");
    let objects_dir = dir.join("objects");
    std::fs::create_dir_all(&indexes_dir).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&objects_dir).map_err(|e| e.to_string())?;

    let client = crate::utils::http_client();
    let index_path = indexes_dir.join(format!("{}.json", index_id));

    let index_text = if index_path.exists() {
        std::fs::read_to_string(&index_path).unwrap_or_default()
    } else {
        String::new()
    };

    let index_text = if index_text.trim().is_empty() {
        if index_url.is_empty() {
            return Err("В JSON версии нет ссылки на индекс ассетов".to_string());
        }
        let response = client.get(&index_url).send().await.map_err(|e| e.to_string())?;
        if !response.status().is_success() {
            return Err(format!("Не удалось скачать индекс ассетов: HTTP {}", response.status()));
        }
        let text = response.text().await.map_err(|e| e.to_string())?;
        std::fs::write(&index_path, &text).map_err(|e| e.to_string())?;
        text
    } else {
        index_text
    };

    let index: serde_json::Value = serde_json::from_str(&index_text).map_err(|e| e.to_string())?;
    let objects = index.get("objects").and_then(|v| v.as_object())
        .ok_or_else(|| "В индексе ассетов нет objects".to_string())?;

    let mut tasks: Vec<(String, u64)> = Vec::new();
    for entry in objects.values() {
        if let (Some(hash), Some(size)) = (
            entry.get("hash").and_then(|v| v.as_str()),
            entry.get("size").and_then(|v| v.as_u64())
        ) {
            if hash.len() >= 2 {
                tasks.push((hash.to_string(), size));
            }
        }
    }

    let total = tasks.len();
    if total == 0 {
        return Err("Индекс ассетов пуст".to_string());
    }

    let downloaded = Arc::new(AtomicUsize::new(0));
    let skipped = Arc::new(AtomicUsize::new(0));
    let failed = Arc::new(AtomicUsize::new(0));
    let bytes = Arc::new(AtomicU64::new(0));
    let done = Arc::new(AtomicUsize::new(0));

    let report_every = (total / 40).max(25);
    let version_label = version.clone();

    let results: Vec<()> = stream::iter(tasks.into_iter())
        .map(|(hash, size)| {
            let client = client.clone();
            let objects_dir = objects_dir.clone();
            let app = app.clone();
            let downloaded = downloaded.clone();
            let skipped = skipped.clone();
            let failed = failed.clone();
            let bytes = bytes.clone();
            let done = done.clone();
            let label = version_label.clone();

            async move {
                let prefix = hash[0..2].to_string();
                let target = objects_dir.join(&prefix).join(&hash);

                if let Ok(meta) = std::fs::metadata(&target) {
                    if meta.len() == size {
                        skipped.fetch_add(1, Ordering::Relaxed);
                        let count = done.fetch_add(1, Ordering::Relaxed) + 1;
                        if count % report_every == 0 {
                            let _ = app.emit("asset-repair-progress", serde_json::json!({
                                "version": label,
                                "percent": (count as f64 / total as f64) * 100.0,
                                "done": count,
                                "total": total
                            }));
                        }
                        return;
                    }
                }

                let _ = std::fs::create_dir_all(objects_dir.join(&prefix));
                let url = format!("{}/{}/{}", OBJECT_HOST, prefix, hash);

                match client.get(&url).send().await {
                    Ok(response) if response.status().is_success() => {
                        match response.bytes().await {
                            Ok(data) => {
                                if std::fs::write(&target, &data).is_ok() {
                                    downloaded.fetch_add(1, Ordering::Relaxed);
                                    bytes.fetch_add(data.len() as u64, Ordering::Relaxed);
                                } else {
                                    failed.fetch_add(1, Ordering::Relaxed);
                                }
                            }
                            Err(_) => { failed.fetch_add(1, Ordering::Relaxed); }
                        }
                    }
                    _ => { failed.fetch_add(1, Ordering::Relaxed); }
                }

                let count = done.fetch_add(1, Ordering::Relaxed) + 1;
                if count % report_every == 0 {
                    let _ = app.emit("asset-repair-progress", serde_json::json!({
                        "version": label,
                        "percent": (count as f64 / total as f64) * 100.0,
                        "done": count,
                        "total": total
                    }));
                }
            }
        })
        .buffer_unordered(12)
        .collect()
        .await;

    let _ = results;

    let report = AssetRepairReport {
        index_id,
        total,
        downloaded: downloaded.load(Ordering::Relaxed),
        skipped: skipped.load(Ordering::Relaxed),
        failed: failed.load(Ordering::Relaxed),
        bytes: bytes.load(Ordering::Relaxed),
        assets_dir: dir.to_string_lossy().to_string(),
    };

    crate::logs::launcher_log(&format!(
        "[ASSETS] repair {} total={} downloaded={} skipped={} failed={}",
        report.index_id, report.total, report.downloaded, report.skipped, report.failed
    ));

    let _ = app.emit("asset-repair-progress", serde_json::json!({
        "version": version,
        "percent": 100.0,
        "done": total,
        "total": total
    }));

    Ok(report)
}

#[derive(Serialize)]
pub struct SoundLogReport {
    pub log_path: String,
    pub log_found: bool,
    pub openal_ok: bool,
    pub findings: Vec<String>,
    pub verdict: String,
}

fn newest_log(game_dir: &std::path::Path) -> Option<PathBuf> {
    let logs = game_dir.join("logs");
    let latest = logs.join("latest.log");
    if latest.exists() {
        return Some(latest);
    }
    let mut candidates: Vec<(std::time::SystemTime, PathBuf)> = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&logs) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) == Some("log") {
                if let Ok(meta) = entry.metadata() {
                    if let Ok(modified) = meta.modified() {
                        candidates.push((modified, path));
                    }
                }
            }
        }
    }
    candidates.sort_by(|a, b| b.0.cmp(&a.0));
    candidates.into_iter().next().map(|(_, path)| path)
}

#[command]
pub fn diagnose_minecraft_sound(instance_id: Option<String>, version: Option<String>) -> SoundLogReport {
    let game_dir = game_dir_for(instance_id.as_deref());
    let Some(log_path) = newest_log(&game_dir) else {
        return SoundLogReport {
            log_path: game_dir.join("logs").to_string_lossy().to_string(),
            log_found: false,
            openal_ok: false,
            findings: vec!["Лог игры не найден — запустите игру хотя бы раз.".to_string()],
            verdict: "Неизвестно".to_string(),
        };
    };

    let content = std::fs::read_to_string(&log_path).unwrap_or_default();
    let lower = content.to_lowercase();

    let mut findings: Vec<String> = Vec::new();
    let mut openal_ok = false;

    for line in content.lines() {
        let l = line.to_lowercase();
        if l.contains("openal initialized") || l.contains("sound engine started") {
            openal_ok = true;
            findings.push(format!("OK: {}", line.trim()));
        }
    }

    let error_markers = [
        "failed to load openal",
        "error in class 'sourcelwjgl openal'",
        "openal soft",
        "could not open device",
        "no sound device",
        "alc_make_context_current",
        "unable to initialize sound",
        "sounddevice",
        "audio device",
    ];

    for line in content.lines() {
        let l = line.to_lowercase();
        if error_markers.iter().any(|marker| l.contains(marker)) && !l.contains("openal initialized") {
            if !findings.iter().any(|f| f == line.trim()) {
                findings.push(format!("Ошибка: {}", line.trim()));
            }
        }
    }

    if findings.len() > 12 {
        findings.truncate(12);
    }

    if let Some(ver) = version.as_deref().filter(|v| !v.is_empty()) {
        if let Ok((index_id, _url, _json)) = load_index(instance_id.as_deref(), ver) {
            let index_path = assets_dir().join("indexes").join(format!("{}.json", index_id));
            if index_path.exists() {
                findings.push(format!("OK: индекс ассетов {} на месте", index_id));
            } else {
                findings.push(format!("НЕТ индекса ассетов: {}", index_path.to_string_lossy()));
            }
        }
    }

    let mut natives_info: Vec<String> = Vec::new();
    let mut openal_dll = false;

    let mut native_dirs: Vec<PathBuf> = Vec::new();
    native_dirs.push(game_dir.join("natives"));
    native_dirs.push(game_dir.join("bin"));
    if let Ok(entries) = std::fs::read_dir(game_dir.join("versions")) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                native_dirs.push(path.join("natives"));
                native_dirs.push(path.join("natives-windows"));
            }
        }
    }
    if let Ok(tmp) = std::env::var("TEMP") {
        if let Ok(entries) = std::fs::read_dir(&tmp) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_lowercase();
                if name.contains("native") || name.contains("minecraft") || name.contains("cml") {
                    native_dirs.push(entry.path());
                }
            }
        }
    }

    for dir in &native_dirs {
        if !dir.is_dir() { continue; }
        let mut dlls: Vec<String> = Vec::new();
        if let Ok(entries) = std::fs::read_dir(dir) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                let lower = name.to_lowercase();
                if lower.ends_with(".dll") || lower.ends_with(".so") || lower.ends_with(".dylib") {
                    if lower.contains("openal") || lower.contains("oal") {
                        openal_dll = true;
                    }
                    dlls.push(name);
                }
            }
        }
        if !dlls.is_empty() {
            natives_info.push(format!("{}: {}", dir.to_string_lossy(), dlls.join(", ")));
        }
    }

    if natives_info.is_empty() {
        findings.push("Папки с natives не найдены — игра ещё не распаковывала библиотеки.".to_string());
    } else if !openal_dll {
        findings.push("В natives НЕТ библиотеки OpenAL — звуковой движок не может запуститься.".to_string());
    } else {
        findings.push(format!("OpenAL найден в natives ({} шт. папок)", natives_info.len()));
    }

    if findings.len() > 16 {
        findings.truncate(16);
    }

    let verdict = if !openal_dll && !natives_info.is_empty() {
        "В папке natives нет OpenAL — игра не может загрузить звук. Нажмите «Перекачать звуки», затем запустите игру заново.".to_string()
    } else if openal_ok {
        "OpenAL запустился, звуковой движок работает. Проверьте устройство вывода в Windows.".to_string()
    } else if findings.iter().any(|f| f.starts_with("Ошибка")) {
        "OpenAL не смог инициализироваться — звуковая система игры не запустилась.".to_string()
    } else {
        "В логе нет строк про OpenAL. Возможно, лог старый или игра не доходила до звука.".to_string()
    };

    let _ = lower;

    SoundLogReport {
        log_path: log_path.to_string_lossy().to_string(),
        log_found: true,
        openal_ok,
        findings,
        verdict,
    }
}

#[command]
pub fn reset_minecraft_natives(instance_id: Option<String>, version: String) -> Result<String, String> {
    let game_dir = game_dir_for(instance_id.as_deref());
    let mut removed = 0usize;

    let mut targets: Vec<PathBuf> = vec![
        game_dir.join("versions").join(&version).join("natives"),
        game_dir.join("versions").join(&version).join("natives-windows"),
        game_dir.join("natives"),
    ];

    if let Ok(tmp) = std::env::var("TEMP") {
        if let Ok(entries) = std::fs::read_dir(&tmp) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_lowercase();
                if name.contains("native") || name.contains("cml") {
                    targets.push(entry.path());
                }
            }
        }
    }

    for target in targets {
        if target.is_dir() {
            if std::fs::remove_dir_all(&target).is_ok() {
                removed += 1;
            }
        }
    }

    let libraries = shared_root().join("libraries").join("org").join("lwjgl");
    let mut jars = 0usize;
    if libraries.is_dir() {
        for entry in std::fs::read_dir(&libraries).into_iter().flatten().flatten() {
            let path = entry.path();
            if path.is_dir() {
                if let Ok(files) = std::fs::read_dir(&path) {
                    for file in files.flatten() {
                        let file_path = file.path();
                        if file_path.extension().and_then(|e| e.to_str()) == Some("jar") {
                            if std::fs::remove_file(&file_path).is_ok() {
                                jars += 1;
                            }
                        }
                    }
                }
            }
        }
    }

    crate::logs::launcher_log(&format!("[NATIVES] reset {} folders, {} jars for {}", removed, jars, version));
    Ok(format!(
        "Удалено {} папок natives и {} jar-файлов LWJGL. Запустите игру — библиотеки скачаются и распакуются заново.",
        removed, jars
    ))
}

#[derive(Serialize)]
pub struct DebugInfo {
    pub appdata: String,
    pub minecraft_dir: String,
    pub assets_dir: String,
    pub versions: Vec<VersionDebug>,
}

#[derive(Serialize)]
pub struct VersionDebug {
    pub version: String,
    pub json_path: String,
    pub index_id: String,
    pub index_url: String,
    pub index_present: bool,
}

#[command]
pub fn debug_asset_paths() -> DebugInfo {
    let root = shared_root();
    let dir = assets_dir();
    let mut versions = Vec::new();

    if let Ok(entries) = std::fs::read_dir(root.join("versions")) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() { continue; }
            let name = entry.file_name().to_string_lossy().to_string();
            let json = path.join(format!("{}.json", name));
            if !json.exists() { continue; }

            let (index_id, index_url) = match std::fs::read_to_string(&json) {
                Ok(raw) => match serde_json::from_str::<serde_json::Value>(&raw) {
                    Ok(value) => {
                        let mut current = value;
                        let mut depth = 0;
                        loop {
                            if let Some(index) = current.get("assetIndex") {
                                break (
                                    index.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                                    index.get("url").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                                );
                            }
                            depth += 1;
                            if depth > 5 { break (String::new(), String::new()); }
                            match current.get("inheritsFrom").and_then(|v| v.as_str()) {
                                Some(parent) => {
                                    let parent_json = root.join("versions").join(parent).join(format!("{}.json", parent));
                                    match std::fs::read_to_string(&parent_json).ok().and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok()) {
                                        Some(next) => current = next,
                                        None => break (String::new(), String::new()),
                                    }
                                }
                                None => break (String::new(), String::new()),
                            }
                        }
                    }
                    Err(_) => (String::new(), String::new()),
                },
                Err(_) => (String::new(), String::new()),
            };

            let index_present = !index_id.is_empty() && dir.join("indexes").join(format!("{}.json", index_id)).exists();

            versions.push(VersionDebug {
                version: name,
                json_path: json.to_string_lossy().to_string(),
                index_id,
                index_url,
                index_present,
            });
        }
    }

    versions.sort_by(|a, b| a.version.cmp(&b.version));

    DebugInfo {
        appdata: std::env::var("APPDATA").unwrap_or_default(),
        minecraft_dir: root.to_string_lossy().to_string(),
        assets_dir: dir.to_string_lossy().to_string(),
        versions,
    }
}

#[derive(Serialize)]
pub struct IndexRepairReport {
    pub checked: usize,
    pub downloaded: Vec<String>,
    pub failed: Vec<String>,
    pub already: usize,
}

#[command]
pub async fn repair_all_asset_indexes() -> Result<IndexRepairReport, String> {
    let root = shared_root();
    let dir = assets_dir();
    let indexes_dir = dir.join("indexes");
    std::fs::create_dir_all(&indexes_dir).map_err(|e| e.to_string())?;

    let client = crate::utils::http_client();
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut downloaded = Vec::new();
    let mut failed = Vec::new();
    let mut already = 0usize;
    let mut checked = 0usize;

    let mut candidates: Vec<(String, String)> = Vec::new();

    if let Ok(entries) = std::fs::read_dir(root.join("versions")) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() { continue; }
            let name = entry.file_name().to_string_lossy().to_string();
            let json = path.join(format!("{}.json", name));
            if !json.exists() { continue; }
            checked += 1;

            let Ok(raw) = std::fs::read_to_string(&json) else { continue };
            let Ok(mut current) = serde_json::from_str::<serde_json::Value>(&raw) else { continue };

            let mut depth = 0;
            loop {
                if let Some(index) = current.get("assetIndex") {
                    let id = index.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    let url = index.get("url").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    if !id.is_empty() && !url.is_empty() && seen.insert(id.clone()) {
                        candidates.push((id, url));
                    }
                    break;
                }
                depth += 1;
                if depth > 5 { break; }
                let Some(parent) = current.get("inheritsFrom").and_then(|v| v.as_str()).map(|s| s.to_string()) else { break };
                let parent_json = root.join("versions").join(&parent).join(format!("{}.json", parent));
                match std::fs::read_to_string(&parent_json).ok().and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok()) {
                    Some(next) => current = next,
                    None => break,
                }
            }
        }
    }

    for (id, url) in candidates {
        let target = indexes_dir.join(format!("{}.json", id));
        if target.exists() {
            already += 1;
            continue;
        }
        match client.get(&url).send().await {
            Ok(response) if response.status().is_success() => {
                match response.text().await {
                    Ok(text) => {
                        if std::fs::write(&target, &text).is_ok() {
                            downloaded.push(id);
                        } else {
                            failed.push(id);
                        }
                    }
                    Err(_) => failed.push(id),
                }
            }
            Ok(response) => failed.push(format!("{} (HTTP {})", id, response.status())),
            Err(_) => failed.push(id),
        }
    }

    crate::logs::launcher_log(&format!(
        "[INDEXES] checked={} downloaded={} already={} failed={}",
        checked, downloaded.len(), already, failed.len()
    ));

    Ok(IndexRepairReport { checked, downloaded, failed, already })
}

async fn index_info_from_manifest(version: &str) -> Result<(String, String), String> {
    let client = crate::utils::http_client();
    let manifest: serde_json::Value = client
        .get("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
        .send().await.map_err(|e| e.to_string())?
        .json().await.map_err(|e| e.to_string())?;

    let base = version.split('-').next().unwrap_or(version);

    let url = manifest.get("versions").and_then(|v| v.as_array())
        .and_then(|list| list.iter().find(|item| item.get("id").and_then(|id| id.as_str()) == Some(base)))
        .and_then(|item| item.get("url"))
        .and_then(|u| u.as_str())
        .ok_or_else(|| format!("Версия {} не найдена в манифесте Mojang", base))?
        .to_string();

    let json: serde_json::Value = client.get(&url).send().await.map_err(|e| e.to_string())?
        .json().await.map_err(|e| e.to_string())?;

    let index = json.get("assetIndex").ok_or_else(|| format!("В JSON версии {} нет assetIndex", base))?;
    let id = index.get("id").and_then(|v| v.as_str()).unwrap_or("legacy").to_string();
    let index_url = index.get("url").and_then(|v| v.as_str()).unwrap_or("").to_string();

    if index_url.is_empty() {
        return Err(format!("В манифесте нет ссылки на индекс для {}", base));
    }

    crate::logs::launcher_log(&format!("[ASSETS] manifest fallback for {} -> index {}", version, id));
    Ok((id, index_url))
}

pub async fn resolve_index_info(instance_id: Option<&str>, version: &str) -> Result<(String, String), String> {
    let local = {
        let _ = ensure_version_json(instance_id, version).await;
        load_index(instance_id, version).ok().map(|(id, url, _)| (id, url))
    };

    match local {
        Some(pair) if !pair.1.is_empty() => Ok(pair),
        _ => index_info_from_manifest(version).await,
    }
}

pub async fn ensure_asset_index(instance_id: Option<&str>, version: &str) -> Result<String, String> {
    let (index_id, index_url) = resolve_index_info(instance_id, version).await?;

    let dir = assets_dir().join("indexes");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let target = dir.join(format!("{}.json", index_id));

    if target.exists() {
        if let Ok(text) = std::fs::read_to_string(&target) {
            let game_dir = game_dir_for(instance_id);
            let extra = write_index_everywhere(&game_dir, &index_id, &text, &target);
            if extra.len() > 1 {
                crate::logs::launcher_log(&format!("[ASSETS] index {} mirrored to {} locations", index_id, extra.len()));
            }
        }
        return Ok(index_id);
    }

    if index_url.is_empty() {
        return Err(format!("В JSON версии {} нет ссылки на индекс ассетов", version));
    }

    let client = crate::utils::http_client();
    let response = client.get(&index_url).send().await.map_err(|e| e.to_string())?;
    if !response.status().is_success() {
        return Err(format!("HTTP {} при скачивании индекса {}", response.status(), index_id));
    }
    let text = response.text().await.map_err(|e| e.to_string())?;

    let game_dir = game_dir_for(instance_id);
    let written = write_index_everywhere(&game_dir, &index_id, &text, &target);
    if written.is_empty() {
        return Err(format!("Не удалось записать индекс {} в {}", index_id, target.to_string_lossy()));
    }

    crate::logs::launcher_log(&format!(
        "[ASSETS] index {} written to {} location(s): {}",
        index_id, written.len(), written.join(" | ")
    ));
    Ok(index_id)
}

fn maven_jar_path(root: &std::path::Path, name: &str, classifier: Option<&str>) -> Option<PathBuf> {
    let parts: Vec<&str> = name.split(':').collect();
    if parts.len() < 3 { return None; }
    let group = parts[0].replace('.', "/");
    let artifact = parts[1];
    let version = parts[2];
    let file = match classifier {
        Some(c) => format!("{}-{}-{}.jar", artifact, version, c),
        None => format!("{}-{}.jar", artifact, version),
    };
    Some(root.join("libraries").join(group).join(artifact).join(version).join(file))
}

pub fn natives_dir_for(version: &str) -> PathBuf {
    let base = std::env::var("ProgramData")
        .ok()
        .filter(|v| v.is_ascii())
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("C:\\ProgramData"));
    base.join("OverlookLauncher").join("natives").join(version)
}

fn collect_library_chain(instance_id: Option<&str>, version: &str) -> Vec<serde_json::Value> {
    let mut result: Vec<serde_json::Value> = Vec::new();
    let mut current = version.to_string();
    let mut depth = 0;

    loop {
        let Some(path) = find_version_json(instance_id, &current) else { break };
        let Ok(raw) = std::fs::read_to_string(&path) else { break };
        let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) else { break };

        if let Some(libs) = json.get("libraries").and_then(|v| v.as_array()) {
            for lib in libs {
                result.push(lib.clone());
            }
        }

        depth += 1;
        if depth > 5 { break; }
        match json.get("inheritsFrom").and_then(|v| v.as_str()) {
            Some(parent) => current = parent.to_string(),
            None => break,
        }
    }

    result
}

pub fn extract_natives(instance_id: Option<&str>, version: &str) -> Result<(PathBuf, usize), String> {
    let root = shared_root();
    let target = natives_dir_for(version);
    std::fs::create_dir_all(&target).map_err(|e| e.to_string())?;

    let libraries = collect_library_chain(instance_id, version);
    let mut extracted = 0usize;

    for lib in libraries {
        let Some(name) = lib.get("name").and_then(|v| v.as_str()) else { continue };

        let classifier = lib.get("natives")
            .and_then(|n| n.get("windows"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .or_else(|| {
                let lower = name.to_lowercase();
                if lower.contains("natives-windows") { Some("natives-windows".to_string()) } else { None }
            });

        let Some(classifier) = classifier else { continue };
        let classifier = classifier.replace("${arch}", "64");

        let Some(jar) = maven_jar_path(&root, name, Some(&classifier)) else { continue };
        if !jar.exists() { continue; }

        let Ok(file) = std::fs::File::open(&jar) else { continue };
        let Ok(mut archive) = zip::ZipArchive::new(file) else { continue };

        for index in 0..archive.len() {
            let Ok(mut entry) = archive.by_index(index) else { continue };
            let entry_name = entry.name().to_string();
            let lower = entry_name.to_lowercase();

            if !lower.ends_with(".dll") && !lower.ends_with(".so") && !lower.ends_with(".dylib") {
                continue;
            }
            if lower.starts_with("meta-inf/") { continue; }

            let file_name = std::path::Path::new(&entry_name)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| entry_name.clone());

            let destination = target.join(&file_name);
            let Ok(mut out) = std::fs::File::create(&destination) else { continue };
            if std::io::copy(&mut entry, &mut out).is_ok() {
                extracted += 1;
            }
        }
    }

    crate::logs::launcher_log(&format!(
        "[NATIVES] extracted {} files for {} into {}",
        extracted, version, target.to_string_lossy()
    ));

    if extracted == 0 {
        return Err(format!("Не удалось распаковать natives для {}", version));
    }

    Ok((target, extracted))
}

#[command]
pub fn repair_natives(instance_id: Option<String>, version: String) -> Result<String, String> {
    let (dir, count) = extract_natives(instance_id.as_deref(), &version)?;
    Ok(format!("Распаковано {} библиотек в {}", count, dir.to_string_lossy()))
}

fn looks_mangled(name: &str) -> bool {
    name.contains('\u{FFFD}') || name.contains("Рђ") || name.contains("Рµ") || name.contains("СЃ")
}

fn copy_tree_missing(source: &std::path::Path, target: &std::path::Path, copied: &mut usize) {
    let Ok(entries) = std::fs::read_dir(source) else { return };
    for entry in entries.flatten() {
        let path = entry.path();
        let destination = target.join(entry.file_name());
        if path.is_dir() {
            if std::fs::create_dir_all(&destination).is_ok() {
                copy_tree_missing(&path, &destination, copied);
            }
        } else if !destination.exists() {
            if std::fs::copy(&path, &destination).is_ok() {
                *copied += 1;
            }
        }
    }
}

#[derive(Serialize)]
pub struct MigrationReport {
    pub folders_scanned: usize,
    pub files_copied: usize,
    pub details: Vec<String>,
}

#[command]
pub fn migrate_mangled_data() -> MigrationReport {
    let mut folders_scanned = 0usize;
    let mut files_copied = 0usize;
    let mut details: Vec<String> = Vec::new();

    let users = PathBuf::from(std::env::var("SystemDrive").unwrap_or_else(|_| "C:".to_string())).join("Users");
    let current_user = std::env::var("USERNAME").unwrap_or_default();

    let Ok(entries) = std::fs::read_dir(&users) else {
        return MigrationReport { folders_scanned, files_copied, details };
    };

    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !looks_mangled(&name) { continue; }
        if name == current_user { continue; }
        folders_scanned += 1;

        let roaming = entry.path().join("AppData").join("Roaming");

        let launcher_src = roaming.join("OverlookLauncher");
        if launcher_src.is_dir() {
            let launcher_dst = appdata_dir().join("OverlookLauncher");
            let instances_src = launcher_src.join("instances");
            if instances_src.is_dir() {
                let instances_dst = launcher_dst.join("instances");
                let _ = std::fs::create_dir_all(&instances_dst);
                let before = files_copied;
                copy_tree_missing(&instances_src, &instances_dst, &mut files_copied);
                if files_copied > before {
                    details.push(format!("{}: перенесено {} файлов сборок", name, files_copied - before));
                }
            }
        }

        let mc_src = roaming.join(".minecraft");
        if mc_src.is_dir() {
            let mc_dst = shared_root();
            let saves_src = mc_src.join("saves");
            if saves_src.is_dir() {
                let saves_dst = mc_dst.join("saves");
                let _ = std::fs::create_dir_all(&saves_dst);
                let before = files_copied;
                copy_tree_missing(&saves_src, &saves_dst, &mut files_copied);
                if files_copied > before {
                    details.push(format!("{}: перенесено {} файлов миров", name, files_copied - before));
                }
            }
        }
    }

    if files_copied > 0 {
        crate::logs::launcher_log(&format!(
            "[MIGRATE] scanned={} copied={} details={:?}",
            folders_scanned, files_copied, details
        ));
    }

    MigrationReport { folders_scanned, files_copied, details }
}
