use std::collections::HashMap;
use std::sync::Mutex;
use discord_rich_presence::DiscordIpcClient;

#[derive(Clone)]
pub struct LaunchSession {
    pub launch_id: String,
    pub instance_id: Option<String>,
    pub pid: Option<u32>,
    pub sidecar_pid: Option<u32>,
    pub version: Option<String>,
    pub sidecar_running: bool,
    pub exit_code: Option<i32>,
}

pub struct LaunchState {
    pub sessions: Mutex<HashMap<String, LaunchSession>>,
}

impl LaunchState {
    pub fn new() -> Self {
        Self {
            sessions: Mutex::new(HashMap::new()),
        }
    }

    pub fn insert(&self, session: LaunchSession) {
        self.sessions.lock().unwrap().insert(session.launch_id.clone(), session);
    }

    pub fn update_pid(&self, launch_id: &str, pid: u32) {
        if let Some(session) = self.sessions.lock().unwrap().get_mut(launch_id) {
            session.pid = Some(pid);
        }
    }

    pub fn update_sidecar_pid(&self, launch_id: &str, pid: u32) {
        if let Some(session) = self.sessions.lock().unwrap().get_mut(launch_id) {
            session.sidecar_pid = Some(pid);
        }
    }

    pub fn update_version(&self, launch_id: &str, version: String) {
        if let Some(session) = self.sessions.lock().unwrap().get_mut(launch_id) {
            session.version = Some(version);
        }
    }

    pub fn set_sidecar_running(&self, launch_id: &str, running: bool) {
        if let Some(session) = self.sessions.lock().unwrap().get_mut(launch_id) {
            session.sidecar_running = running;
        }
    }

    pub fn set_exit_code(&self, launch_id: &str, code: Option<i32>) {
        if let Some(session) = self.sessions.lock().unwrap().get_mut(launch_id) {
            session.exit_code = code;
        }
    }

    pub fn get(&self, launch_id: &str) -> Option<LaunchSession> {
        self.sessions.lock().unwrap().get(launch_id).cloned()
    }

    pub fn all(&self) -> Vec<LaunchSession> {
        self.sessions.lock().unwrap().values().cloned().collect()
    }

    pub fn remove(&self, launch_id: &str) -> Option<LaunchSession> {
        self.sessions.lock().unwrap().remove(launch_id)
    }
}

pub struct DiscordState(pub Mutex<Option<DiscordIpcClient>>);
