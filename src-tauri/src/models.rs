use serde::{Serialize, Deserialize};

#[derive(Serialize, Deserialize, Clone)]
pub struct Instance {
    pub id: String,
    pub name: String,
    pub version: String,
    pub loader: String,
    #[serde(default)]
    pub loader_version: String,
    pub icon: String,
    pub ram: u32,
    pub java_path: String,
    pub group: String,
    #[serde(default)]
    pub gc: String,
    #[serde(default)]
    pub jvm_args: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub favorite: bool,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub sort_order: i64,
    #[serde(default)]
    pub wallpaper_preset: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Account {
    pub id: String,
    pub name: String,
    pub r#type: String,
    #[serde(default)]
    pub access_token: Option<String>,
}

#[derive(Serialize, Deserialize)]
pub struct ModUpdateInfo {
    pub has_update: bool,
    pub is_compatible: bool,
    pub download_url: Option<String>,
    pub new_filename: Option<String>,
}

#[derive(Serialize, Clone)]
pub struct ModpackProgress {
    pub phase: String,
    pub percent: f64,
    pub category_percent: f64,
    pub current: usize,
    pub total: usize,
    pub current_file: String,
    pub speed_bps: f64,
    pub message: String,
}

#[derive(Serialize)]
pub struct DuplicateInfo {
    pub filename: String,
    pub similar: Vec<String>,
}

#[derive(Serialize)]
pub struct MemoryInfo {
    pub total_ram_mb: u64,
    pub available_ram_mb: u64,
    pub arch: String,
    pub safe_max_mb: u64,
    pub recommended_mb: u64,
    pub min_mb: u64,
    pub warning: String,
}

#[derive(Serialize)]
pub struct ModConflict {
    pub mod_id: String,
    pub files: Vec<String>,
    pub kind: String,
    pub detail: String,
}

#[derive(Serialize, Clone)]
pub struct ActiveLaunch {
    pub launch_id: String,
    pub instance_id: Option<String>,
    pub pid: Option<u32>,
    pub version: Option<String>,
    pub running: bool,
    pub exit_code: Option<i32>,
}

#[derive(Serialize, Clone)]
pub struct JvmArgIssue {
    pub arg: String,
    pub message: String,
    pub severity: String,
}

#[derive(Serialize)]
pub struct DependencyInfo {
    pub project_id: String,
    pub title: String,
}

#[derive(Serialize)]
pub struct MissingGameFile {
    pub path: String,
    pub url: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct IntegrityFileIssue {
    pub path: String,
    pub url: String,
    pub kind: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct IntegrityReport {
    pub ok: bool,
    pub missing_files: Vec<IntegrityFileIssue>,
    pub corrupted_files: Vec<IntegrityFileIssue>,
    pub total_checked: usize,
}

#[derive(Serialize, Clone)]
pub struct PreflightCheck {
    pub id: String,
    pub label: String,
    pub status: String,
    pub detail: String,
}

#[derive(Serialize, Clone)]
pub struct PreflightReport {
    pub checks: Vec<PreflightCheck>,
    pub can_launch: bool,
}

#[derive(Serialize)]
pub struct MissingModDependency {
    pub mod_id: String,
    pub required_by: String,
}


#[derive(Serialize, Clone)]
pub struct ModVersionInfo {
    pub id: String,
    pub version_number: String,
    pub name: String,
    pub game_versions: Vec<String>,
    pub loaders: Vec<String>,
    pub date_published: String,
}


#[derive(Serialize, Clone)]
pub struct ModGraphNode {
    pub id: String,
    pub name: String,
    pub filename: String,
    pub loader: String,
}

#[derive(Serialize, Clone)]
pub struct ModGraphEdge {
    pub from: String,
    pub to: String,
    pub kind: String,
}

#[derive(Serialize, Clone)]
pub struct ModGraph {
    pub nodes: Vec<ModGraphNode>,
    pub edges: Vec<ModGraphEdge>,
}

#[derive(Serialize, Clone)]
pub struct ModAlternative {
    pub title: String,
    pub query: String,
    pub reason: String,
}
