use std::fs;
use std::path::{Component, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};

static WATCHER_RUNNING: AtomicBool = AtomicBool::new(false);

fn get_bibles_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let docs = app.path().document_dir().map_err(|e| e.to_string())?;
    let dir = docs.join("KestGrid").join("Bibles");
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    Ok(dir)
}

#[tauri::command]
fn list_bible_files(app: AppHandle) -> Result<Vec<String>, String> {
    let dir = get_bibles_dir(&app)?;
    let mut files = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        if path.is_file() {
            if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                let lower = ext.to_lowercase();
                if lower == "xml" || lower == "json" {
                    if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                        files.push(name.to_string());
                    }
                }
            }
        }
    }
    files.sort();
    Ok(files)
}

#[tauri::command]
fn read_bible_file(app: AppHandle, filename: String) -> Result<String, String> {
    // Reject path traversal
    let rel = PathBuf::from(&filename);
    if rel.components().count() != 1 || !matches!(rel.components().next(), Some(Component::Normal(_))) {
        return Err("Invalid filename.".to_string());
    }
    let path = get_bibles_dir(&app)?.join(rel);
    fs::read_to_string(path).map_err(|e| e.to_string())
}

#[tauri::command]
fn open_bibles_folder(app: AppHandle) -> Result<String, String> {
    let dir = get_bibles_dir(&app)?;
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer")
            .arg(&dir)
            .spawn();
    }
    Ok(dir.to_string_lossy().to_string())
}

fn start_monitor_watcher(app: AppHandle) {
    if WATCHER_RUNNING.swap(true, Ordering::SeqCst) {
        return; // Already watching
    }

    std::thread::spawn(move || {
        loop {
            std::thread::sleep(std::time::Duration::from_secs(1));

            let Some(win) = app.get_webview_window("projector") else {
                break; // Projector was closed manually
            };

            let connected_count = app
                .available_monitors()
                .map(|m| m.len())
                .unwrap_or(0);

            if connected_count < 2 {
                let _ = win.set_fullscreen(false);
                let _ = win.close();
                let _ = app.emit("projector-disconnected", ());
                break;
            }
        }
        WATCHER_RUNNING.store(false, Ordering::SeqCst);
    });
}

#[tauri::command]
async fn open_projector(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("projector") {
        let _ = win.show();
        let _ = win.set_fullscreen(true);
        let _ = win.set_always_on_top(true);
        return Ok(());
    }

    let mut monitors = app.available_monitors().map_err(|e| e.to_string())?;

    // If Windows is in Duplicate mode, force Extend automatically
    #[cfg(target_os = "windows")]
    if monitors.len() < 2 {
        let _ = std::process::Command::new("DisplaySwitch.exe")
            .arg("/extend")
            .status();
        std::thread::sleep(std::time::Duration::from_millis(1200));
        monitors = app.available_monitors().map_err(|e| e.to_string())?;
    }

    let primary_name = app
        .primary_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().map(|n| n.to_string()));

    let target = monitors
        .iter()
        .find(|m| {
            let name = m.name().map(|n| n.to_string());
            primary_name.is_some() && name != primary_name
        })
        .or_else(|| monitors.get(1));

    let win = WebviewWindowBuilder::new(
        &app,
        "projector",
        WebviewUrl::App("projector.html".into()),
    )
    .title("KestGrid — Live Output")
    .decorations(false)
    .shadow(false)
    .resizable(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .focused(false)
    .visible(false)
    .build()
    .map_err(|e| e.to_string())?;

    if let Some(mon) = target {
        let pos = mon.position();
        let size = mon.size();

        win.set_position(PhysicalPosition::new(pos.x, pos.y))
            .map_err(|e| e.to_string())?;
        let _ = win.set_size(PhysicalSize::new(size.width, size.height));
        win.show().map_err(|e| e.to_string())?;
        let _ = win.set_fullscreen(true);
        let _ = win.set_always_on_top(true);

        // Auto-close projector if HDMI / TV is disconnected
        start_monitor_watcher(app.clone());
    } else {
        let _ = win.set_size(PhysicalSize::new(1280, 720));
        win.show().map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[tauri::command]
fn close_projector(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("projector") {
        let _ = win.set_fullscreen(false);
        win.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            open_projector,
            close_projector,
            list_bible_files,
            read_bible_file,
            open_bibles_folder
        ])
        .run(tauri::generate_context!())
        .expect("error while running KestGrid");
}