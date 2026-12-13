pub mod gitops;
pub mod nodeops;
pub mod pin;
pub mod project;
mod tray;

pub mod commands;

use commands::AppState;
use std::sync::Mutex;
use tauri::{Emitter, Manager, WebviewWindow, WindowEvent};
use tauri_plugin_window_state::{StateFlags, WindowExt};

pub(crate) const WINDOW_STATE_FLAGS: StateFlags = StateFlags::SIZE
    .union(StateFlags::POSITION)
    .union(StateFlags::MAXIMIZED);

fn intersects_available_monitor<R: tauri::Runtime>(
    window: &WebviewWindow<R>,
) -> tauri::Result<bool> {
    let position = window.outer_position()?;
    let size = window.outer_size()?;
    let window_left = i64::from(position.x);
    let window_top = i64::from(position.y);
    let window_right = window_left + i64::from(size.width);
    let window_bottom = window_top + i64::from(size.height);

    Ok(window.available_monitors()?.iter().any(|monitor| {
        let position = monitor.position();
        let size = monitor.size();
        let width = window_right.min(i64::from(position.x) + i64::from(size.width))
            - window_left.max(i64::from(position.x));
        let height = window_bottom.min(i64::from(position.y) + i64::from(size.height))
            - window_top.max(i64::from(position.y));
        width > 0 && height > 0
    }))
}

pub(crate) fn show_main_window<R: tauri::Runtime>(
    window: &WebviewWindow<R>,
) -> tauri::Result<()> {
    window.unminimize()?;
    if !window.is_maximized()? && !intersects_available_monitor(window)? {
        window.center()?;
    }
    window.show()?;
    window.set_focus()
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                if let Err(error) = show_main_window(&window) {
                    eprintln!("Не удалось показать уже запущенное окно: {error}");
                }
            }
        }))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(WINDOW_STATE_FLAGS)
                .skip_initial_state("main")
                .build(),
        )
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    if let Err(error) = window.emit("close-requested", ()) {
                        eprintln!("Не удалось показать диалог закрытия: {error}");
                    }
                }
            }
        })
        .setup(|app| {
            let window = app.get_webview_window("main").ok_or_else(|| {
                std::io::Error::new(std::io::ErrorKind::NotFound, "main window not found")
            })?;

            tray::create_tray(app)?;

            if let Err(error) = window.restore_state(WINDOW_STATE_FLAGS) {
                eprintln!("Не удалось восстановить состояние окна: {error}");
            }

            match window.is_maximized() {
                Ok(false) => match intersects_available_monitor(&window) {
                    Ok(true) => {}
                    Ok(false) => {
                        if let Err(error) = window.center() {
                            eprintln!("Не удалось разместить окно по центру: {error}");
                        }
                    }
                    Err(error) => {
                        eprintln!("Не удалось проверить положение окна на мониторах: {error}");
                    }
                },
                Ok(true) => {}
                Err(error) => {
                    eprintln!("Не удалось определить состояние развёрнутости окна: {error}");
                }
            }

            if let Err(error) = window.show() {
                eprintln!("Не удалось показать главное окно: {error}");
            }
            if let Err(error) = window.set_focus() {
                eprintln!("Не удалось установить фокус главного окна: {error}");
            }

            Ok(())
        })
        .manage(AppState {
            unlocked: Mutex::new(false),
            busy: Mutex::new(()),
        })
        .invoke_handler(tauri::generate_handler![
            commands::pin_status,
            commands::pin_setup,
            commands::pin_unlock,
            commands::pin_change,
            commands::pin_lock,
            commands::read_project_data,
            commands::backup_git_state,
            commands::save_backup_config,
            commands::create_backup,
            commands::recover_backup_changes,
            commands::discard_backup_changes,
            commands::retry_backup_push,
            commands::read_backup_file,
            commands::window_hide_to_tray,
            commands::app_quit,
            commands::save_notes_and_publish,
            commands::refresh_from_git,
        ])
        .run(tauri::generate_context!())
        .expect("не удалось запустить приложение");
}
