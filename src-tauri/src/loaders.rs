use tauri::command;
use std::collections::{HashMap, HashSet};
use crate::cache::{load_cached_data, save_cached_data};

const FORGE_VERSIONS_CACHE: &str = "forge_versions_map.json";
const FABRIC_VERSIONS_CACHE: &str = "fabric_versions_map.json";
const NEOFORGE_VERSIONS_CACHE: &str = "neoforge_versions_map.json";
const FORGE_PROMOS_CACHE: &str = "forge_promos.json";
const SUPPORTED_CACHE_PREFIX: &str = "supported_mc_v2_";
const CACHE_TTL_SECS: u64 = 86400;
const PROMOS_TTL_SECS: u64 = 21600;

fn merge_into_cache(cache_file: &str, mc_version: &str, versions: Vec<String>) {
    let mut map: HashMap<String, Vec<String>> = load_cached_data(cache_file, u64::MAX).unwrap_or_default();
    if !versions.is_empty() {
        map.insert(mc_version.to_string(), versions);
        save_cached_data(cache_file, map);
    }
}

fn get_from_cache(cache_file: &str, mc_version: &str) -> Option<Vec<String>> {
    let map: HashMap<String, Vec<String>> = load_cached_data(cache_file, CACHE_TTL_SECS)?;
    map.get(mc_version).cloned()
}

fn neoforge_prefix(mc_version: &str) -> String {
    if mc_version == "1.20.1" {
        return "47.1.".to_string();
    }
    let normalized = mc_version.strip_prefix("1.").unwrap_or(mc_version);
    let parts: Vec<&str> = normalized.split('.').collect();
    if parts.is_empty() {
        return String::new();
    }
    let major = match parts[0].parse::<u32>() {
        Ok(value) => value,
        Err(_) => return String::new(),
    };
    let minor = parts.get(1).and_then(|value| value.parse::<u32>().ok()).unwrap_or(0);
    format!("{}.{}.", major, minor)
}

fn neoforge_to_mc(ver: &str) -> Option<String> {
    if ver.starts_with("47.1.") {
        return Some("1.20.1".to_string());
    }
    let core = ver.split('-').next()?;
    let parts: Vec<&str> = core.split('.').collect();
    if parts.len() >= 2 {
        let major: u32 = parts[0].parse().ok()?;
        let minor: u32 = parts[1].parse().ok()?;
        if major >= 26 {
            return Some(format!("{}.{}", major, minor));
        }
        if major >= 20 {
            if minor == 0 {
                return Some(format!("1.{}", major));
            }
            return Some(format!("1.{}.{}", major, minor));
        }
    }
    None
}

#[command]
pub async fn get_loader_versions(loader: String, mc_version: String) -> Result<Vec<String>, String> {
    let cache_file = match loader.as_str() {
        "Fabric" => FABRIC_VERSIONS_CACHE,
        "Forge" => FORGE_VERSIONS_CACHE,
        "NeoForge" => NEOFORGE_VERSIONS_CACHE,
        _ => return Ok(Vec::new()),
    };

    if let Some(cached) = get_from_cache(cache_file, &mc_version) {
        if !cached.is_empty() {
            return Ok(cached);
        }
    }

    let client = reqwest::Client::new();
    let mut versions = Vec::new();

    if loader == "Fabric" {
        let url = format!("https://meta.fabricmc.net/v2/versions/loader/{}", mc_version);
        if let Ok(res) = client.get(&url).send().await {
            if let Ok(json) = res.json::<serde_json::Value>().await {
                if let Some(arr) = json.as_array() {
                    for item in arr {
                        if let Some(ver) = item.get("loader").and_then(|l| l.get("version")).and_then(|v| v.as_str()) {
                            versions.push(ver.to_string());
                        }
                    }
                }
            }
        }
    } else if loader == "Forge" {
        let url = "https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml";
        if let Ok(res) = client.get(url).send().await {
            if let Ok(text) = res.text().await {
                let prefix = format!("{}-", mc_version);
                for cap in text.split("<version>").skip(1) {
                    if let Some(end) = cap.find("</version>") {
                        let ver = &cap[..end];
                        if ver.starts_with(&prefix) {
                            versions.push(ver[prefix.len()..].to_string());
                        }
                    }
                }
                versions.reverse();
            }
        }
    } else if loader == "NeoForge" {
        let url = "https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml";
        if let Ok(res) = client.get(url).send().await {
            if let Ok(text) = res.text().await {
                let prefix = neoforge_prefix(&mc_version);
                if !prefix.is_empty() {
                    for cap in text.split("<version>").skip(1) {
                        if let Some(end) = cap.find("</version>") {
                            let ver = &cap[..end];
                            if ver.starts_with(&prefix) {
                                versions.push(ver.to_string());
                            }
                        }
                    }
                    versions.reverse();
                }
            }
        }
    }

    merge_into_cache(cache_file, &mc_version, versions.clone());
    Ok(versions)
}

#[command]
pub async fn get_forge_promotions() -> Result<HashMap<String, String>, String> {
    if let Some(cached) = load_cached_data::<HashMap<String, String>>(FORGE_PROMOS_CACHE, PROMOS_TTL_SECS) {
        if !cached.is_empty() {
            return Ok(cached);
        }
    }

    let client = reqwest::Client::new();
    let url = "https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json";
    let mut promos = HashMap::new();

    if let Ok(res) = client.get(url).send().await {
        if let Ok(json) = res.json::<serde_json::Value>().await {
            if let Some(obj) = json.get("promos").and_then(|p| p.as_object()) {
                for (k, v) in obj {
                    if let Some(s) = v.as_str() {
                        promos.insert(k.clone(), s.to_string());
                    }
                }
            }
        }
    }

    if promos.is_empty() {
        if let Some(stale) = load_cached_data::<HashMap<String, String>>(FORGE_PROMOS_CACHE, u64::MAX) {
            return Ok(stale);
        }
    } else {
        save_cached_data(FORGE_PROMOS_CACHE, promos.clone());
    }

    Ok(promos)
}

#[command]
pub async fn get_supported_mc_versions(loader: String) -> Result<Vec<String>, String> {
    let cache_file = format!("{}{}.json", SUPPORTED_CACHE_PREFIX, loader.to_lowercase());
    if let Some(cached) = load_cached_data::<Vec<String>>(&cache_file, CACHE_TTL_SECS) {
        if !cached.is_empty() {
            return Ok(cached);
        }
    }

    let client = reqwest::Client::new();
    let mut mc_versions = HashSet::new();

    if loader == "Fabric" {
        let url = "https://meta.fabricmc.net/v2/versions/game";
        if let Ok(res) = client.get(url).send().await {
            if let Ok(json) = res.json::<serde_json::Value>().await {
                if let Some(arr) = json.as_array() {
                    for item in arr {
                        if let Some(v) = item.get("version").and_then(|v| v.as_str()) {
                            mc_versions.insert(v.to_string());
                        }
                    }
                }
            }
        }
    } else if loader == "Forge" {
        let url = "https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml";
        if let Ok(res) = client.get(url).send().await {
            if let Ok(text) = res.text().await {
                for cap in text.split("<version>").skip(1) {
                    if let Some(end) = cap.find("</version>") {
                        let ver = &cap[..end];
                        if let Some(pos) = ver.find('-') {
                            mc_versions.insert(ver[..pos].to_string());
                        }
                    }
                }
            }
        }
    } else if loader == "NeoForge" {
        let url = "https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml";
        if let Ok(res) = client.get(url).send().await {
            if let Ok(text) = res.text().await {
                for cap in text.split("<version>").skip(1) {
                    if let Some(end) = cap.find("</version>") {
                        let ver = &cap[..end];
                        if let Some(mc) = neoforge_to_mc(ver) {
                            mc_versions.insert(mc);
                        }
                    }
                }
            }
        }
    }

    let mut result: Vec<String> = mc_versions.into_iter().collect();
    result.sort_by(|a, b| version_cmp(b, a));

    if result.is_empty() {
        if let Some(stale) = load_cached_data::<Vec<String>>(&cache_file, u64::MAX) {
            return Ok(stale);
        }
    } else {
        save_cached_data(&cache_file, result.clone());
    }

    Ok(result)
}

fn version_cmp(a: &str, b: &str) -> std::cmp::Ordering {
    let parse = |s: &str| -> Vec<u32> {
        s.split(|c: char| c == '.' || c == '_' || c == '-')
            .filter_map(|p| p.parse::<u32>().ok())
            .collect()
    };
    parse(a).cmp(&parse(b))
}