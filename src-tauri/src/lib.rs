mod config;
mod utils;
mod state;
mod models;
mod logs;
mod memory;
mod instances;
mod mods;
mod modpacks;
mod game;
mod loaders;
mod discord_rpc;
mod crash;
mod replace;
mod nbt;
mod accounts;
mod commands;
mod cache;
mod maintenance;
mod admin_tools;
mod import_wizard;

use std::sync::Mutex;
use std::panic;

use tauri::tray::{TrayIconBuilder, MouseButton, MouseButtonState, TrayIconEvent};
use tauri::menu::{Menu, MenuItem};
use tauri::Manager;
use tauri::Emitter;

use crate::state::{LaunchState, DiscordState};
use crate::utils::write_crash_log;
use crate::logs::{launcher_log, save_crash_bundle, log_launcher, get_launcher_log_path_cmd, open_launcher_log, open_launcher_log_dir, read_logs, clear_logs, open_instance_logs};
use crate::config::{save_config, load_config};
use crate::memory::get_recommended_memory;
use crate::instances::{get_instances, create_instance, delete_instance, update_instance_config, save_instance_icon, reset_instance_icon, archive_background, open_instance_folder, open_instances_root, export_instance, copy_instance, create_shortcut, get_instance_path, file_exists, read_file_base64, get_instance_size, set_instance_safe_mode, set_instance_favorite, set_instance_tags, set_instances_order, set_instance_wallpaper};
use crate::mods::{export_mod_list, find_duplicate_mods, get_screenshots, delete_screenshot, delete_mod_file, check_mod_update, update_mod_file, check_mod_dependencies, get_folder_content, toggle_file, search_modrinth, search_curseforge, install_curseforge_mod, install_modrinth_mod, open_path, open_url, check_mod_conflicts, get_missing_dependencies, check_missing_mod_dependencies, get_mod_versions, install_modrinth_version, open_error_site, get_mod_icon, get_mod_graph, suggest_mod_alternatives, get_installed_mod_refs, register_installed_mod, remove_installed_mod_ref};
use crate::modpacks::{search_modrinth_modpacks, install_modrinth_modpack, cancel_modpack_install, verify_instance_files, import_instance_zip};
mod assets;

use crate::game::{start_game, is_game_running, kill_game, open_minecraft_folder, get_installed_versions, get_last_exit_code, ensure_authlib_injector, verify_game_files, download_game_file, check_integrity, preflight_check, validate_jvm_args, get_active_launches, cleanup_launch_session, check_minecraft_sound, fix_minecraft_sound, warm_start_prefetch};
use crate::loaders::{get_loader_versions, get_supported_mc_versions, get_forge_promotions};
use crate::discord_rpc::{init_discord_rpc, update_discord_status, set_discord_rpc_enabled, get_discord_rpc_enabled};
use crate::crash::{match_crash, run_crash_action};
use crate::nbt::{get_servers, save_servers};
use crate::accounts::{get_accounts, delete_account, set_active_account, get_active_account, save_offline_account, login_elyby};
use crate::commands::{quit_app, hide_window};
use crate::maintenance::{deduplicate_libraries, check_launcher_integrity, export_profile_qr, import_profile, validate_skin_file, set_skin_model, get_skin_model, generate_diagnostics_report, upload_ely_skin, upload_ely_cape, open_help_site};
use crate::admin_tools::{get_launcher_overview, clear_launcher_cache, audit_instances, cleanup_old_logs, read_config_raw, write_config_raw, set_all_mods, open_launcher_data_dir, fetch_remote_json, core_health_check, export_ui_diagnostics, capture_window_screenshot, log_admin_action, read_admin_actions};
use crate::import_wizard::{preview_import, apply_import, cancel_import};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    panic::set_hook(Box::new(|info| {
        let msg = format!("Rust Panic:\n{}\n\nLocation:\n{:?}", info, info.location());
        write_crash_log("launcher", &msg);
        launcher_log(&format!("[PANIC] {}", msg));
        let _ = save_crash_bundle(None);
    }));

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(LaunchState::new())
        .manage(DiscordState(Mutex::new(None)))
        .setup(|app| {
            launcher_log("=== Overlook Launcher started ===");

            let show_i = MenuItem::with_id(app, "show", "Показать", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

            let _tray = TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "quit" => { app.exit(0); }
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.emit("close-requested", ());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            start_game, kill_game, open_minecraft_folder, get_installed_versions,
            get_instances, create_instance, delete_instance, update_instance_config,
            save_instance_icon, reset_instance_icon, archive_background, open_instance_folder,
            open_instances_root, export_instance, copy_instance, create_shortcut, read_logs,
            is_game_running, search_modrinth, search_curseforge, install_modrinth_mod, install_curseforge_mod,
            clear_logs, get_folder_content, toggle_file, save_config, load_config, check_mod_update, check_mod_dependencies, delete_mod_file,
            update_mod_file, search_modrinth_modpacks, install_modrinth_modpack, cancel_modpack_install,
            import_instance_zip, verify_instance_files, export_mod_list, find_duplicate_mods,
            get_screenshots, delete_screenshot, open_path, open_url, init_discord_rpc, update_discord_status,
            get_accounts, delete_account, set_active_account, get_active_account, save_offline_account, ensure_authlib_injector,
            get_instance_path, get_loader_versions, file_exists, read_file_base64,
            get_supported_mc_versions, get_forge_promotions,
            log_launcher, get_launcher_log_path_cmd, open_launcher_log, open_launcher_log_dir, save_crash_bundle,
            get_recommended_memory,
            match_crash, run_crash_action,
            get_servers, save_servers,
            open_instance_logs, get_last_exit_code, login_elyby, quit_app, hide_window,
            check_mod_conflicts, get_missing_dependencies, check_missing_mod_dependencies,
            get_instance_size, set_instance_safe_mode, get_mod_versions, install_modrinth_version, open_error_site,
            verify_game_files, download_game_file, check_integrity, preflight_check,
            crate::maintenance::get_launcher_memory, crate::maintenance::clear_launcher_caches,
            validate_jvm_args, get_active_launches, cleanup_launch_session, check_minecraft_sound, fix_minecraft_sound,
            crate::assets::verify_minecraft_assets, crate::assets::repair_minecraft_assets, crate::assets::diagnose_minecraft_sound, crate::assets::reset_minecraft_natives, crate::assets::repair_all_asset_indexes, crate::assets::debug_asset_paths, crate::assets::repair_natives, crate::assets::migrate_mangled_data,
            deduplicate_libraries, check_launcher_integrity, export_profile_qr, import_profile, get_mod_icon,
            get_mod_graph, suggest_mod_alternatives, validate_skin_file, set_skin_model, get_skin_model, generate_diagnostics_report,
            upload_ely_skin, upload_ely_cape, open_help_site,
            get_installed_mod_refs, register_installed_mod, remove_installed_mod_ref,
            get_launcher_overview, clear_launcher_cache, audit_instances, cleanup_old_logs, read_config_raw, write_config_raw, set_all_mods, open_launcher_data_dir, fetch_remote_json, core_health_check,
            set_instance_favorite, set_instance_tags, set_instances_order, set_instance_wallpaper,
            warm_start_prefetch,
            preview_import, apply_import, cancel_import,
            export_ui_diagnostics, capture_window_screenshot, log_admin_action, read_admin_actions,
            set_discord_rpc_enabled, get_discord_rpc_enabled
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}