use crate::show_main_window;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, Emitter, Manager,
};

fn request_close<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        if let Err(error) = show_main_window(&window) {
            eprintln!("Не удалось показать главное окно: {error}");
            return;
        }
        if let Err(error) = window.emit("close-requested", ()) {
            eprintln!("Не удалось показать диалог закрытия: {error}");
        }
    }
}

pub fn create_tray<R: tauri::Runtime>(app: &mut App<R>) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Открыть", true, None::<&str>)?;
    let exit = MenuItem::with_id(app, "exit", "Выход", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &exit])?;
    let icon = app
        .default_window_icon()
        .cloned()
        .ok_or_else(|| tauri::Error::AssetNotFound("иконка главного окна".into()))?;

    TrayIconBuilder::with_id("main-tray")
        .icon(icon)
        .tooltip("Карта ботов")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => {
                if let Some(window) = app.get_webview_window("main") {
                    if let Err(error) = show_main_window(&window) {
                        eprintln!("Не удалось открыть главное окно: {error}");
                    }
                }
            }
            "exit" => request_close(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                if let Some(window) = tray.app_handle().get_webview_window("main") {
                    if let Err(error) = show_main_window(&window) {
                        eprintln!("Не удалось открыть главное окно: {error}");
                    }
                }
            }
        })
        .build(app)?;

    Ok(())
}
