#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    Manager, State,
};

type Result<T> = std::result::Result<T, String>;
fn msg(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[derive(Default, Serialize, Deserialize, Clone)]
#[serde(default)]
struct Preferences {
    input: Option<PathBuf>,
    output: Option<PathBuf>,
}

struct Studio {
    config: PathBuf,
    prefs: Mutex<Preferences>,
    files: Mutex<Vec<PathBuf>>,
    batch_output: Mutex<Option<PathBuf>>,
    marks: Mutex<Vec<PathBuf>>,
    retry: Mutex<Option<services::Retry>>,
}
impl Studio {
    fn remember(&self, dir: &Path, output: bool) -> Result<()> {
        let mut prefs = self.prefs.lock().unwrap();
        let mut next = prefs.clone();
        if output {
            next.output = Some(dir.into())
        } else {
            next.input = Some(dir.into())
        }
        fs::create_dir_all(self.config.parent().unwrap()).map_err(msg)?;
        let tmp = self.config.with_extension("tmp");
        fs::write(&tmp, toml::to_string(&next).map_err(msg)?).map_err(msg)?;
        fs::rename(tmp, &self.config).map_err(msg)?;
        *prefs = next;
        Ok(())
    }
}

#[tauri::command]
fn folders(state: State<Studio>) -> Preferences {
    state.prefs.lock().unwrap().clone()
}

#[derive(Serialize)]
struct Source {
    id: usize,
    name: String,
    size: u64,
    folder: String,
}

#[tauri::command]
async fn choose_directory(
    state: State<'_, Studio>,
    output: bool,
    remaining: usize,
    recursive: Option<bool>,
) -> Result<Option<(PathBuf, Vec<Source>)>> {
    let prefs = state.prefs.lock().unwrap().clone();
    let start = if output { prefs.output } else { prefs.input };
    let mut dialog = rfd::AsyncFileDialog::new().set_title(if output {
        "Save watermarked files to"
    } else {
        "Select photo folder"
    });
    if let Some(path) = start.filter(|p| p.is_dir()) {
        dialog = dialog.set_directory(path);
    }
    #[cfg(debug_assertions)]
    let test = smoke::active();
    #[cfg(not(debug_assertions))]
    let test = false;
    let path = if test {
        state
            .config
            .parent()
            .unwrap()
            .join(if output { "out" } else { "in" })
    } else {
        let Some(selected) = dialog.pick_folder().await else {
            return Ok(None);
        };
        selected.path().to_owned()
    };
    let mut sources = Vec::new();
    if !output {
        let mut paths = vec![];
        for file in jobs::candidates(&path, false, recursive.unwrap_or(false))? {
            if paths.len() >= remaining {
                return Err(format!("Folder exceeds the remaining {remaining} slots. Clear sources or select fewer photos."));
            }
            let size = file.metadata().map_err(msg)?.len();
            paths.push((file, size));
        }
        if paths.is_empty() {
            return Err("No JPEG, PNG or WebP photos in this folder.".into());
        }
        paths.sort();
        let mut files = state.files.lock().unwrap();
        for (file, size) in paths {
            sources.push(Source {
                id: files.len(),
                name: file.file_name().unwrap().to_string_lossy().into_owned(),
                size,
                folder: file
                    .parent()
                    .unwrap()
                    .strip_prefix(&path)
                    .map_err(msg)?
                    .to_string_lossy()
                    .replace('\\', "/"),
            });
            files.push(file);
        }
    }
    state.remember(&path, output)?;
    Ok(Some((path, sources)))
}

#[tauri::command]
async fn read_photo(state: State<'_, Studio>, id: usize) -> Result<Response> {
    let file = state
        .files
        .lock()
        .unwrap()
        .get(id)
        .cloned()
        .ok_or("Unknown photo")?;
    if !fs::symlink_metadata(&file).map_err(msg)?.is_file() {
        return Err("Source changed".into());
    }
    Ok(Response::new(fs::read(file).map_err(msg)?))
}

fn save(dir: &Path, name: &str, data: &[u8]) -> Result<String> {
    if name.contains(['/', '\\', ':', '\0'])
        || name.chars().any(char::is_control)
        || data.is_empty()
    {
        return Err("Invalid filename or empty output".into());
    }
    let (stem, ext) = name.rsplit_once('.').ok_or("Missing extension")?;
    if stem.trim_matches([' ', '.']).is_empty()
        || !matches!(ext, "jpg" | "jpeg" | "png" | "webp" | "mp4" | "webm")
    {
        return Err("Unsupported output filename".into());
    }
    for i in 1..=100_000 {
        let candidate = if i == 1 {
            name.to_owned()
        } else {
            format!("{stem} ({i}).{ext}")
        };
        let path = dir.join(&candidate);
        let mut f = match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
        {
            Ok(f) => f,
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(msg(e)),
        };
        if let Err(e) = f.write_all(data).and_then(|_| f.flush()) {
            drop(f);
            let _ = fs::remove_file(path);
            return Err(msg(e));
        }
        return Ok(candidate);
    }
    Err("Too many duplicate names".into())
}

fn encode(pixels: &[u8], width: u32, height: u32, quality: u8, jpeg: bool) -> Result<Vec<u8>> {
    let count = u64::from(width) * u64::from(height);
    if !(1..=40_000_000).contains(&count) || pixels.len() != count as usize * 4 {
        return Err("Invalid image size".into());
    }
    let mut out = Vec::new();
    if jpeg {
        let rgb: Vec<_> = pixels
            .chunks_exact(4)
            .flat_map(|p| p[..3].iter().copied())
            .collect();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, quality.clamp(1, 100))
            .encode(&rgb, width, height, image::ExtendedColorType::Rgb8)
            .map_err(msg)?;
    } else {
        use image::ImageEncoder;
        image::codecs::png::PngEncoder::new(&mut out)
            .write_image(pixels, width, height, image::ExtendedColorType::Rgba8)
            .map_err(msg)?;
    }
    Ok(out)
}

// Only open a destination already selected through a native picker.
#[tauri::command]
fn open_output(state: State<'_, Studio>, batch: bool, expected: String) -> Result<()> {
    let folder = if batch {
        state.batch_output.lock().unwrap().clone()
    } else {
        state.prefs.lock().unwrap().output.clone()
    }
    .ok_or("No output folder")?;
    if !folder.is_absolute() || !folder.is_dir() || folder != Path::new(&expected) {
        return Err("Output folder changed or unavailable".into());
    }
    #[cfg(windows)]
    let opener = "explorer.exe";
    #[cfg(target_os = "macos")]
    let opener = "open";
    #[cfg(not(any(windows, target_os = "macos")))]
    let opener = "xdg-open";
    std::process::Command::new(opener)
        .arg(folder)
        .spawn()
        .map_err(msg)?;
    Ok(())
}

// Binary IPC: UTF-8 file name terminated by NUL followed by encoded data or RGBA.
#[tauri::command]
async fn write_output(state: State<'_, Studio>, request: Request<'_>) -> Result<String> {
    let dir = state
        .prefs
        .lock()
        .unwrap()
        .output
        .clone()
        .ok_or("Select an output folder")?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected binary output".into());
    };
    let split = bytes
        .iter()
        .position(|b| *b == 0)
        .ok_or("Missing filename")?;
    let path = Path::new(std::str::from_utf8(&bytes[..split]).map_err(msg)?);
    let dir = jobs::subfolder(&dir, path.parent().ok_or("Missing directory")?)?;
    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("Invalid name")?;
    let data = &bytes[split + 1..];
    if request.headers().contains_key("x-width") {
        let number = |key: &str| {
            request
                .headers()
                .get(key)
                .and_then(|h| h.to_str().ok())
                .and_then(|s| s.parse::<u32>().ok())
                .ok_or("Invalid dimensions")
        };
        let encoded = encode(
            data,
            number("x-width")?,
            number("x-height")?,
            number("x-quality")?.min(100) as u8,
            name.ends_with(".jpg"),
        )?;
        save(&dir, name, &encoded)
    } else {
        save(&dir, name, data)
    }
}

mod jobs;
mod services;
#[cfg(debug_assertions)]
mod smoke;

fn main() {
    // Configure WebView2 before Tauri starts any runtime threads.
    if let Some(root) = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(Path::to_owned))
    {
        if root.join("portable.flag").is_file() {
            std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", root.join("data/WebView2"));
        }
    }
    tauri::Builder::default()
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if let Some(job) = window.try_state::<std::sync::Arc<jobs::Job>>() {
                    if job.status.lock().unwrap().running {
                        api.prevent_close();
                        if let Some(view) = window.get_webview_window("main") {
                            let _ = view.eval("document.getElementById('jobs')?.click()");
                        }
                    }
                }
            }
        })
        .on_page_load(|view, event| {
            #[cfg(debug_assertions)]
            if smoke::active() && event.event() == tauri::webview::PageLoadEvent::Finished {
                view.eval(include_str!("smoke.js")).unwrap();
            }
            #[cfg(not(debug_assertions))]
            let _ = (view, event);
        })
        .setup(|app| {
            let root = std::env::current_exe()?.parent().unwrap().to_owned();
            let config = if root.join("portable.flag").is_file() {
                root.join("data/settings.toml")
            } else {
                app.path().app_config_dir()?.join("settings.toml")
            };
            app.manage(std::sync::Arc::new(jobs::Job::default()));
            #[cfg(debug_assertions)]
            let config = if smoke::active() {
                smoke::setup(app.handle().clone())
            } else {
                config
            };
            let prefs = fs::read_to_string(&config)
                .ok()
                .and_then(|s| toml::from_str(&s).ok())
                .unwrap_or_default();
            app.manage(Studio {
                config,
                prefs: Mutex::new(prefs),
                files: Mutex::default(),
                batch_output: Mutex::default(),
                marks: Mutex::default(),
                retry: Mutex::default(),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            folders,
            choose_directory,
            read_photo,
            write_output,
            open_output,
            services::library,
            services::start_job,
            services::pick_marks,
            services::job_status
        ])
        .run(tauri::generate_context!())
        .expect("Cannot start NDT Watermark Studio");
}
