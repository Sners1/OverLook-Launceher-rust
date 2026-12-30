use std::collections::HashMap;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use base64::Engine;
use sha2::{Digest, Sha256};
use tauri::command;

use crate::config::{get_instances_dir, get_launcher_dir, save_config, load_config};
use crate::models::Instance;

#[derive(Serialize)]
pub struct DedupReport {
    pub scanned: usize,
    pub unique: usize,
    pub linked: usize,
    pub skipped: usize,
    pub saved_bytes: u64,
    pub cache_dir: String,
}

fn collect_jars(dir: &Path, out: &mut Vec<PathBuf>) {
    if !dir.exists() { return; }
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                collect_jars(&path, out);
            } else if path.extension().map(|x| x.eq_ignore_ascii_case("jar")).unwrap_or(false) {
                out.push(path);
            }
        }
    }
}

fn sha256_file(path: &Path) -> Option<String> {
    let mut file = fs::File::open(path).ok()?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let read = file.read(&mut buf).ok()?;
        if read == 0 { break; }
        hasher.update(&buf[..read]);
    }
    Some(hex::encode(hasher.finalize()))
}

fn deduplicate_libraries_impl() -> Result<DedupReport, String> {
    let cache_dir = get_launcher_dir().join("library_cache");
    fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;

    let mut files: Vec<PathBuf> = Vec::new();
    if let Ok(appdata) = std::env::var("APPDATA") {
        let shared = PathBuf::from(appdata).join(".minecraft");
        collect_jars(&shared.join("libraries"), &mut files);
    }
    if let Ok(entries) = fs::read_dir(get_instances_dir()) {
        for entry in entries.flatten() {
            let inst = entry.path();
            if !inst.is_dir() { continue; }
            for folder in ["libraries", "mods", "versions"] {
                collect_jars(&inst.join(folder), &mut files);
            }
        }
    }

    let mut seen: HashMap<String, PathBuf> = HashMap::new();
    let mut report = DedupReport {
        scanned: 0,
        unique: 0,
        linked: 0,
        skipped: 0,
        saved_bytes: 0,
        cache_dir: cache_dir.to_string_lossy().to_string(),
    };

    for file in files {
        report.scanned += 1;
        let hash = match sha256_file(&file) {
            Some(value) => value,
            None => { report.skipped += 1; continue; }
        };
        let file_name = match file.file_name() {
            Some(value) => value.to_string_lossy().to_string(),
            None => { report.skipped += 1; continue; }
        };
        let was_duplicate = seen.contains_key(&hash);
        let dest = match seen.get(&hash) {
            Some(path) => path.clone(),
            None => {
                let path = cache_dir.join(&hash);
                if !path.exists() {
                    if fs::copy(&file, &path).is_err() {
                        report.skipped += 1;
                        continue;
                    }
                    report.unique += 1;
                }
                seen.insert(hash.clone(), path.clone());
                path
            }
        };
        let tmp = file.with_file_name(format!(".{}.overlook-link", file_name));
        let _ = fs::remove_file(&tmp);
        if fs::hard_link(&dest, &tmp).is_err() {
            report.skipped += 1;
            continue;
        }
        let size = fs::metadata(&file).map(|m| m.len()).unwrap_or(0);
        if fs::remove_file(&file).is_err() {
            let _ = fs::remove_file(&tmp);
            report.skipped += 1;
            continue;
        }
        if fs::rename(&tmp, &file).is_err() {
            let _ = fs::copy(&dest, &file);
            let _ = fs::remove_file(&tmp);
            report.skipped += 1;
            continue;
        }
        report.linked += 1;
        if was_duplicate { report.saved_bytes += size; }
    }

    Ok(report)
}

#[command]
pub async fn deduplicate_libraries() -> Result<DedupReport, String> {
    tauri::async_runtime::spawn_blocking(deduplicate_libraries_impl)
        .await
        .map_err(|e| e.to_string())?
}

#[derive(Serialize, Deserialize, Clone)]
struct IntegrityManifest {
    version: String,
    exe_sha256: String,
    sidecar_sha256: String,
    created_at: u64,
}

#[derive(Serialize)]
pub struct LauncherCheck {
    pub label: String,
    pub path: String,
    pub exists: bool,
    pub sha256: String,
    pub status: String,
    pub detail: String,
}

#[derive(Serialize)]
pub struct LauncherIntegrityReport {
    pub ok: bool,
    pub baseline_created: bool,
    pub checks: Vec<LauncherCheck>,
}

fn find_sidecar(exe_dir: &Path) -> Option<PathBuf> {
    let names = [
        "NewLauncher.exe",
        "NewLauncher-x86_64-pc-windows-msvc.exe",
        "NewLauncher",
    ];
    for name in names {
        let candidate = exe_dir.join(name);
        if candidate.exists() { return Some(candidate); }
    }
    let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("binaries").join("NewLauncher-x86_64-pc-windows-msvc.exe");
    if dev.exists() { return Some(dev); }
    None
}

#[command]
pub fn check_launcher_integrity() -> Result<LauncherIntegrityReport, String> {
    let exe_path = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_dir = exe_path.parent().map(Path::to_path_buf).unwrap_or_else(|| PathBuf::from("."));
    let sidecar_path = find_sidecar(&exe_dir);
    let exe_hash = sha256_file(&exe_path).unwrap_or_default();
    let sidecar_hash = sidecar_path.as_ref().and_then(|p| sha256_file(p)).unwrap_or_default();

    let manifest_path = get_launcher_dir().join("launcher_integrity.json");
    let version = env!("CARGO_PKG_VERSION").to_string();
    let mut baseline_created = false;
    let mut mismatch = false;

    let previous = fs::read_to_string(&manifest_path).ok()
        .and_then(|text| serde_json::from_str::<IntegrityManifest>(&text).ok());
    let needs_baseline = match &previous {
        Some(value) => value.version != version || value.exe_sha256.is_empty() || value.sidecar_sha256.is_empty(),
        None => true,
    };
    if needs_baseline {
        let manifest = IntegrityManifest {
            version,
            exe_sha256: exe_hash.clone(),
            sidecar_sha256: sidecar_hash.clone(),
            created_at: SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0),
        };
        if let Ok(text) = serde_json::to_string_pretty(&manifest) {
            fs::write(&manifest_path, text).map_err(|e| e.to_string())?;
        }
        baseline_created = true;
    } else if let Some(value) = &previous {
        if !exe_hash.is_empty() && value.exe_sha256 != exe_hash { mismatch = true; }
        if !sidecar_hash.is_empty() && value.sidecar_sha256 != sidecar_hash { mismatch = true; }
    }

    let mut checks = Vec::new();
    checks.push(LauncherCheck {
        label: "Исполняемый файл лаунчера".to_string(),
        path: exe_path.to_string_lossy().to_string(),
        exists: exe_path.exists(),
        sha256: exe_hash.clone(),
        status: if exe_path.exists() { "ok" } else { "error" }.to_string(),
        detail: if exe_path.exists() { format!("Размер: {} байт", fs::metadata(&exe_path).map(|m| m.len()).unwrap_or(0)) } else { "Файл не найден".to_string() },
    });

    match &sidecar_path {
        Some(path) => {
            let sidecar_status = if mismatch && previous.as_ref().map(|p| p.sidecar_sha256 != sidecar_hash).unwrap_or(false) { "error" } else { "ok" };
            checks.push(LauncherCheck {
                label: "Модуль запуска игры".to_string(),
                path: path.to_string_lossy().to_string(),
                exists: true,
                sha256: sidecar_hash.clone(),
                status: sidecar_status.to_string(),
                detail: if sidecar_status == "ok" { "Файл на месте, хеш совпадает с эталоном".to_string() } else { "Хеш отличается от эталона — файл мог быть изменён".to_string() },
            });
        }
        None => {
            mismatch = true;
            checks.push(LauncherCheck {
                label: "Модуль запуска игры".to_string(),
                path: "NewLauncher.exe".to_string(),
                exists: false,
                sha256: String::new(),
                status: "error".to_string(),
                detail: "Sidecar не найден рядом с лаунчером".to_string(),
            });
        }
    }

    let config_path = get_launcher_dir().join("config.json");
    let config_ok = if config_path.exists() {
        fs::read_to_string(&config_path).ok().and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok()).is_some()
    } else { true };
    if !config_ok { mismatch = true; }
    checks.push(LauncherCheck {
        label: "Конфигурация лаунчера".to_string(),
        path: config_path.to_string_lossy().to_string(),
        exists: config_path.exists(),
        sha256: String::new(),
        status: if config_ok { "ok" } else { "error" }.to_string(),
        detail: if config_ok { "JSON корректен".to_string() } else { "Файл конфигурации повреждён".to_string() },
    });

    let mut instances_bad = 0usize;
    let mut instances_total = 0usize;
    if let Ok(entries) = fs::read_dir(get_instances_dir()) {
        for entry in entries.flatten() {
            let json = entry.path().join("instance.json");
            if !json.exists() { continue; }
            instances_total += 1;
            let valid = fs::read_to_string(&json).ok().and_then(|t| serde_json::from_str::<Instance>(&t).ok()).is_some();
            if !valid { instances_bad += 1; }
        }
    }
    if instances_bad > 0 { mismatch = true; }
    checks.push(LauncherCheck {
        label: "Конфигурации сборок".to_string(),
        path: get_instances_dir().to_string_lossy().to_string(),
        exists: true,
        sha256: String::new(),
        status: if instances_bad == 0 { "ok" } else { "error" }.to_string(),
        detail: format!("Проверено: {}, повреждено: {}", instances_total, instances_bad),
    });

    if mismatch {
        checks.push(LauncherCheck {
            label: "Эталон целостности".to_string(),
            path: manifest_path.to_string_lossy().to_string(),
            exists: true,
            sha256: String::new(),
            status: "error".to_string(),
            detail: "Обнаружены изменения. Если лаунчер обновлялся вручную, пересоздайте эталон.".to_string(),
        });
    }

    Ok(LauncherIntegrityReport { ok: !mismatch, baseline_created, checks })
}

#[derive(Serialize, Deserialize)]
struct ProfilePayload {
    name: String,
    version: String,
    loader: String,
    loader_version: String,
    ram: u32,
    gc: String,
    jvm_args: String,
    mods: Vec<String>,
}

#[derive(Serialize)]
pub struct ProfileQr {
    pub payload: String,
    pub svg: String,
    pub mods_count: usize,
    pub truncated: bool,
}

#[command]
pub fn export_profile_qr(instance_id: String) -> Result<ProfileQr, String> {
    let dir = get_instances_dir().join(&instance_id);
    let config_path = dir.join("instance.json");
    let instance: Instance = serde_json::from_str(
        &fs::read_to_string(&config_path).map_err(|e| format!("Не удалось прочитать сборку: {}", e))?
    ).map_err(|e| format!("Повреждён instance.json: {}", e))?;

    let mut mods: Vec<String> = Vec::new();
    if let Ok(entries) = fs::read_dir(dir.join("mods")) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().map(|x| x.eq_ignore_ascii_case("jar")).unwrap_or(false) {
                if let Some(name) = path.file_name() {
                    mods.push(name.to_string_lossy().to_string());
                }
            }
        }
    }
    mods.sort();
    let mods_count = mods.len();
    let mut included = mods;
    let mut truncated = false;
    let (payload, svg) = loop {
        let data = ProfilePayload {
            name: instance.name.clone(),
            version: instance.version.clone(),
            loader: instance.loader.clone(),
            loader_version: instance.loader_version.clone(),
            ram: instance.ram,
            gc: instance.gc.clone(),
            jvm_args: instance.jvm_args.clone(),
            mods: included.clone(),
        };
        let payload = format!("OVERLOOK1:{}", serde_json::to_string(&data).map_err(|e| e.to_string())?);
        match qrcode::QrCode::with_error_correction_level(payload.as_bytes(), qrcode::EcLevel::L) {
            Ok(code) => {
                let svg = code.render::<qrcode::render::svg::Color>()
                    .min_dimensions(320, 320)
                    .quiet_zone(true)
                    .build();
                break (payload, svg);
            }
            Err(_) if !included.is_empty() => {
                included.pop();
                truncated = true;
            }
            Err(e) => return Err(format!("Не удалось создать QR-код: {}", e)),
        }
    };

    Ok(ProfileQr { payload, svg, mods_count, truncated })
}

#[derive(Serialize)]
pub struct ProfileImportResult {
    pub instance: Instance,
    pub mods: Vec<String>,
    pub warnings: Vec<String>,
}

#[command]
pub async fn import_profile(payload: String) -> Result<ProfileImportResult, String> {
    let text = payload.trim();
    let json = text.strip_prefix("OVERLOOK1:").unwrap_or(text);
    let data: ProfilePayload = serde_json::from_str(json).map_err(|e| format!("Некорректный код профиля: {}", e))?;
    let loader = match data.loader.to_lowercase().as_str() {
        "fabric" => "Fabric",
        "forge" => "Forge",
        "neoforge" => "NeoForge",
        _ => "Vanilla",
    };
    let name = if data.name.trim().is_empty() { "Импортированная сборка".to_string() } else { data.name.clone() };
    let instance = crate::instances::create_instance(name, data.version.clone(), loader.to_string()).await?;
    let _ = crate::instances::update_instance_config(
        instance.id.clone(),
        instance.name.clone(),
        data.ram,
        instance.java_path.clone(),
        instance.group.clone(),
        data.version.clone(),
        loader.to_string(),
        data.loader_version.clone(),
        data.gc.clone(),
        data.jvm_args.clone(),
        instance.notes.clone(),
    );
    let updated: Instance = fs::read_to_string(get_instances_dir().join(&instance.id).join("instance.json"))
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or(instance);
    let mut warnings = Vec::new();
    if !data.mods.is_empty() {
        warnings.push(format!("В профиле {} модов. Их нужно установить отдельно: {}", data.mods.len(), data.mods.join(", ")));
    }
    Ok(ProfileImportResult { instance: updated, mods: data.mods, warnings })
}


#[derive(Serialize)]
pub struct SkinInfo {
    pub path: String,
    pub width: u32,
    pub height: u32,
    pub data_url: String,
}

#[command]
pub fn validate_skin_file(source_path: String, kind: String) -> Result<SkinInfo, String> {
    let (width, height) = image::image_dimensions(&source_path).map_err(|e| format!("Не удалось прочитать PNG: {}", e))?;
    let expected = if kind == "cape" {
        width == 64 && height == 32
    } else {
        (width == 64 && height == 64) || (width == 64 && height == 32)
    };
    if !expected {
        return Err(format!("Нужен PNG 64x64 (скин) или 64x32 (плащ/тонкий скин). Получено {}x{}.", width, height));
    }
    let dir = get_launcher_dir().join("skins");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    let dest = dir.join(format!("{}_{}.png", kind, stamp));
    fs::copy(&source_path, &dest).map_err(|e| e.to_string())?;
    let bytes = fs::read(&dest).map_err(|e| e.to_string())?;
    let data_url = format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes));
    Ok(SkinInfo { path: dest.to_string_lossy().to_string(), width, height, data_url })
}

#[command]
pub fn set_skin_model(account_id: String, model: String) -> Result<(), String> {
    save_config(format!("skin_model_{}", account_id), model)
}

#[command]
pub fn get_skin_model(account_id: String) -> String {
    load_config(format!("skin_model_{}", account_id)).unwrap_or_else(|| "classic".to_string())
}

fn html_escape(value: &str) -> String {
    value.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

#[command]
pub async fn generate_diagnostics_report(version: String, loader: String, ram: u32, instance_id: Option<String>, java_path: Option<String>) -> Result<String, String> {
    let preflight = crate::game::preflight_check(version.clone(), loader.clone(), ram, instance_id.clone(), java_path.clone()).await?;
    let integrity = crate::game::check_integrity(version.clone(), loader.clone(), instance_id.clone()).await?;
    let launcher = check_launcher_integrity()?;
    let conflicts = match &instance_id {
        Some(id) => crate::mods::check_mod_conflicts(id.clone()),
        None => Vec::new(),
    };
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let mut rows = String::new();
    for check in &preflight.checks {
        rows.push_str(&format!(
            "<div class=\"row {}\"><div class=\"badge\">{}</div><div><b>{}</b><p>{}</p></div></div>",
            html_escape(&check.status), html_escape(&check.status.to_uppercase()), html_escape(&check.label), html_escape(&check.detail)
        ));
    }
    let mut conflict_rows = String::new();
    if conflicts.is_empty() {
        conflict_rows.push_str("<p class=\"muted\">Конфликтов модов не обнаружено.</p>");
    } else {
        for conflict in &conflicts {
            conflict_rows.push_str(&format!(
                "<div class=\"row error\"><div class=\"badge\">{}</div><div><b>{}</b><p>{}</p><p class=\"muted\">{}</p></div></div>",
                html_escape(&conflict.kind.to_uppercase()), html_escape(&conflict.mod_id), html_escape(&conflict.detail), html_escape(&conflict.files.join(", "))
            ));
        }
    }
    let integrity_text = if integrity.ok {
        format!("Целостность подтверждена. Проверено файлов: {}.", integrity.total_checked)
    } else {
        format!("Отсутствует: {}, повреждено: {} из {}.", integrity.missing_files.len(), integrity.corrupted_files.len(), integrity.total_checked)
    };
    let launcher_text = if launcher.ok { "Лаунчер и sidecar соответствуют эталону." } else { "Обнаружены изменения в файлах лаунчера." };
    let html = format!(r#"<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><title>OverLook Diagnostic Report</title>
<style>
body{{margin:0;background:#070d0a;color:#d8f3dc;font-family:'Segoe UI',sans-serif;padding:32px}}
.wrap{{max-width:980px;margin:0 auto}}
h1{{color:#7ee787;letter-spacing:1px;border-bottom:1px solid #214a34;padding-bottom:14px}}
h2{{color:#95d5b2;margin-top:30px}}
.meta{{color:#85a894;font-size:13px;margin-bottom:22px}}
.row{{display:flex;gap:14px;background:linear-gradient(145deg,#0c1a12,#08110c);border:1px solid #1f4a32;border-radius:12px;padding:12px 14px;margin:8px 0}}
.row.error{{border-color:#c0392b;background:#180d0c}}
.row.warn{{border-color:#b7791f}}
.badge{{min-width:72px;text-align:center;border-radius:8px;padding:5px 8px;font-size:11px;font-weight:700;background:#143b28;color:#7ee787;height:fit-content}}
.row.error .badge{{background:#4a1512;color:#ff8b82}}
.row.warn .badge{{background:#4a3612;color:#ffd166}}
p{{margin:4px 0;line-height:1.5}}
.muted{{color:#7c9a88;font-size:13px}}
pre{{white-space:pre-wrap;background:#050a07;border:1px solid #1f4a32;border-radius:10px;padding:14px;color:#b7e4c7}}
</style></head><body><div class="wrap">
<h1>OverLook Launcher — отчёт диагностики</h1>
<div class="meta">Сборка: {} • Загрузчик: {} • RAM: {} МБ • Java: {} • Сформировано: {}</div>
<h2>Pre-flight</h2>{}
<h2>Целостность игры</h2><p>{}</p>
<h2>Целостность лаунчера</h2><p>{}</p>
<h2>Конфликты модов</h2>{}
<h2>Рекомендации</h2><p>Красные индикаторы означают критическую проблему. Исправьте Java, освободите диск или удалите конфликтующий мод и повторите проверку.</p>
<p class="muted">Отчёт сформирован автоматически. Приложите HTML-файл в обращение в поддержку.</p>
</div></body></html>"#,
        html_escape(&version), html_escape(&loader), ram, html_escape(java_path.as_deref().unwrap_or("авто")), now,
        rows, html_escape(&integrity_text), html_escape(launcher_text), conflict_rows
    );
    let dir = get_launcher_dir().join("reports");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(format!("diagnostics_{}.html", now));
    fs::write(&path, html).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}


#[command]
pub async fn upload_ely_skin(account_id: String, path: String, model: String) -> Result<String, String> {
    let account = crate::accounts::get_overlook_accounts().into_iter().find(|a| a.id == account_id)
        .ok_or_else(|| "Аккаунт Ely.by не найден.".to_string())?;
    let token = account.access_token.ok_or_else(|| "Нет токена Ely.by — войдите заново.".to_string())?;
    let bytes = fs::read(&path).map_err(|e| e.to_string())?;
    let part = reqwest::multipart::Part::bytes(bytes)
        .file_name("skin.png")
        .mime_str("image/png").map_err(|e| e.to_string())?;
    let form = reqwest::multipart::Form::new()
        .part("skin", part)
        .text("model", if model == "slim" { "slim".to_string() } else { "classic".to_string() });
    let client = reqwest::Client::new();
    let res = client.post("https://skinsystem.ely.by/api/skins")
        .header("Authorization", format!("Bearer {}", token))
        .header("User-Agent", "OverlookLauncher/1.0")
        .multipart(form)
        .send().await.map_err(|e| format!("Сеть Ely.by: {}", e))?;
    if !res.status().is_success() {
        return Err(format!("Ely.by отклонил скин: HTTP {}", res.status()));
    }
    Ok(res.text().await.unwrap_or_default())
}

#[command]
pub async fn upload_ely_cape(account_id: String, path: String) -> Result<String, String> {
    let account = crate::accounts::get_overlook_accounts().into_iter().find(|a| a.id == account_id)
        .ok_or_else(|| "Аккаунт Ely.by не найден.".to_string())?;
    let token = account.access_token.ok_or_else(|| "Нет токена Ely.by — войдите заново.".to_string())?;
    let bytes = fs::read(&path).map_err(|e| e.to_string())?;
    let part = reqwest::multipart::Part::bytes(bytes)
        .file_name("cloak.png")
        .mime_str("image/png").map_err(|e| e.to_string())?;
    let form = reqwest::multipart::Form::new().part("cloak", part);
    let client = reqwest::Client::new();
    let res = client.post("https://skinsystem.ely.by/api/cloaks")
        .header("Authorization", format!("Bearer {}", token))
        .header("User-Agent", "OverlookLauncher/1.0")
        .multipart(form)
        .send().await.map_err(|e| format!("Сеть Ely.by: {}", e))?;
    if !res.status().is_success() {
        return Err(format!("Ely.by отклонил плащ: HTTP {}", res.status()));
    }
    Ok(res.text().await.unwrap_or_default())
}

#[command]
pub fn open_help_site() -> Result<(), String> {
    let dir = get_launcher_dir().join("help");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    fs::write(dir.join("index.html"), include_str!("../../src/public/help/index.html")).map_err(|e| e.to_string())?;
    fs::write(dir.join("modrinth.png"), include_bytes!("../../assets/branding/modrinth.png")).map_err(|e| e.to_string())?;
    fs::write(dir.join("curseforge.png"), include_bytes!("../../assets/branding/curseforge.png")).map_err(|e| e.to_string())?;
    fs::write(dir.join("github.png"), include_bytes!("../../assets/branding/github.png")).map_err(|e| e.to_string())?;
    fs::write(dir.join("zapret.png"), include_bytes!("../../assets/branding/zapret.png")).map_err(|e| e.to_string())?;
    fs::write(dir.join("crash.png"), include_bytes!("../../assets/branding/crash.png")).map_err(|e| e.to_string())?;
    fs::write(dir.join("logs.png"), include_bytes!("../../assets/branding/logs.png")).map_err(|e| e.to_string())?;
    tauri_plugin_opener::open_path(dir.join("index.html"), None::<&str>).map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(serde::Serialize)]
pub struct ProcessMemory {
    pub pid: u32,
    pub name: String,
    pub memory_mb: f64,
    pub cpu: f32,
}

#[derive(serde::Serialize)]
pub struct MemoryReport {
    pub processes: Vec<ProcessMemory>,
    pub total_mb: f64,
    pub own_mb: f64,
    pub process_count: usize,
}

#[tauri::command]
pub fn get_launcher_memory() -> MemoryReport {
    use sysinfo::{Pid, ProcessesToUpdate, System};

    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All);

    let own = std::process::id();

    let mut children: std::collections::HashMap<Pid, Vec<Pid>> = std::collections::HashMap::new();
    for (pid, process) in sys.processes() {
        if let Some(parent) = process.parent() {
            children.entry(parent).or_default().push(*pid);
        }
    }

    let mut tree: Vec<Pid> = vec![Pid::from_u32(own)];
    let mut index = 0;
    while index < tree.len() {
        let current = tree[index];
        if let Some(kids) = children.get(&current) {
            for kid in kids {
                if !tree.contains(kid) {
                    tree.push(*kid);
                }
            }
        }
        index += 1;
    }

    let mut processes = Vec::new();
    let mut total_bytes: u64 = 0;
    let mut own_bytes: u64 = 0;

    for pid in &tree {
        let Some(process) = sys.process(*pid) else { continue };
        let memory = process.memory();
        total_bytes += memory;
        if pid.as_u32() == own {
            own_bytes = memory;
        }
        processes.push(ProcessMemory {
            pid: pid.as_u32(),
            name: process.name().to_string_lossy().to_string(),
            memory_mb: (memory as f64) / 1024.0 / 1024.0,
            cpu: process.cpu_usage(),
        });
    }

    processes.sort_by(|a, b| b.memory_mb.partial_cmp(&a.memory_mb).unwrap_or(std::cmp::Ordering::Equal));

    MemoryReport {
        process_count: processes.len(),
        total_mb: (total_bytes as f64) / 1024.0 / 1024.0,
        own_mb: (own_bytes as f64) / 1024.0 / 1024.0,
        processes,
    }
}

#[tauri::command]
pub fn clear_launcher_caches() -> Result<String, String> {
    let mut removed = 0usize;
    let mut freed: u64 = 0;

    let logs = crate::config::get_logs_dir();
    if let Ok(entries) = std::fs::read_dir(&logs) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) == Some("log") {
                if let Ok(meta) = entry.metadata() {
                    freed += meta.len();
                }
                if std::fs::remove_file(&path).is_ok() {
                    removed += 1;
                }
            }
        }
    }

    let cache = crate::config::get_launcher_dir().join("cache");
    if cache.exists() {
        if let Ok(entries) = std::fs::read_dir(&cache) {
            for entry in entries.flatten() {
                if let Ok(meta) = entry.metadata() {
                    freed += meta.len();
                }
                if std::fs::remove_file(entry.path()).is_ok() {
                    removed += 1;
                }
            }
        }
    }

    crate::logs::launcher_log(&format!("[CACHE] cleared {} files, freed {} bytes", removed, freed));
    Ok(format!("Удалено {} файлов, освобождено {} МБ", removed, (freed as f64) / 1024.0 / 1024.0))
}
