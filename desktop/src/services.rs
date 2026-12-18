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
#[tauri::command]
pub async fn start_job(
    job: State<'_, Arc<Job>>,
    state: State<'_, Studio>,
    opts: Options,
) -> Result<Progress> {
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
    let logo = rfd::AsyncFileDialog::new()
        .set_title("3 / 3 · Watermark PNG")
        .add_filter("PNG", &["png"])
        .pick_file()
        .await
        .ok_or("Canceled")?;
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
    let result = tauri::async_runtime::spawn_blocking(move || {
        jobs::run(
            input.path(),
            out.path(),
            logo.path(),
            &db,
            &opts,
            &worker,
            None,
        )
    })
    .await;
    job.status.lock().unwrap().running = false;
    result.map_err(msg)?
}
