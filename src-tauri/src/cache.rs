use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use serde::{Serialize, Deserialize};

#[derive(Serialize, Deserialize)]
struct CacheEntry<T> {
    timestamp: u64,
    data: T,
}

fn get_cache_dir() -> PathBuf {
    let mut path = std::env::temp_dir();
    path.push("overlook_launcher_cache");
    if !path.exists() {
        let _ = fs::create_dir_all(&path);
    }
    path
}

pub fn load_cached_data<T: Serialize + for<'de> Deserialize<'de>>(filename: &str, ttl_secs: u64) -> Option<T> {
    let dir = get_cache_dir();
    let file_path = dir.join(filename);

    if !file_path.exists() {
        return None;
    }

    match fs::read_to_string(&file_path) {
        Ok(content) => {
            if let Ok(entry) = serde_json::from_str::<CacheEntry<T>>(&content) {
                let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs();
                if now - entry.timestamp < ttl_secs {
                    return Some(entry.data);
                }
            }
            None
        }
        Err(_) => None
    }
}

pub fn save_cached_data<T: Serialize>(filename: &str, data: T) {
    let dir = get_cache_dir();
    let file_path = dir.join(filename);
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs();
    let entry = CacheEntry { timestamp: now, data };

    if let Ok(json) = serde_json::to_string(&entry) {
        let _ = fs::write(file_path, json);
    }
}