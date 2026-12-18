use super::*;
use crate::jobs::{Job, Options, Progress};
use rusqlite::{params, Connection};
use std::sync::{atomic::Ordering, Arc};

#[tauri::command]
pub async fn library(
    state: State<'_, Studio>,
    op: String,
    key: String,
    value: String,
    ns: String,
) -> Result<serde_json::Value> {
    let parent = state.config.parent().unwrap();
    fs::create_dir_all(parent).map_err(msg)?;
    let db = Connection::open(parent.join("studio.sqlite")).map_err(msg)?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS library(ns TEXT,k TEXT,v TEXT,PRIMARY KEY(ns,k))")
        .map_err(msg)?;
    match op.as_str() {
        "list" => {
            let mut query = db
                .prepare("SELECT k FROM library WHERE ns=?1 ORDER BY k")
                .map_err(msg)?;
            let keys = query
                .query_map([ns], |r| r.get::<_, String>(0))
                .map_err(msg)?
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(msg)?;
            Ok(serde_json::json!(keys))
        }
        "get" => db
            .query_row(
                "SELECT v FROM library WHERE ns=?1 AND k=?2",
                params![ns, key],
                |r| r.get::<_, String>(0),
            )
            .map(serde_json::Value::String)
            .map_err(msg),
        "delete" => db
            .execute("DELETE FROM library WHERE ns=?1 AND k=?2", params![ns, key])
            .map(|_| serde_json::Value::Null)
            .map_err(msg),
        "save" => db
            .execute(
                "INSERT OR REPLACE INTO library VALUES(?,?,?)",
                params![ns, key, value],
            )
            .map(|_| serde_json::Value::Null)
            .map_err(msg),
        _ => Err("Unknown operation".into()),
    }
}
#[tauri::command]
pub fn job_status(job: State<Arc<Job>>, action: String) -> Progress {
    match action.as_str() {
        "stop" => job.stop.store(true, Ordering::Relaxed),
        "pause" => job.pause.store(true, Ordering::Relaxed),
        "resume" => job.pause.store(false, Ordering::Relaxed),
        _ => {}
    }
    let result = job.status.lock().unwrap().clone();
    result
}
async fn select_marks() -> Result<Vec<PathBuf>> {
    let paths = rfd::AsyncFileDialog::new()
        .set_title("Watermark PNG · 1–16")
        .add_filter("PNG", &["png"])
        .pick_files()
        .await
        .ok_or("Canceled")?;
    if paths.len() > 16 {
        return Err("16 PNG limit".into());
    }
    Ok(paths.iter().map(|f| f.path().to_owned()).collect())
}
#[tauri::command]
pub async fn pick_marks(state: State<'_, Studio>) -> Result<Vec<String>> {
    let files = select_marks().await?;
    let names = files
        .iter()
        .map(|p| {
            p.file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned()
        })
        .collect();
    *state.marks.lock().unwrap() = files;
    Ok(names)
}
#[derive(Clone)]
pub struct Retry {
    input: PathBuf,
    out: PathBuf,
    logos: Vec<PathBuf>,
    opts: Options,
    only: Option<Vec<PathBuf>>,
}
#[tauri::command]
pub async fn start_job(
    retry: Option<bool>,
    job: State<'_, Arc<Job>>,
    state: State<'_, Studio>,
    opts: Options,
) -> Result<(Progress, String)> {
    let mut spec = if retry.unwrap_or(false) {
        state
            .retry
            .lock()
            .unwrap()
            .clone()
            .ok_or("No failed files")?
    } else {
        let input = rfd::AsyncFileDialog::new()
            .set_title("1 / 3 · Source folder")
            .pick_folder()
            .await
            .ok_or("Canceled")?;
        let out = rfd::AsyncFileDialog::new()
            .set_title("2 / 3 · Output folder")
            .pick_folder()
            .await
            .ok_or("Canceled")?;
        let logos = if opts.tracks.is_empty() {
            select_marks().await?
        } else {
            let marks = state.marks.lock().unwrap().clone();
            if marks.len() != opts.tracks.len() {
                return Err("Select logos again".into());
            }
            marks
        };
        Retry {
            input: input.path().to_owned(),
            out: out.path().to_owned(),
            logos,
            opts,
            only: None,
        }
    };
    let folder = state.config.parent().unwrap();
    fs::create_dir_all(folder).map_err(msg)?;
    let db = folder.join("studio.sqlite");
    let worker = job.inner().clone();
    {
        let mut s = worker.status.lock().unwrap();
        if s.running {
            return Err("Already running".into());
        }
        *s = Progress {
            running: true,
            ..Default::default()
        };
    }
    worker.stop.store(false, Ordering::Relaxed);
    worker.pause.store(false, Ordering::Relaxed);
    let destination = spec.out.clone();
    let work = spec.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        jobs::run(
            &work.input,
            &work.out,
            &work.logos,
            &db,
            &work.opts,
            &worker,
            work.only.as_deref(),
        )
    })
    .await;
    job.status.lock().unwrap().running = false;
    let progress = result.map_err(msg)??;
    spec.only = Some(progress.failed.clone());
    *state.retry.lock().unwrap() = (!progress.failed.is_empty()).then_some(spec);
    let path = destination.to_string_lossy().into_owned();
    *state.batch_output.lock().unwrap() = Some(destination);
    Ok((progress, path))
}
