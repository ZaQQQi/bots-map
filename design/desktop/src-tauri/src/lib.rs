pub mod gitops;
pub mod nodeops;
pub mod pin;
pub mod project;

pub mod commands;

use commands::AppState;
use std::sync::Mutex;

pub fn run() {
    tauri::Builder::default()
        .manage(AppState { unlocked: Mutex::new(false), busy: Mutex::new(()) })
        .invoke_handler(tauri::generate_handler![
            commands::pin_status,
            commands::pin_setup,
            commands::pin_unlock,
            commands::pin_change,
            commands::pin_lock,
            commands::read_project_data,
            commands::save_notes_and_publish,
            commands::refresh_from_git,
        ])
        .run(tauri::generate_context!())
        .expect("не удалось запустить приложение");
}
