use std::path::PathBuf;
use std::process::Command;
use std::fs;
use std::io::Read;
use sha2::{Sha512, Digest as Sha2Digest};
use ico::{IconDir, IconImage, ResourceType};

use crate::config::get_logs_dir;



pub fn sanitize_instance_id(name: &str) -> String {
    let mut sanitized = String::new();
    let mut last_was_underscore = false;
    for c in name.chars() {
        if c.is_ascii_alphanumeric() {
            sanitized.push(c.to_ascii_lowercase());
            last_was_underscore = false;
        } else if c == ' ' || c == '_' || c == '-' {
            if !last_was_underscore && !sanitized.is_empty() {
                sanitized.push('_');
                last_was_underscore = true;
            }
        }
    }
    let mut result = sanitized.trim_matches('_').to_string();
    if result.is_empty() {
        result = "modpack".to_string();
    }
    result
}

pub fn compute_sha512(file_path: &PathBuf) -> Result<String, String> {
    let mut file = fs::File::open(file_path).map_err(|e| e.to_string())?;
    let mut hasher = Sha512::new();
    let mut buffer = [0; 8192];
    loop {
        let count = file.read(&mut buffer).map_err(|e| e.to_string())?;
        if count == 0 { break; }
        hasher.update(&buffer[..count]);
    }
    Ok(hex::encode(hasher.finalize()))
}

pub fn png_to_ico(png_path: &str, ico_path: &str) -> Result<(), String> {
    let image = image::open(png_path).map_err(|e| e.to_string())?;
    let image = image.to_rgba8();
    let (width, height) = image.dimensions();

    let mut icon_dir = IconDir::new(ResourceType::Icon);
    let icon_image = IconImage::from_rgba_data(width, height, image.into_raw());
    icon_dir.add_entry(ico::IconDirEntry::encode(&icon_image).map_err(|e| e.to_string())?);

    let file = fs::File::create(ico_path).map_err(|e| e.to_string())?;
    icon_dir.write(file).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn is_pid_alive(pid: u32) -> bool {
    let mut cmd = Command::new("tasklist");
    cmd.args(["/FI", &format!("PID eq {}", pid), "/NH", "/FO", "CSV"]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    match cmd.output() {
        Ok(out) => {
            let s = String::from_utf8_lossy(&out.stdout);
            s.contains(&format!(",\"{}\",", pid))
        }
        Err(_) => false,
    }
}

pub fn write_crash_log(source: &str, error: &str) {
    let log_dir = get_logs_dir();
    let timestamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_secs();
    let file_path = log_dir.join(format!("crash_{}_{}.log", source, timestamp));
    let _ = fs::write(file_path, error);
}

pub fn http_client() -> reqwest::Client {
    reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(60))
        .user_agent("OverlookLauncher/1.0")
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
}
