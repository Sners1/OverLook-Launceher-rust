use std::fs;
use tauri::command;
use crate::config::{get_launcher_dir, save_config, load_config};
use crate::models::Account;

fn get_accounts_path() -> std::path::PathBuf {
    get_launcher_dir().join("accounts.json")
}

pub fn get_overlook_accounts() -> Vec<Account> {
    let path = get_accounts_path();
    if path.exists() {
        if let Ok(content) = fs::read_to_string(&path) {
            return serde_json::from_str(&content).unwrap_or_default();
        }
    }
    Vec::new()
}

#[command]
pub fn get_accounts() -> Vec<Account> {
    get_overlook_accounts()
}

#[command]
pub fn delete_account(uuid: String) -> Result<(), String> {
    let mut accounts = get_overlook_accounts();
    accounts.retain(|a| a.id != uuid);
    let path = get_accounts_path();
    fs::write(path, serde_json::to_string_pretty(&accounts).unwrap()).map_err(|e| e.to_string())?;
    Ok(())
}

#[command]
pub fn set_active_account(uuid: String) -> Result<(), String> {
    save_config("active_account_uuid".to_string(), uuid)
}

#[command]
pub fn get_active_account() -> Option<Account> {
    if let Some(uuid) = load_config("active_account_uuid".to_string()) {
        let accounts = get_overlook_accounts();
        return accounts.into_iter().find(|a| a.id == uuid);
    }
    None
}

#[command]
pub fn save_offline_account(id: Option<String>, name: String) -> Result<Account, String> {
    let mut accounts = get_overlook_accounts();
    let uuid = id.unwrap_or_else(|| format!("offline-{}", name));

    let new_acc = Account {
        id: uuid.clone(),
        name: name.clone(),
        r#type: "offline".to_string(),
        access_token: None,
    };

    if let Some(existing) = accounts.iter_mut().find(|a| a.id == uuid) {
        *existing = new_acc.clone();
    } else {
        accounts.push(new_acc.clone());
    }

    let path = get_accounts_path();
    fs::write(path, serde_json::to_string_pretty(&accounts).unwrap()).map_err(|e| e.to_string())?;
    Ok(new_acc)
}

#[derive(serde::Deserialize)]
pub struct ElyByResponse {
    #[serde(rename = "accessToken")]
    pub access_token: String,
    #[serde(rename = "selectedProfile")]
    pub selected_profile: ElyByProfile,
}
#[derive(serde::Deserialize)]
pub struct ElyByProfile {
    pub name: String,
    pub id: String,
}

#[tauri::command]
pub async fn login_elyby(email: String, password: String) -> Result<Account, String> {
    let client = reqwest::Client::new();
    let res = client.post("https://authserver.ely.by/auth/authenticate")
        .json(&serde_json::json!({
            "username": email,
            "password": password,
            "clientToken": "overlook-launcher",
            "agent": { "name": "Minecraft", "version": 1 }
        }))
        .send().await.map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        return Err("Неверный логин или пароль Ely.by".to_string());
    }

    let data: ElyByResponse = res.json().await.map_err(|e| e.to_string())?;

    let new_acc = Account {
        id: data.selected_profile.id,
        name: data.selected_profile.name,
        r#type: "elyby".to_string(),
        access_token: Some(data.access_token),
    };

    let mut accounts = get_overlook_accounts();
    accounts.retain(|a| a.id != new_acc.id);
    accounts.push(new_acc.clone());
    let path = get_accounts_path();
    fs::write(path, serde_json::to_string_pretty(&accounts).unwrap()).map_err(|e| e.to_string())?;

    Ok(new_acc)
}

