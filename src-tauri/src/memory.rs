use tauri::command;
use crate::models::MemoryInfo;

#[command]
pub fn get_recommended_memory(loader: Option<String>, mc_version: Option<String>) -> MemoryInfo {
    use sysinfo::System;

    let mut sys = System::new();
    sys.refresh_memory();

    let total_mb = sys.total_memory() / 1024 / 1024;
    let available_mb = sys.available_memory() / 1024 / 1024;

    let arch_str = std::env::consts::ARCH;
    let is_64bit = arch_str.contains("64");
    let arch = if is_64bit { "x64" } else { "x86" }.to_string();

    if !is_64bit {
        let rec = (available_mb / 2).min(1024).max(512);
        return MemoryInfo {
            total_ram_mb: total_mb,
            available_ram_mb: available_mb,
            arch,
            safe_max_mb: 1024,
            recommended_mb: rec,
            min_mb: 512,
            warning: "32-битная система: жёсткий лимит 1024 МБ. Свыше — краш игры.".to_string(),
        };
    }

    let safe_from_total = ((total_mb as f64 * 0.75) as u64) / 256 * 256;
    let safe_from_avail = available_mb.saturating_sub(512) / 256 * 256;
    let safe_max_mb = safe_from_total.min(safe_from_avail).max(1024);

    let base = if available_mb < 2048 {
        (available_mb / 2) / 256 * 256
    } else if available_mb < 4096 {
        ((available_mb as f64 * 0.50) as u64) / 256 * 256
    } else if available_mb < 8192 {
        ((available_mb as f64 * 0.55) as u64) / 256 * 256
    } else if available_mb < 16384 {
        ((available_mb as f64 * 0.65) as u64) / 512 * 512
    } else {
        ((available_mb as f64 * 0.75) as u64) / 1024 * 1024
    };

    let base = base.min(12288);

    let loader_lc = loader.as_ref().map(|s| s.to_lowercase()).unwrap_or_default();
    let is_forge_like = loader_lc == "forge" || loader_lc == "neoforge";
    let needs_boost = is_forge_like && available_mb > 4096;

    let mut recommended_mb = if needs_boost { (base * 2).min(safe_max_mb) } else { base };
    recommended_mb = recommended_mb.max(1024).min(safe_max_mb);

    let warning = if available_mb < 2048 {
        format!(
            "Свободно всего {} МБ. Закрой браузер и другие тяжёлые приложения перед запуском.",
            available_mb
        )
    } else if available_mb < 4096 {
        "Мало свободной ОЗУ. Рекомендуется закрыть браузер.".to_string()
    } else if needs_boost {
        format!(
            "Обнаружен {} — модлоадеры требуют больше памяти. Рекомендация увеличена.",
            loader.unwrap_or_default()
        )
    } else {
        String::new()
    };

    let _ = mc_version;

    MemoryInfo {
        total_ram_mb: total_mb,
        available_ram_mb: available_mb,
        arch,
        safe_max_mb,
        recommended_mb,
        min_mb: 1024,
        warning,
    }
}