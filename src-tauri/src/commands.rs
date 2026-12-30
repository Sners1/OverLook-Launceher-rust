use tauri::command;

#[command]
pub fn quit_app(app: tauri::AppHandle) {
    app.exit(0);
}

#[command]
pub fn hide_window(window: tauri::Window) {
    let _ = window.hide();
}