#[path = "../jobs.rs"]
mod jobs;
use std::{collections::HashMap, fs, path::PathBuf, time::Duration};
fn main() -> Result<(), String> {
    let args: Vec<_> = std::env::args().skip(1).collect();
    if args.len() < 3 || args.contains(&"--help".into()) {
        println!("ndt INPUT OUTPUT LOGO.png [--logo OTHER.png] [--watch] [--recursive] [--pattern TEMPLATE] [--video] [--full] [--config job.toml]\nPhotos: JPEG, PNG, WebP. Videos require FFmpeg 8+ alongside ndt.exe. Ctrl+C stops the watcher.");
        return Ok(());
    }
    let [input, out, logo] =
        [0, 1, 2].map(|i| PathBuf::from(&args[i]).canonicalize().map_err(jobs::err));
    let (input, out, logo) = (input?, out?, logo?);
    let mut logos = vec![logo];
    for (i, s) in args.iter().enumerate() {
        if s == "--logo" {
            logos.push(
                PathBuf::from(args.get(i + 1).ok_or("Missing logo")?)
                    .canonicalize()
                    .map_err(jobs::err)?,
            );
        }
    }
    let mut opts: jobs::Options = if let Some(i) = args.iter().position(|s| s == "--config") {
        toml::from_str(
            &fs::read_to_string(args.get(i + 1).ok_or("Missing job.toml")?).map_err(jobs::err)?,
        )
        .map_err(jobs::err)?
    } else {
        Default::default()
    };
    opts.video |= args.contains(&"--video".into());
    opts.recursive |= args.contains(&"--recursive".into());
    if let Some(i) = args.iter().position(|s| s == "--pattern") {
        opts.pattern = args.get(i + 1).ok_or("Missing pattern")?.clone();
    }
    opts.full |= args.contains(&"--full".into());
    let watch = args.contains(&"--watch".into());
    if watch {
        opts.resume = true;
    }
    let mut known = HashMap::new();
    let mut previous = HashMap::new();
    loop {
        let mut ready = vec![];
        if watch {
            let mut current = HashMap::new();
            for p in jobs::candidates(&input, opts.video, opts.recursive)? {
                if logos.contains(&p) {
                    continue;
                }
                let m = p.metadata().map_err(jobs::err)?;
                let key = (m.len(), m.modified().map_err(jobs::err)?);
                if previous.get(&p) == Some(&key) && known.get(&p) != Some(&key) {
                    ready.push(p.clone());
                }
                current.insert(p, key);
            }
            known.retain(|path, _| current.contains_key(path));
            previous = current;
        }
        if !watch || !ready.is_empty() {
            let start = std::time::Instant::now();
            let status = jobs::run(
                &input,
                &out,
                &logos,
                &out.join(".ndt-jobs.sqlite"),
                &opts,
                &jobs::Job::default(),
                watch.then_some(ready.as_slice()),
            )?;
            println!("{status:?} in {:?}", start.elapsed());
            if !watch {
                return if status.errors.is_empty() {
                    Ok(())
                } else {
                    Err("Some exports failed".into())
                };
            }
            for p in ready {
                known.insert(p.clone(), previous[&p]);
            }
        }
        std::thread::sleep(Duration::from_secs(3));
    }
}
