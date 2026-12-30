use std::path::PathBuf;
use std::fs;
use std::io::Read;
use tauri::{command, Emitter, Manager};
use tauri_plugin_shell::ShellExt;
use tauri_plugin_shell::process::CommandEvent;
use sha1::Sha1;
use sha2::Digest;

use crate::config::get_instances_dir;
use crate::state::{LaunchState, LaunchSession};
use crate::logs::{launcher_log, clear_logs};
use crate::utils::is_pid_alive;
use crate::models::{MissingGameFile, IntegrityReport, IntegrityFileIssue, PreflightCheck, PreflightReport, JvmArgIssue, ActiveLaunch};
use crate::config::get_launcher_dir;

#[command]
pub async fn ensure_authlib_injector() -> Result<String, String> {
    let dir = get_launcher_dir();
    let target_version = "1.2.8";
    let target_name = format!("authlib-injector-{}.jar", target_version);
    let path = dir.join(&target_name);

    let mut needs_download = true;
    if path.exists() {
        if let Ok(meta) = fs::metadata(&path) {
            if meta.len() > 100_000 {
                needs_download = false;
            }
        }
    }

    if needs_download {
        let url = format!("https://github.com/yushijinhun/authlib-injector/releases/download/v{}/authlib-injector-{}.jar", target_version, target_version);
        let resp = reqwest::get(&url).await.map_err(|e| format!("Не удалось скачать authlib-injector: {}", e))?;
        if !resp.status().is_success() {
            return Err(format!("Сервер вернул ошибку: {}", resp.status()));
        }
        let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
        fs::write(&path, bytes).map_err(|e| e.to_string())?;
    }

    Ok(path.to_string_lossy().to_string())
}

fn ascii_temp_dir() -> Option<std::path::PathBuf> {
    let base = std::env::var("ProgramData")
        .ok()
        .filter(|value| value.is_ascii())
        .map(std::path::PathBuf::from)
        .or_else(|| {
            let system_drive = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".to_string());
            Some(std::path::PathBuf::from(system_drive).join("OverlookLauncherTemp"))
        })?;

    let dir = base.join("OverlookLauncher").join("tmp");
    if std::fs::create_dir_all(&dir).is_err() {
        return None;
    }
    if !dir.to_string_lossy().is_ascii() {
        return None;
    }
    Some(dir)
}

fn generate_smart_jvm_args(loader: &str, mod_count: usize, gc: &str, user_args: &str) -> String {
    let mut args = Vec::new();
    let gc_lower = gc.to_lowercase();
    let user_lower = user_args.to_lowercase();

    let user_has_gc = user_lower.contains("useg1gc")
        || user_lower.contains("usezgc")
        || user_lower.contains("useparallelgc")
        || user_lower.contains("useserialgc")
        || user_lower.contains("useshenandoahgc")
        || user_lower.contains("useconcmarksweepgc");

    let g1_allowed = (gc_lower.is_empty() || gc_lower == "g1gc") && !user_has_gc;

    if g1_allowed {
        args.push("-XX:+UseG1GC".to_string());
        args.push("-XX:+ParallelRefProcEnabled".to_string());
        args.push("-XX:MaxGCPauseMillis=200".to_string());
        args.push("-XX:+UnlockExperimentalVMOptions".to_string());
        args.push("-XX:+DisableExplicitGC".to_string());
        args.push("-XX:+AlwaysPreTouch".to_string());
        args.push("-XX:G1NewSizePercent=30".to_string());
        args.push("-XX:G1MaxNewSizePercent=40".to_string());
        args.push("-XX:G1HeapRegionSize=8M".to_string());
        args.push("-XX:G1ReservePercent=20".to_string());
        args.push("-XX:G1HeapWastePercent=5".to_string());
        args.push("-XX:G1MixedGCCountTarget=4".to_string());
        args.push("-XX:InitiatingHeapOccupancyPercent=15".to_string());
        args.push("-XX:G1MixedGCLiveThresholdPercent=90".to_string());
        args.push("-XX:G1RSetUpdatingPauseTimePercent=5".to_string());
        args.push("-XX:SurvivorRatio=32".to_string());
        args.push("-XX:+PerfDisableSharedMem".to_string());
        args.push("-XX:MaxTenuringThreshold=1".to_string());
    }

    let loader_lower = loader.to_lowercase();
    if (loader_lower == "forge" || loader_lower == "neoforge") && mod_count > 50 {
        args.push("-Xss4M".to_string());
    } else if loader_lower == "fabric" && mod_count > 80 {
        args.push("-Xss4M".to_string());
    }

    args.join(" ")
}

fn split_jvm_args(input: &str) -> Result<Vec<String>, String> {
    let mut tokens = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;
    let mut escaped = false;
    for ch in input.chars() {
        if escaped {
            current.push(ch);
            escaped = false;
            continue;
        }
        if ch == '\\' {
            escaped = true;
            continue;
        }
        if ch == '"' {
            in_quotes = !in_quotes;
            continue;
        }
        if ch.is_whitespace() && !in_quotes {
            if !current.is_empty() {
                tokens.push(current.clone());
                current.clear();
            }
            continue;
        }
        current.push(ch);
    }
    if in_quotes {
        return Err("Незакрытая кавычка в JVM-аргументах.".to_string());
    }
    if !current.is_empty() {
        tokens.push(current);
    }
    Ok(tokens)
}

fn parse_memory_mb(value: &str) -> Option<u64> {
    let text = value.trim().to_lowercase();
    if text.is_empty() {
        return None;
    }
    let (number, multiplier) = if let Some(v) = text.strip_suffix('k') {
        (v, 1024u64)
    } else if let Some(v) = text.strip_suffix('m') {
        (v, 1024u64 * 1024)
    } else if let Some(v) = text.strip_suffix('g') {
        (v, 1024u64 * 1024 * 1024)
    } else if let Some(v) = text.strip_suffix('t') {
        (v, 1024u64 * 1024 * 1024 * 1024)
    } else {
        (text.as_str(), 1u64)
    };
    let parsed = number.parse::<f64>().ok()?;
    if !parsed.is_finite() || parsed <= 0.0 {
        return None;
    }
    Some((parsed * multiplier as f64 / (1024.0 * 1024.0)).round() as u64)
}

fn java_major_for_version(version: &str) -> u32 {
    let base = version.split('-').next().unwrap_or(version);
    if base.starts_with("26.") {
        return 25;
    }
    if !base.starts_with("1.") {
        if let Some(first) = base.get(0..2).and_then(|v| v.parse::<u32>().ok()) {
            if first >= 26 { return 25; }
            if first < 21 { return 8; }
            if first == 21 { return 16; }
            if first <= 23 { return 17; }
            return 21;
        }
        return 21;
    }
    let parts: Vec<&str> = base.split('.').collect();
    let minor = parts.get(1).and_then(|p| p.parse::<u32>().ok()).unwrap_or(0);
    let patch = parts.get(2).and_then(|p| p.split('-').next()).and_then(|p| p.parse::<u32>().ok()).unwrap_or(0);
    if minor <= 16 { 8 }
    else if minor <= 19 { 17 }
    else if minor == 20 { if patch >= 5 { 21 } else { 17 } }
    else { 21 }
}

fn validate_jvm_args_impl(input: &str, java_major: u32) -> Vec<JvmArgIssue> {
    let mut issues = Vec::new();
    if input.trim().is_empty() {
        return issues;
    }
    let tokens = match split_jvm_args(input) {
        Ok(value) => value,
        Err(message) => {
            issues.push(JvmArgIssue { arg: input.to_string(), message, severity: "error".to_string() });
            return issues;
        }
    };
    let mut gc_flags: Vec<String> = Vec::new();
    let mut xmx: Option<u64> = None;
    let mut xms: Option<u64> = None;
    for token in tokens {
        if !token.starts_with('-') {
            issues.push(JvmArgIssue { arg: token.clone(), message: "Аргумент должен начинаться с '-'. Скорее всего потеряны кавычки.".to_string(), severity: "error".to_string() });
            continue;
        }
        if token == "-cp" || token == "-classpath" || token == "-jar" || token.starts_with("-Xbootclasspath") {
            issues.push(JvmArgIssue { arg: token.clone(), message: "Этот флаг перехватывает запуск игры и запрещён.".to_string(), severity: "error".to_string() });
            continue;
        }
        if token.starts_with("-Xmx") {
            match parse_memory_mb(&token[4..]) {
                Some(value) => xmx = Some(value),
                None => issues.push(JvmArgIssue { arg: token.clone(), message: "Неверный размер памяти. Пример: -Xmx4G.".to_string(), severity: "error".to_string() }),
            }
            continue;
        }
        if token.starts_with("-Xms") {
            match parse_memory_mb(&token[4..]) {
                Some(value) => xms = Some(value),
                None => issues.push(JvmArgIssue { arg: token.clone(), message: "Неверный размер памяти. Пример: -Xms2G.".to_string(), severity: "error".to_string() }),
            }
            continue;
        }
        if token.starts_with("-Xss") || token.starts_with("-Xmn") || token.starts_with("-Xmx") || token.starts_with("-Xms") {
            issues.push(JvmArgIssue { arg: token.clone(), message: "Неверное значение размера памяти.".to_string(), severity: "error".to_string() });
            continue;
        }
        if token.starts_with("-XX:") {
            let body = &token[4..];
            if body.is_empty() || body == "+" || body == "-" || (!body.starts_with('+') && !body.starts_with('-') && !body.contains('=')) {
                issues.push(JvmArgIssue { arg: token.clone(), message: "Некорректный формат -XX флага. Нужно -XX:+Flag или -XX:Name=value.".to_string(), severity: "error".to_string() });
            }
            let lower = token.to_lowercase();
            if lower.contains("usezgc") {
                gc_flags.push(token.clone());
                if java_major < 15 {
                    issues.push(JvmArgIssue { arg: token.clone(), message: format!("ZGC требует Java 15+, выбрана Java {}.", java_major), severity: "error".to_string() });
                }
            } else if lower.contains("useshenandoahgc") {
                gc_flags.push(token.clone());
                if java_major < 12 {
                    issues.push(JvmArgIssue { arg: token.clone(), message: format!("Shenandoah требует Java 12+, выбрана Java {}.", java_major), severity: "error".to_string() });
                }
            } else if lower.contains("useg1gc") || lower.contains("useparallelgc") || lower.contains("useserialgc") || lower.contains("useconcmarksweepgc") {
                gc_flags.push(token.clone());
            }
            continue;
        }
        if token.starts_with("-D") {
            if token.len() < 4 || !token[2..].contains('=') {
                issues.push(JvmArgIssue { arg: token.clone(), message: "Системное свойство должно иметь вид -Dkey=value.".to_string(), severity: "error".to_string() });
            }
            continue;
        }
        if token.starts_with("-javaagent:") || token.starts_with("-agentlib:") || token.starts_with("-agentpath:") {
            if token.split(':').nth(1).unwrap_or("").is_empty() {
                issues.push(JvmArgIssue { arg: token.clone(), message: "После ':' должен быть указан путь или имя агента.".to_string(), severity: "error".to_string() });
            }
            continue;
        }
        if token.starts_with("--add-opens") || token.starts_with("--add-exports") || token.starts_with("--add-modules") || token.starts_with("--module-path") || token.starts_with("--enable-native-access") || token == "--enable-preview" {
            if java_major < 9 {
                issues.push(JvmArgIssue { arg: token.clone(), message: format!("Этот флаг требует Java 9+, выбрана Java {}.", java_major), severity: "error".to_string() });
            } else if token == "--enable-preview" && java_major < 12 {
                issues.push(JvmArgIssue { arg: token.clone(), message: format!("--enable-preview требует Java 12+, выбрана Java {}.", java_major), severity: "error".to_string() });
            }
            continue;
        }
        if token.starts_with("-X") || token.starts_with("-verbose") || token.starts_with("-ea") || token.starts_with("-da") || token.starts_with("-server") || token.starts_with("-client") || token.starts_with("-showversion") || token.starts_with("-version") {
            continue;
        }
        issues.push(JvmArgIssue { arg: token.clone(), message: "Неизвестный JVM-флаг. JVM может завершиться с ошибкой.".to_string(), severity: "error".to_string() });
    }
    if gc_flags.len() > 1 {
        issues.push(JvmArgIssue { arg: gc_flags.join(" "), message: "Выбрано несколько разных сборщиков мусора одновременно.".to_string(), severity: "error".to_string() });
    }
    if let (Some(min), Some(max)) = (xms, xmx) {
        if min > max {
            issues.push(JvmArgIssue { arg: format!("-Xms{} -Xmx{}", min, max), message: "Начальный размер heap больше максимального.".to_string(), severity: "error".to_string() });
        }
    }
    issues
}

#[command]
pub async fn validate_jvm_args(args: String, version: String, java_path: Option<String>) -> Vec<JvmArgIssue> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = java_path.unwrap_or_default();
        let major = if path.trim().is_empty() {
            java_major_for_version(&version)
        } else {
            resolve_java_exe(&path).and_then(|exe| detect_java_major(&exe)).unwrap_or_else(|| java_major_for_version(&version))
        };
        validate_jvm_args_impl(&args, major)
    }).await.unwrap_or_default()
}

#[command]
pub async fn start_game(
    app: tauri::AppHandle,
    state: tauri::State<'_, LaunchState>,
    version: String,
    loader: String,
    loader_version: String,
    username: String,
    ram: f64,
    instance_id: Option<String>,
    gc: String,
    jvm_args: String,
    java_path: Option<String>,
    access_token: Option<String>, uuid: String,
    launch_id: Option<String>,
) -> Result<String, String> {
    launcher_log(&format!(
        "[LAUNCH] version={}, loader={}, loader_ver={}, username={}, ram={}, instance={:?}",
        version, loader, loader_version, username, ram, instance_id
    ));

    let active_sessions = state.all();
    if !active_sessions.is_empty() {
        let alive = tauri::async_runtime::spawn_blocking(move || {
            active_sessions.into_iter().find(|session| {
                if let Some(pid) = session.pid {
                    is_pid_alive(pid)
                } else {
                    session.sidecar_running
                }
            })
        }).await.unwrap_or(None);
        if let Some(session) = alive {
            launcher_log("[LAUNCH] Отклонено: игра уже запущена");
            return Err(format!("GAME_ALREADY_RUNNING:{}", session.instance_id.unwrap_or_default()));
        }
    }

    let java_major = match &java_path {
        Some(path) if !path.trim().is_empty() => resolve_java_exe(path)
            .and_then(|exe| detect_java_major(&exe))
            .unwrap_or_else(|| java_major_for_version(&version)),
        _ => java_major_for_version(&version),
    };
    let issues = validate_jvm_args_impl(&jvm_args, java_major);
    let errors: Vec<String> = issues.iter().filter(|i| i.severity == "error")
        .map(|i| format!("{}: {}", i.arg, i.message)).collect();
    if !errors.is_empty() {
        return Err(format!("Ошибки JVM-аргументов: {}", errors.join("; ")));
    }

    if let Some(id) = &instance_id {
        let _ = clear_logs(id.clone());
    }

    let game_dir = match &instance_id {
        Some(id) => get_instances_dir().join(id).to_string_lossy().to_string(),
        None => {
            let appdata = std::env::var("APPDATA").unwrap_or_default();
            PathBuf::from(appdata).join(".minecraft").to_string_lossy().to_string()
        }
    };

    let patched_version = match crate::replace::apply_replacements(&version, &game_dir) {
        Ok(v) => v,
        Err(e) => {
            launcher_log(&format!("[REPLACE] Ошибка: {}", e));
            version.clone()
        }
    };

    let launch_id = launch_id.unwrap_or_else(|| {
        format!("launch_{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis())
    });
    state.insert(LaunchSession {
        launch_id: launch_id.clone(),
        instance_id: instance_id.clone(),
        pid: None,
        sidecar_pid: None,
        version: None,
        sidecar_running: true,
        exit_code: None,
    });

    let ram_u32 = ram as u32;
    let ram_str = ram_u32.to_string();
    let java_path_str = java_path.unwrap_or_default();

    let mods_dir = PathBuf::from(&game_dir).join("mods");
    let mut mod_count = 0;
    if mods_dir.exists() {
        if let Ok(entries) = fs::read_dir(mods_dir) {
            mod_count = entries.flatten().filter(|e| {
                e.path().extension().map(|x| x.eq_ignore_ascii_case("jar")).unwrap_or(false)
            }).count();
        }
    }

    match crate::assets::ensure_asset_index(instance_id.as_deref(), &version).await {
        Ok(id) => {
            launcher_log(&format!("[LAUNCH] asset index ready: {}", id));
            match crate::assets::verify_minecraft_assets(version.clone(), instance_id.clone()).await {
                Ok(status) if status.missing > 0 => {
                    launcher_log(&format!(
                        "[LAUNCH] assets missing {} of {}, repairing before start",
                        status.missing, status.expected
                    ));
                    let _ = app.emit("backend-log", serde_json::json!({
                        "launchId": launch_id,
                        "message": format!("Докачиваю звуки Minecraft: не хватает {} файлов...", status.missing)
                    }).to_string());
                    match crate::assets::repair_minecraft_assets(app.clone(), version.clone(), instance_id.clone()).await {
                        Ok(report) => launcher_log(&format!(
                            "[LAUNCH] assets repaired: downloaded={} skipped={} failed={}",
                            report.downloaded, report.skipped, report.failed
                        )),
                        Err(e) => launcher_log(&format!("[LAUNCH] asset repair failed: {}", e)),
                    }
                }
                Ok(status) => {
                    launcher_log(&format!(
                        "[LAUNCH] assets ok: {} of {} present",
                        status.present, status.expected
                    ));
                    let _ = app.emit("backend-log", serde_json::json!({
                        "launchId": launch_id,
                        "message": format!("Звуки: индекс готов, файлов {} из {}", status.present, status.expected)
                    }).to_string());
                }
                Err(e) => launcher_log(&format!("[LAUNCH] asset verify error: {}", e)),
            }
        }
        Err(e) => {
            launcher_log(&format!("[LAUNCH] asset index error: {}", e));
            let _ = app.emit("backend-log", serde_json::json!({
                "launchId": launch_id,
                "message": format!("Звуки: не удалось подготовить индекс ассетов — {}", e)
            }).to_string());
        }
    }

    let smart_args = generate_smart_jvm_args(&loader, mod_count, &gc, &jvm_args);
    let mut final_jvm_args = if smart_args.is_empty() {
        jvm_args.clone()
    } else if jvm_args.is_empty() {
        smart_args
    } else {
        format!("{} {}", jvm_args, smart_args)
    };

    match crate::assets::extract_natives(instance_id.as_deref(), &version) {
        Ok((dir, count)) => {
            launcher_log(&format!("[LAUNCH] natives ready: {} files in {}", count, dir.to_string_lossy()));
            if !final_jvm_args.contains("java.library.path") {
                final_jvm_args = format!("{} -Djava.library.path=\"{}\"", final_jvm_args, dir.to_string_lossy());
            }
        }
        Err(e) => launcher_log(&format!("[LAUNCH] natives extraction failed: {}", e)),
    }

    if let Some(tmp) = ascii_temp_dir() {
        if !final_jvm_args.contains("java.io.tmpdir") {
            final_jvm_args = format!("{} -Djava.io.tmpdir=\"{}\"", final_jvm_args, tmp.to_string_lossy());
            launcher_log(&format!("[LAUNCH] ascii tmpdir: {}", tmp.to_string_lossy()));
        }
    }

    launcher_log(&format!("[LAUNCH] smart_jvm mods={} args={}", mod_count, final_jvm_args));

    let sidecar_args = vec![
        "--launch".to_string(), patched_version,
        "--loader".to_string(), loader,
        "--loader-version".to_string(), loader_version,
        "--username".to_string(), username,
        "--ram".to_string(), ram_str,
        "--game-dir".to_string(), game_dir,
        "--gc".to_string(), gc,
        "--jvm-args".to_string(), final_jvm_args,
        "--java-path".to_string(), java_path_str,
        "--access-token".to_string(), access_token.unwrap_or_default(),
        "--uuid".to_string(), uuid,
    ];

    let app_handle = app.clone();
    let session_id = launch_id.clone();
    tauri::async_runtime::spawn(async move {
        let mut attempt = 0;
        loop {
            let sidecar_command = match app_handle.shell().sidecar("NewLauncher") {
                Ok(command) => command,
                Err(err) => {
                    launcher_log(&format!("[SIDECAR-SPAWN-ERROR] {}", err));
                    break;
                }
            };
            let (mut rx, child) = match sidecar_command.args(sidecar_args.clone()).spawn() {
                Ok(value) => value,
                Err(err) => {
                    launcher_log(&format!("[SIDECAR-SPAWN-ERROR] {}", err));
                    break;
                }
            };
            {
                let s: tauri::State<LaunchState> = app_handle.state();
                s.update_sidecar_pid(&session_id, child.pid());
            }
            let mut retry = false;
            while let Some(event) = rx.recv().await {
                match event {
                    CommandEvent::Stdout(line) => {
                        let text = String::from_utf8_lossy(&line).to_string();
                        if let Ok(mut data) = serde_json::from_str::<serde_json::Value>(&text) {
                            if let Some(pid) = data.get("pid").and_then(|v| v.as_u64()) {
                                let s: tauri::State<LaunchState> = app_handle.state();
                                s.update_pid(&session_id, pid as u32);
                            }
                            if let Some(v) = data.get("version").and_then(|v| v.as_str()) {
                                if !v.is_empty() {
                                    let s: tauri::State<LaunchState> = app_handle.state();
                                    s.update_version(&session_id, v.to_string());
                                }
                            }
                            if let Some(obj) = data.as_object_mut() {
                                obj.insert("launchId".to_string(), serde_json::Value::String(session_id.clone()));
                            }
                            let _ = app_handle.emit("backend-log", data.to_string());
                        } else {
                            let _ = app_handle.emit("backend-log", serde_json::json!({
                                "launchId": session_id,
                                "message": text
                            }).to_string());
                        }
                    }
                    CommandEvent::Stderr(line) => {
                        let text = String::from_utf8_lossy(&line).to_string();
                        eprintln!("[Sidecar stderr] {}", text);
                        launcher_log(&format!("[SIDECAR-ERR] {}", text));
                    }
                    CommandEvent::Error(err) => {
                        eprintln!("[Sidecar error] {}", err);
                        launcher_log(&format!("[SIDECAR-ERROR] {}", err));
                        let s: tauri::State<LaunchState> = app_handle.state();
                        s.set_sidecar_running(&session_id, false);
                    }
                    CommandEvent::Terminated(payload) => {
                        eprintln!("[Sidecar terminated] code={:?}", payload.code);
                        launcher_log(&format!("[SIDECAR-TERMINATED] code={:?}", payload.code));
                        let s: tauri::State<LaunchState> = app_handle.state();
                        s.set_sidecar_running(&session_id, false);
                        s.set_exit_code(&session_id, payload.code);
                        let has_pid = s.get(&session_id).and_then(|v| v.pid).is_some();
                        if !has_pid && payload.code != Some(0) {
                            let message = if payload.code == Some(3) {
                                "Не удалось скачать или установить версию. Проверьте интернет и попробуйте снова."
                            } else {
                                "Игра не запустилась. Проверьте лог и настройки Java."
                            };
                            let _ = app_handle.emit("launch-error", serde_json::json!({
                                "launchId": session_id,
                                "code": payload.code,
                                "message": message
                            }));
                        }
                        if payload.code == Some(3) && attempt == 0 {
                            retry = true;
                        }
                    }
                    _ => {}
                }
            }
            if retry {
                attempt += 1;
                launcher_log("[SIDECAR-RETRY] Повторная попытка установки/запуска");
                let s: tauri::State<LaunchState> = app_handle.state();
                s.set_sidecar_running(&session_id, true);
                s.set_exit_code(&session_id, None);
                let retry_message = serde_json::json!({
                    "launchId": session_id,
                    "progress": 2,
                    "message": "Повторная попытка загрузки версии..."
                }).to_string();
                let _ = app_handle.emit("backend-log", retry_message);
                continue;
            }
            break;
        }
        let s: tauri::State<LaunchState> = app_handle.state();
        s.set_sidecar_running(&session_id, false);
    });
    Ok(launch_id)
}

#[command]
pub async fn is_game_running(app: tauri::AppHandle, launch_id: Option<String>) -> bool {
    let sessions = {
        let state: tauri::State<LaunchState> = app.state();
        match launch_id {
            Some(id) => state.get(&id).into_iter().collect::<Vec<_>>(),
            None => state.all(),
        }
    };
    tauri::async_runtime::spawn_blocking(move || {
        sessions.iter().any(|session| {
            if let Some(pid) = session.pid {
                is_pid_alive(pid)
            } else {
                session.sidecar_running
            }
        })
    }).await.unwrap_or(false)
}

#[derive(serde::Serialize)]
pub struct SoundCheck {
    pub assets_dir: String,
    pub asset_indexes: usize,
    pub asset_objects: usize,
    pub options_path: String,
    pub master_volume: Option<String>,
    pub issues: Vec<String>,
    pub ok: bool,
}

fn count_files(dir: &std::path::Path) -> usize {
    std::fs::read_dir(dir).map(|entries| entries.flatten().count()).unwrap_or(0)
}

fn resolve_assets_dir() -> std::path::PathBuf {
    crate::assets::assets_dir()
}

fn resolve_options_path(instance_id: Option<&str>) -> std::path::PathBuf {
    crate::assets::game_dir_for(instance_id).join("options.txt")
}

#[command]
pub fn check_minecraft_sound(instance_id: Option<String>) -> SoundCheck {
    let assets = resolve_assets_dir();
    let indexes = count_files(&assets.join("indexes"));
    let objects = count_files(&assets.join("objects"));
    let options_path = resolve_options_path(instance_id.as_deref());

    let mut issues = Vec::new();
    let mut master_volume = None;

    if indexes == 0 {
        issues.push("Нет индексов ассетов — звуки Minecraft не скачаны.".to_string());
    }
    if objects == 0 {
        issues.push("Папка objects пуста — файлы звуков отсутствуют.".to_string());
    }

    if options_path.exists() {
        if let Ok(content) = std::fs::read_to_string(&options_path) {
            for line in content.lines() {
                if let Some(value) = line.strip_prefix("soundCategory_master:") {
                    master_volume = Some(value.trim().to_string());
                }
            }
        }
        match master_volume.as_deref() {
            Some("0.0") | Some("0") => issues.push("Громкость звука в игре выставлена на 0.".to_string()),
            None => issues.push("В options.txt нет строки soundCategory_master.".to_string()),
            _ => {}
        }
    } else {
        issues.push("options.txt не найден — игра ещё не создавала настройки.".to_string());
    }

    launcher_log(&format!("[SOUND-CHECK] indexes={} objects={} issues={}", indexes, objects, issues.len()));

    SoundCheck {
        assets_dir: assets.to_string_lossy().to_string(),
        asset_indexes: indexes,
        asset_objects: objects,
        options_path: options_path.to_string_lossy().to_string(),
        master_volume,
        ok: issues.is_empty(),
        issues,
    }
}

#[command]
pub fn fix_minecraft_sound(instance_id: Option<String>) -> Result<String, String> {
    let options_path = resolve_options_path(instance_id.as_deref());
    if let Some(parent) = options_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }

    let mut lines: Vec<String> = if options_path.exists() {
        std::fs::read_to_string(&options_path).unwrap_or_default().lines().map(|s| s.to_string()).collect()
    } else {
        Vec::new()
    };

    let mut found = false;
    for line in lines.iter_mut() {
        if line.starts_with("soundCategory_master:") {
            *line = "soundCategory_master:1.0".to_string();
            found = true;
            break;
        }
    }
    if !found {
        lines.push("soundCategory_master:1.0".to_string());
    }

    std::fs::write(&options_path, lines.join("\n")).map_err(|e| e.to_string())?;
    launcher_log(&format!("[SOUND-FIX] soundCategory_master=1.0 in {}", options_path.to_string_lossy()));
    Ok(format!("Громкость звука включена в {}", options_path.to_string_lossy()))
}

#[command]
pub fn cleanup_launch_session(app: tauri::AppHandle, launch_id: String) {
    let state: tauri::State<LaunchState> = app.state();
    state.remove(&launch_id);
    launcher_log(&format!("[LAUNCH] session cleaned: {}", launch_id));
}

#[command]
pub async fn get_active_launches(app: tauri::AppHandle) -> Vec<ActiveLaunch> {
    let sessions = {
        let state: tauri::State<LaunchState> = app.state();
        state.all()
    };
    tauri::async_runtime::spawn_blocking(move || {
        sessions.into_iter().map(|session| {
            let running = if let Some(pid) = session.pid {
                is_pid_alive(pid)
            } else {
                session.sidecar_running
            };
            ActiveLaunch {
                launch_id: session.launch_id,
                instance_id: session.instance_id,
                pid: session.pid,
                version: session.version,
                running,
                exit_code: session.exit_code,
            }
        }).collect()
    }).await.unwrap_or_default()
}

#[command]
pub async fn kill_game(app: tauri::AppHandle, launch_id: Option<String>) -> Result<(), String> {
    launcher_log("[LAUNCH] kill_game called");
    let sessions = {
        let state: tauri::State<LaunchState> = app.state();
        match &launch_id {
            Some(id) => state.remove(id).into_iter().collect::<Vec<_>>(),
            None => {
                let all = state.all();
                for session in &all {
                    state.remove(&session.launch_id);
                }
                all
            }
        }
    };
    let pids: Vec<u32> = sessions.iter().flat_map(|s| [s.pid, s.sidecar_pid]).flatten().collect();
    tauri::async_runtime::spawn_blocking(move || {
        for pid in pids {
            let mut cmd = std::process::Command::new("taskkill");
            cmd.args(["/PID", &pid.to_string(), "/F"]);
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                cmd.creation_flags(0x08000000);
            }
            let _ = cmd.output();
        }
    }).await.map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn open_minecraft_folder(subfolder: Option<String>) -> Result<(), String> {
    let appdata = std::env::var("APPDATA").map_err(|_| "APPDATA not found".to_string())?;
    let mut path = PathBuf::from(appdata);
    path.push(".minecraft");
    if let Some(sub) = subfolder { path.push(sub); }
    if !path.exists() { let _ = std::fs::create_dir_all(&path); }
    tauri_plugin_opener::open_path(path.to_string_lossy().to_string(), None::<&str>).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn get_installed_versions() -> Vec<String> {
    let mut versions = Vec::new();
    let appdata = std::env::var("APPDATA").unwrap_or_default();
    let mut path = PathBuf::from(appdata);
    path.push(".minecraft");
    path.push("versions");
    if path.exists() {
        if let Ok(entries) = std::fs::read_dir(path) {
            for entry in entries.flatten() {
                if entry.path().is_dir() {
                    if let Ok(name) = entry.file_name().into_string() { versions.push(name); }
                }
            }
        }
    }
    versions
}

#[command]
pub async fn get_last_exit_code(app: tauri::AppHandle, launch_id: Option<String>) -> Option<i32> {
    let state: tauri::State<LaunchState> = app.state();
    match launch_id {
        Some(id) => state.get(&id).and_then(|session| session.exit_code),
        None => state.all().into_iter().find_map(|session| session.exit_code),
    }
}

#[command]
pub fn verify_game_files(version: String) -> Vec<MissingGameFile> {
    let mut missing = Vec::new();
    let appdata = std::env::var("APPDATA").unwrap_or_default();
    let version_dir = PathBuf::from(&appdata).join(".minecraft").join("versions").join(&version);
    let libs_dir = PathBuf::from(&appdata).join(".minecraft").join("libraries");

    let json_path = version_dir.join(format!("{}.json", version));
    if !json_path.exists() {
        missing.push(MissingGameFile {
            path: json_path.to_string_lossy().to_string(),
            url: "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json".to_string()
        });
        return missing;
    }

    if let Ok(content) = fs::read_to_string(&json_path) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) {
            if let Some(libs) = json.get("libraries").and_then(|l| l.as_array()) {
                for lib in libs {
                    if let Some(downloads) = lib.get("downloads").and_then(|d| d.get("artifact")) {
                        if let (Some(path), Some(url)) = (
                            downloads.get("path").and_then(|p| p.as_str()),
                            downloads.get("url").and_then(|u| u.as_str())
                        ) {
                            let file_path = libs_dir.join(path);
                            if !file_path.exists() {
                                missing.push(MissingGameFile {
                                    path: file_path.to_string_lossy().to_string(),
                                    url: url.to_string()
                                });
                            }
                        }
                    }
                }
            }
            if let Some(client) = json.get("downloads").and_then(|d| d.get("client")) {
                if let (Some(url), Some(size)) = (client.get("url").and_then(|u| u.as_str()), client.get("size").and_then(|s| s.as_u64())) {
                    let jar_path = version_dir.join(format!("{}.jar", version));
                    let mut needs_download = true;
                    if jar_path.exists() {
                        if let Ok(meta) = fs::metadata(&jar_path) {
                            if meta.len() == size { needs_download = false; }
                        }
                    }
                    if needs_download {
                        missing.push(MissingGameFile {
                            path: jar_path.to_string_lossy().to_string(),
                            url: url.to_string()
                        });
                    }
                }
            }
        }
    }
    missing
}

#[command]
pub async fn download_game_file(url: String, path: String) -> Result<(), String> {
    let client = reqwest::Client::new();
    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Сервер вернул {} для {}", resp.status(), url));
    }
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    if let Some(parent) = PathBuf::from(&path).parent() {
        let _ = fs::create_dir_all(parent);
    }
    fs::write(path, bytes).map_err(|e| e.to_string())?;
    Ok(())
}

fn shared_minecraft_dir() -> PathBuf {
    let appdata = std::env::var("APPDATA").unwrap_or_default();
    PathBuf::from(appdata).join(".minecraft")
}

fn file_sha1(path: &PathBuf) -> Option<String> {
    let mut f = fs::File::open(path).ok()?;
    let mut hasher = Sha1::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = f.read(&mut buf).ok()?;
        if n == 0 { break; }
        hasher.update(&buf[..n]);
    }
    Some(hex::encode(hasher.finalize()))
}

fn find_version_manifest(versions_dir: &PathBuf, base_version: &str, loader: &str) -> Option<PathBuf> {
    let exact = versions_dir.join(base_version).join(format!("{}.json", base_version));
    if exact.exists() && loader.eq_ignore_ascii_case("vanilla") {
        return Some(exact);
    }
    if exact.exists() && loader.eq_ignore_ascii_case("vanilla") {
        return Some(exact);
    }
    let loader_lower = loader.to_lowercase();
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(entries) = fs::read_dir(versions_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if !p.is_dir() { continue; }
            let name = entry.file_name().to_string_lossy().to_string();
            let name_lower = name.to_lowercase();
            if !name_lower.starts_with(&base_version.to_lowercase()) { continue; }
            let json = p.join(format!("{}.json", name));
            if !json.exists() { continue; }
            if loader_lower == "vanilla" {
                if name_lower == base_version.to_lowercase() {
                    return Some(json);
                }
                continue;
            }
            if name_lower.contains(&loader_lower) {
                candidates.push(json);
            }
        }
    }
    if loader_lower == "vanilla" && exact.exists() {
        return Some(exact);
    }
    candidates.sort();
    candidates.pop()
}

fn integrity_scan(version: &str, loader: &str, instance_id: Option<&str>) -> Result<IntegrityReport, String> {
    let base_version = version.split('-').next().unwrap_or(version).to_string();
    let shared = shared_minecraft_dir();

    let mut bases: Vec<PathBuf> = Vec::new();
    if let Some(id) = instance_id {
        let inst = get_instances_dir().join(id);
        if inst.join("versions").exists() || inst.join("libraries").exists() {
            bases.push(inst);
        }
    }
    bases.push(shared.clone());

    let mut manifest: Option<PathBuf> = None;
    let mut chosen_base: PathBuf = shared.clone();
    for base in &bases {
        let vd = base.join("versions");
        if !vd.exists() { continue; }
        if let Some(m) = find_version_manifest(&vd, &base_version, loader) {
            manifest = Some(m);
            chosen_base = base.clone();
            break;
        }
    }

    let mut missing: Vec<IntegrityFileIssue> = Vec::new();
    let mut corrupted: Vec<IntegrityFileIssue> = Vec::new();
    let mut checked: usize = 0;

    let manifest_path = match manifest {
        Some(p) => p,
        None => {
            let expected = chosen_base.join("versions").join(&base_version).join(format!("{}.json", base_version));
            missing.push(IntegrityFileIssue {
                path: expected.to_string_lossy().to_string(),
                url: String::new(),
                kind: "manifest".to_string(),
            });
            return Ok(IntegrityReport { ok: false, missing_files: missing, corrupted_files: corrupted, total_checked: 0 });
        }
    };

    let versions_dir = chosen_base.join("versions");
    let libs_dir = chosen_base.join("libraries");

    let mut current = manifest_path;
    let mut depth = 0;
    loop {
        depth += 1;
        if depth > 6 { break; }

        let content = match fs::read_to_string(&current) {
            Ok(c) => c,
            Err(_) => break,
        };
        let json: serde_json::Value = match serde_json::from_str(&content) {
            Ok(v) => v,
            Err(_) => break,
        };

        if let Some(libs) = json.get("libraries").and_then(|l| l.as_array()) {
            for lib in libs {
                let has_rules = lib.get("rules").is_some();
                let artifact = match lib.get("downloads").and_then(|d| d.get("artifact")) {
                    Some(a) => a,
                    None => continue,
                };
                let rel = match artifact.get("path").and_then(|p| p.as_str()) {
                    Some(p) => p,
                    None => continue,
                };
                let url = artifact.get("url").and_then(|u| u.as_str()).unwrap_or("").to_string();
                let sha = artifact.get("sha1").and_then(|s| s.as_str()).unwrap_or("").to_lowercase();
                let file_path = libs_dir.join(rel);
                checked += 1;

                if !file_path.exists() {
                    if !has_rules {
                        missing.push(IntegrityFileIssue {
                            path: file_path.to_string_lossy().to_string(),
                            url,
                            kind: "missing".to_string(),
                        });
                    }
                    continue;
                }

                if !sha.is_empty() {
                    match file_sha1(&file_path) {
                        Some(h) if h == sha => {},
                        _ => corrupted.push(IntegrityFileIssue {
                            path: file_path.to_string_lossy().to_string(),
                            url,
                            kind: "corrupted".to_string(),
                        }),
                    }
                }
            }
        }

        if let Some(client) = json.get("downloads").and_then(|d| d.get("client")) {
            let url = client.get("url").and_then(|u| u.as_str()).unwrap_or("").to_string();
            let sha = client.get("sha1").and_then(|s| s.as_str()).unwrap_or("").to_lowercase();
            let dir_name = current.parent().and_then(|p| p.file_name()).map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            let jar_path = current.parent().map(|p| p.join(format!("{}.jar", dir_name))).unwrap_or_default();
            checked += 1;
            if !jar_path.exists() {
                missing.push(IntegrityFileIssue {
                    path: jar_path.to_string_lossy().to_string(),
                    url,
                    kind: "missing".to_string(),
                });
            } else if !sha.is_empty() {
                match file_sha1(&jar_path) {
                    Some(h) if h == sha => {},
                    _ => corrupted.push(IntegrityFileIssue {
                        path: jar_path.to_string_lossy().to_string(),
                        url,
                        kind: "corrupted".to_string(),
                    }),
                }
            }
        }

        let parent = json.get("inheritsFrom").and_then(|v| v.as_str()).map(|s| s.to_string());
        match parent {
            Some(p) => {
                let pj = versions_dir.join(&p).join(format!("{}.json", p));
                if pj.exists() { current = pj; } else { break; }
            }
            None => break,
        }
    }

    let ok = missing.is_empty() && corrupted.is_empty();
    Ok(IntegrityReport { ok, missing_files: missing, corrupted_files: corrupted, total_checked: checked })
}

#[command]
pub async fn check_integrity(version: String, loader: String, instance_id: Option<String>) -> Result<IntegrityReport, String> {
    tauri::async_runtime::spawn_blocking(move || integrity_scan(&version, &loader, instance_id.as_deref()))
        .await
        .map_err(|e| e.to_string())?
}

fn required_java_major(version: &str) -> u32 {
    java_major_for_version(version)
}

fn detect_java_major(exe: &str) -> Option<u32> {
    let mut cmd = std::process::Command::new(exe);
    cmd.arg("-version");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    let out = cmd.output().ok()?;
    let text = String::from_utf8_lossy(&out.stderr).to_string();
    let q1 = text.find('"')?;
    let rest = &text[q1 + 1..];
    let q2 = rest.find('"')?;
    let ver = &rest[..q2];
    let mut it = ver.split(|c: char| c == '.' || c == '_' || c == '-');
    let first: u32 = it.next()?.parse().ok()?;
    if first == 1 { it.next()?.parse().ok() } else { Some(first) }
}

fn resolve_java_exe(java_path: &str) -> Option<String> {
    if java_path.trim().is_empty() {
        return Some("java".to_string());
    }
    let p = PathBuf::from(java_path);
    if p.is_dir() {
        let cand = p.join("bin").join("java.exe");
        if cand.exists() { return Some(cand.to_string_lossy().to_string()); }
        return None;
    }
    if p.exists() { return Some(p.to_string_lossy().to_string()); }
    None
}

#[command]
pub async fn preflight_check(
    version: String,
    loader: String,
    ram: u32,
    instance_id: Option<String>,
    java_path: Option<String>,
) -> Result<PreflightReport, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut checks: Vec<PreflightCheck> = Vec::new();

        let required = required_java_major(&version);
        let jp = java_path.unwrap_or_default();
        let exe = resolve_java_exe(&jp);

        match exe {
            Some(e) => {
                match detect_java_major(&e) {
                    Some(major) => {
                        if major >= required {
                            checks.push(PreflightCheck {
                                id: "java".into(),
                                label: "Java".into(),
                                status: "ok".into(),
                                detail: format!("Java {} обнаружена (нужна {}+)", major, required),
                            });
                        } else {
                            checks.push(PreflightCheck {
                                id: "java".into(),
                                label: "Java".into(),
                                status: "error".into(),
                                detail: format!("Java {}, а для {} нужна {}+. Игра упадёт.", major, version, required),
                            });
                        }
                    }
                    None => {
                        checks.push(PreflightCheck {
                            id: "java".into(),
                            label: "Java".into(),
                            status: if jp.trim().is_empty() { "info".into() } else { "error".into() },
                            detail: if jp.trim().is_empty() {
                                "Java не найдена в PATH — лаунчер подберёт или скачает её сам.".to_string()
                            } else {
                                format!("Не удалось запустить '{}' — проверь путь.", jp)
                            },
                        });
                    }
                }
            }
            None => {
                checks.push(PreflightCheck {
                    id: "java".into(),
                    label: "Java".into(),
                    status: "error".into(),
                    detail: format!("Путь '{}' не существует.", jp),
                });
            }
        }

        let mut sys = sysinfo::System::new();
        sys.refresh_memory();
        let avail_mb = sys.available_memory() / 1024 / 1024;
        let ram_status = if avail_mb >= (ram as u64) + 1024 { "ok" }
        else if avail_mb >= ram as u64 { "warn" }
        else { "warn" };
        let ram_detail = if avail_mb >= (ram as u64) + 1024 {
            format!("Свободно {} МБ, выделено {} МБ — запас есть.", avail_mb, ram)
        } else if avail_mb >= ram as u64 {
            format!("Свободно {} МБ при {} МБ — впритык, закрой браузер.", avail_mb, ram)
        } else {
            format!("Свободно только {} МБ, а нужно {} МБ — возможны фризы и OOM.", avail_mb, ram)
        };
        checks.push(PreflightCheck {
            id: "ram".into(),
            label: "Память".into(),
            status: ram_status.into(),
            detail: ram_detail,
        });

        let game_dir = match &instance_id {
            Some(id) => get_instances_dir().join(id),
            None => shared_minecraft_dir(),
        };
        let target = game_dir.to_string_lossy().to_lowercase();
        let disks = sysinfo::Disks::new_with_refreshed_list();
        let mut best: Option<(usize, u64)> = None;
        for d in disks.list() {
            let mp = d.mount_point().to_string_lossy().to_lowercase();
            if !mp.is_empty() && target.starts_with(&mp) {
                let len = mp.len();
                if best.map(|(l, _)| len > l).unwrap_or(true) {
                    best = Some((len, d.available_space()));
                }
            }
        }
        match best {
            Some((_, free)) => {
                let free_mb = free / 1024 / 1024;
                let (st, dt) = if free_mb >= 2048 {
                    ("ok", format!("Свободно {} МБ на диске игры.", free_mb))
                } else if free_mb >= 512 {
                    ("warn", format!("Осталось {} МБ — модпаки и ассеты могут не влезть.", free_mb))
                } else {
                    ("error", format!("Критически мало места: {} МБ. Освободи диск.", free_mb))
                };
                checks.push(PreflightCheck { id: "disk".into(), label: "Диск".into(), status: st.into(), detail: dt });
            }
            None => {
                checks.push(PreflightCheck {
                    id: "disk".into(),
                    label: "Диск".into(),
                    status: "info".into(),
                    detail: "Не удалось определить диск игры.".into(),
                });
            }
        }

        let loader_lower = loader.to_lowercase();
        if loader_lower != "vanilla" {
            let mods_dir = game_dir.join("mods");
            let count = if mods_dir.exists() {
                fs::read_dir(&mods_dir).map(|rd| rd.flatten().filter(|e| {
                    e.path().extension().map(|x| x.eq_ignore_ascii_case("jar")).unwrap_or(false)
                }).count()).unwrap_or(0)
            } else { 0 };
            checks.push(PreflightCheck {
                id: "mods".into(),
                label: "Моды".into(),
                status: if count > 0 { "ok".into() } else { "warn".into() },
                detail: if count > 0 {
                    format!("{} активных .jar в папке mods.", count)
                } else {
                    "Загрузчик выбран, но модов нет — игра запустится как ванилла.".into()
                },
            });
        }

        let can_launch = checks.iter().all(|c| c.status != "error");
        Ok(PreflightReport { checks, can_launch })
    })
        .await
        .map_err(|e| e.to_string())?
}

#[command]
pub async fn warm_start_prefetch(version: String, loader: String, loader_version: String) -> Result<String, String> {
    let client = crate::utils::http_client();
    let base = version.split('-').next().unwrap_or(&version).to_string();
    let mut report = Vec::new();

    let manifest_res = client.get("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
        .header("User-Agent", "OverlookLauncher/1.0")
        .send().await.map_err(|e| e.to_string())?;
    if !manifest_res.status().is_success() {
        return Err(format!("Manifest HTTP {}", manifest_res.status()));
    }
    let manifest: serde_json::Value = manifest_res.json().await.map_err(|e| e.to_string())?;
    let version_url = manifest.get("versions").and_then(|v| v.as_array())
        .and_then(|list| list.iter().find(|item| item.get("id").and_then(|id| id.as_str()) == Some(base.as_str())))
        .and_then(|item| item.get("url")).and_then(|url| url.as_str())
        .map(|url| url.to_string());
    if let Some(url) = version_url {
        if let Ok(res) = client.get(&url).header("User-Agent", "OverlookLauncher/1.0").send().await {
            if res.status().is_success() {
                report.push(format!("манифест {} получен", base));
            }
        }
    }

    if !loader.is_empty() && !loader.eq_ignore_ascii_case("vanilla") {
        let meta_url = if loader.eq_ignore_ascii_case("fabric") {
            format!("https://meta.fabricmc.net/v2/versions/loader/{}", base)
        } else if loader.eq_ignore_ascii_case("forge") {
            "https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json".to_string()
        } else {
            "https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml".to_string()
        };
        if let Ok(res) = client.get(&meta_url).header("User-Agent", "OverlookLauncher/1.0").send().await {
            if res.status().is_success() {
                report.push(format!("метаданные {} прогреты", loader));
            }
        }
    }

    if report.is_empty() {
        report.push("нечего прогревать".to_string());
    }
    Ok(report.join(", "))
}
