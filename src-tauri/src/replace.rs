use serde::{Serialize, Deserialize};
use std::fs;
use std::path::PathBuf;
use regex::Regex;

use crate::config::get_launcher_dir;
use crate::logs::launcher_log;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ReplaceRule {
    pub name: String,
    pub pattern: String,
    #[serde(default)]
    pub requirement_list: Vec<String>,
    #[serde(default)]
    pub main_class: Option<String>,
    #[serde(default)]
    pub args: Vec<String>,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct ReplaceFile {
    pub version: u32,
    pub rules: Vec<ReplaceRule>,
}

const DEFAULT_REPLACE_JSON: &str = r#"{
  "version": 1,
  "rules": [
    {
      "name": "com.example:custom-auth:1.0",
      "pattern": "com.mojang:authlib:.*",
      "requirement_list": [],
      "main_class": null,
      "args": []
    }
  ]
}"#;

fn get_replace_path() -> PathBuf {
    get_launcher_dir().join("replace.json")
}

fn ensure_replace_file() -> Result<(), String> {
    let path = get_replace_path();
    if !path.exists() {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        fs::write(&path, DEFAULT_REPLACE_JSON).map_err(|e| e.to_string())?;
        launcher_log(&format!("[REPLACE] Создан дефолтный replace.json по пути {:?}", path));
    }
    Ok(())
}

pub fn get_replace_rules() -> Vec<ReplaceRule> {
    let _ = ensure_replace_file();
    let path = get_replace_path();
    let content = match fs::read_to_string(&path) {
        Ok(c) => c,
        Err(e) => {
            launcher_log(&format!("[REPLACE] Не удалось прочитать replace.json: {}", e));
            return vec![];
        }
    };
    match serde_json::from_str::<ReplaceFile>(&content) {
        Ok(f) => f.rules,
        Err(e) => {
            launcher_log(&format!("[REPLACE] Ошибка парсинга replace.json: {}", e));
            vec![]
        }
    }
}

pub fn apply_replacements(version: &str, game_dir: &str) -> Result<String, String> {
    let rules = get_replace_rules();
    if rules.is_empty() {
        return Ok(version.to_string());
    }

    let versions_dir = PathBuf::from(game_dir).join("versions");
    let orig_json_path = versions_dir.join(version).join(format!("{}.json", version));

    if !orig_json_path.exists() {
        launcher_log(&format!("[REPLACE] Манифест {} не найден, пропускаем патч", version));
        return Ok(version.to_string());
    }

    let content = fs::read_to_string(&orig_json_path).map_err(|e| e.to_string())?;
    let mut manifest: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;

    let patched_id = format!("{}_overlook", version);
    manifest["id"] = serde_json::Value::String(patched_id.clone());
    manifest["inheritsFrom"] = serde_json::Value::String(version.to_string());

    let mut patched_libs = Vec::new();
    if let Some(libs) = manifest.get_mut("libraries").and_then(|l| l.as_array_mut()) {
        for lib in libs.iter_mut() {
            let name = lib.get("name").and_then(|n| n.as_str()).unwrap_or("").to_string();
            for rule in &rules {
                if let Ok(re) = Regex::new(&rule.pattern) {
                    if re.is_match(&name) {
                        launcher_log(&format!("[REPLACE] Замена {} -> {}", name, rule.name));
                        lib["name"] = serde_json::Value::String(rule.name.clone());
                    }
                }
            }
            patched_libs.push(lib.clone());
        }
    }
    manifest["libraries"] = serde_json::Value::Array(patched_libs);

    if let Some(main_class_rule) = rules.iter().find(|r| r.main_class.is_some()) {
        manifest["mainClass"] = serde_json::Value::String(main_class_rule.main_class.clone().unwrap());
        launcher_log(&format!("[REPLACE] mainClass -> {}", main_class_rule.main_class.clone().unwrap()));
    }

    for rule in &rules {
        if !rule.args.is_empty() {
            if let Some(args) = manifest.get_mut("arguments").and_then(|a| a.get_mut("game")).and_then(|g| g.as_array_mut()) {
                for arg in &rule.args {
                    args.push(serde_json::Value::String(arg.clone()));
                }
            } else if let Some(mc_args) = manifest.get_mut("minecraftArguments").and_then(|m| m.as_str()) {
                let mut new_args = mc_args.to_string();
                for arg in &rule.args {
                    new_args.push(' ');
                    new_args.push_str(arg);
                }
                manifest["minecraftArguments"] = serde_json::Value::String(new_args);
            }
        }
    }

    let patched_dir = versions_dir.join(&patched_id);
    fs::create_dir_all(&patched_dir).map_err(|e| e.to_string())?;
    let patched_json_path = patched_dir.join(format!("{}.json", patched_id));
    fs::write(&patched_json_path, serde_json::to_string_pretty(&manifest).unwrap()).map_err(|e| e.to_string())?;

    let orig_jar = versions_dir.join(version).join(format!("{}.jar", version));
    let patched_jar = patched_dir.join(format!("{}.jar", patched_id));
    if orig_jar.exists() && !patched_jar.exists() {
        let _ = fs::copy(&orig_jar, &patched_jar);
    }

    launcher_log(&format!("[REPLACE] Создана пропатченная версия: {}", patched_id));
    Ok(patched_id)
}