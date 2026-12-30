use tauri::command;
use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};

use crate::state::DiscordState;

const DEFAULT_DISCORD_APP_ID: &str = "1568380212109115422";

fn discord_app_id() -> String {
    std::env::var("OVERLOOK_DISCORD_APP_ID")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .or_else(|| crate::config::load_config("discord_app_id".to_string()))
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| DEFAULT_DISCORD_APP_ID.to_string())
}

#[command]
pub fn init_discord_rpc(state: tauri::State<'_, DiscordState>) {
    let enabled = crate::config::load_config("discord_rpc_enabled".to_string()).map(|value| value != "false").unwrap_or(true);
    if !enabled {
        return;
    }
    let app_id = discord_app_id();
    let mut lock = state.0.lock().unwrap();
    if lock.is_none() {
        if let Ok(mut client) = DiscordIpcClient::new(app_id.as_str()) {
            let _ = client.connect();
            *lock = Some(client);
        }
    }
}

#[command]
pub fn update_discord_status(state: tauri::State<'_, DiscordState>, details: String, state_text: String, large_image: String, large_text: String, small_image: Option<String>, small_text: Option<String>, timestamp: Option<i64>) {
    let enabled = crate::config::load_config("discord_rpc_enabled".to_string()).map(|value| value != "false").unwrap_or(true);
    let mut lock = state.0.lock().unwrap();
    if !enabled {
        if let Some(client) = lock.as_mut() {
            let _ = client.clear_activity();
        }
        return;
    }
    if let Some(client) = lock.as_mut() {
        let mut act = activity::Activity::new().details(&details).state(&state_text);
        if let Some(stamp) = timestamp {
            act = act.timestamps(activity::Timestamps::new().start(stamp));
        }
        let mut assets = activity::Assets::new();
        let mut has_assets = false;
        if !large_image.is_empty() {
            assets = assets.large_image(&large_image).large_text(&large_text);
            has_assets = true;
        }
        let small_value = small_image.unwrap_or_default();
        let small_label = small_text.unwrap_or_default();
        if !small_value.is_empty() {
            assets = assets.small_image(small_value.as_str());
            if !small_label.is_empty() { assets = assets.small_text(small_label.as_str()); }
            has_assets = true;
        }
        if has_assets {
            act = act.assets(assets);
        }
        let _ = client.set_activity(act);
    }
}

#[command]
pub fn set_discord_rpc_enabled(enabled: bool) -> Result<(), String> {
    crate::config::save_config("discord_rpc_enabled".to_string(), enabled.to_string())
}

#[command]
pub fn get_discord_rpc_enabled() -> bool {
    crate::config::load_config("discord_rpc_enabled".to_string()).map(|value| value != "false").unwrap_or(true)
}