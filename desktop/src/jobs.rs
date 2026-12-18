use image::{imageops, DynamicImage, ImageDecoder, ImageReader};
use rayon::prelude::*;
use rusqlite::{Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    process::Command,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
};

pub type JobResult<T> = Result<T, String>;
pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
#[derive(Clone, Deserialize, Serialize, Debug)]
#[serde(default)]
pub struct Track {
    pub x: u32,
    pub y: u32,
    pub start: f64,
    pub end: f64,
    pub opacity: u8,
    pub width: u32,
}
impl Track {
    fn for_index(i: usize) -> Self {
        Self {
            x: if i % 2 == 0 { 97 } else { 3 },
            y: if i / 2 % 2 == 0 { 97 } else { 3 },
            ..Self::default()
        }
    }
}
impl Default for Track {
    fn default() -> Self {
        Self {
            x: 97,
            y: 97,
            start: 0.,
            end: 0.,
            opacity: 100,
            width: 0,
        }
    }
}
#[derive(Clone, Deserialize, Serialize, Debug)]
#[serde(default)]
pub struct Options {
    pub tracks: Vec<Track>,
    pub workers: usize,
    pub memory: usize,
    pub width: u32,
    pub quality: u8,
    pub video: bool,
    pub encoder: String,
    pub resume: bool,
    pub full: bool,
    pub recursive: bool,
    pub pattern: String,
}
impl Default for Options {
    fn default() -> Self {
        Self {
            tracks: vec![],
            workers: 2,
            memory: 2048,
            width: 20,
            quality: 92,
            video: false,
            encoder: "libx264".into(),
            resume: true,
            full: false,
            recursive: false,
            pattern: "{filename}_NDT".into(),
        }
    }
}
#[derive(Default, Serialize, Clone, Debug)]
pub struct Progress {
    pub total: usize,
    pub done: usize,
    pub skipped: usize,
    pub errors: Vec<String>,
    #[serde(skip)]
    pub failed: Vec<PathBuf>,
    pub running: bool,
}
#[derive(Default)]
pub struct Job {
    pub status: Mutex<Progress>,
    pub stop: AtomicBool,
    pub pause: AtomicBool,
}
fn extension(p: &Path) -> String {
    p.extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_ascii_lowercase()
}
pub fn candidates(input: &Path, video: bool, recursive: bool) -> JobResult<Vec<PathBuf>> {
    let mut files = Vec::new();
    let mut dirs = vec![input.to_owned()];
    while let Some(dir) = dirs.pop() {
        for item in fs::read_dir(dir).map_err(err)? {
            let item = item.map_err(err)?;
            if recursive && item.file_type().map_err(err)?.is_dir() && !linked(&item.path())? {
                dirs.push(item.path());
            }
            if !item.file_type().map_err(err)?.is_file() {
                continue;
            }
            let p = item.path();
            let accepted = if video {
                matches!(
                    extension(&p).as_str(),
                    "mp4" | "webm" | "mov" | "mkv" | "m4v"
                )
            } else {
                matches!(extension(&p).as_str(), "jpg" | "jpeg" | "png" | "webp")
            };
            if accepted {
                files.push(p);
                if files.len() > 10000 {
                    return Err("More than 10,000 files".into());
                }
            }
        }
    }
    files.sort();
    Ok(files)
}
fn linked(path: &Path) -> JobResult<bool> {
    let info = fs::symlink_metadata(path).map_err(err)?;
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        Ok(info.file_attributes() & 0x400 != 0)
    }
    #[cfg(not(windows))]
    {
        Ok(info.is_symlink())
    }
}
pub fn subfolder(root: &Path, relative: &Path) -> JobResult<PathBuf> {
    let mut dir = root.to_owned();
    for part in relative.components() {
        let std::path::Component::Normal(name) = part else {
            return Err("Invalid folder".into());
        };
        dir.push(name);
        if let Err(e) = fs::create_dir(&dir) {
            if e.kind() != std::io::ErrorKind::AlreadyExists {
                return Err(err(e));
            }
        }
        if linked(&dir)? || !dir.is_dir() {
            return Err("Invalid output folder or link".into());
        }
    }
    Ok(dir)
}
fn digest(file: &Path) -> JobResult<String> {
    let mut hash = Sha256::new();
    std::io::copy(&mut fs::File::open(file).map_err(err)?, &mut hash).map_err(err)?;
    Ok(format!("{:x}", hash.finalize()))
}
fn basename(pattern: &str, p: &Path, index: usize) -> JobResult<String> {
    let stem = p.file_stem().unwrap().to_string_lossy();
    let result = pattern
        .replace("{index:04}", &format!("{index:04}"))
        .replace("{index}", &index.to_string())
        .replace("{filename}", &stem);
    if result.is_empty()
        || result.contains(['/', '\\', ':', '*', '?', '"', '<', '>', '|'])
        || result.trim_matches(['.', ' ']).is_empty()
        || result.chars().any(char::is_control)
    {
        return Err("Invalid filename template".into());
    }
    Ok(result)
}
fn reader(p: &Path) -> JobResult<ImageReader<std::io::BufReader<fs::File>>> {
    let mut r = ImageReader::open(p).map_err(err)?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(16384);
    limits.max_image_height = Some(16384);
    limits.max_alloc = Some(256 * 1024 * 1024);
    r.limits(limits);
    Ok(r)
}
fn load(p: &Path, cap: u64) -> JobResult<DynamicImage> {
    let mut d = reader(p)?.into_decoder().map_err(err)?;
    let (w, h) = d.dimensions();
    if u64::from(w) * u64::from(h) > cap {
        return Err("Pixel budget exceeded. Raise memory or lower workers.".into());
    }
    let orientation = d.orientation().map_err(err)?;
    let mut img = DynamicImage::from_decoder(d).map_err(err)?;
    img.apply_orientation(orientation);
    Ok(img)
}
fn render(
    p: &Path,
    logos: &[image::RgbaImage],
    options: &Options,
    cap: u64,
    out: &mut fs::File,
) -> JobResult<()> {
    let mut base = load(p, cap)?.into_rgba8();
    for (i, logo) in logos.iter().enumerate() {
        let track = options
            .tracks
            .get(i)
            .cloned()
            .unwrap_or_else(|| Track::for_index(i));
        let width = if track.width > 0 {
            track.width
        } else {
            options.width
        };
        let w = if options.full {
            base.width()
        } else {
            (base.width() * width.clamp(1, 95) / 100).max(1)
        };
        let h = if options.full {
            base.height()
        } else {
            (w as u64 * logo.height() as u64 / logo.width() as u64).max(1) as u32
        };
        let scale = (base.height() as f64 / h as f64).min(1.);
        let mut mark = imageops::resize(
            logo,
            ((w as f64 * scale) as u32).max(1),
            ((h as f64 * scale) as u32).max(1),
            imageops::FilterType::Triangle,
        );
        let x = (base.width() - mark.width()) * track.x / 100;
        let y = (base.height() - mark.height()) * track.y / 100;
        if track.opacity != 100 {
            for px in mark.pixels_mut() {
                px[3] = (u16::from(px[3]) * u16::from(track.opacity) / 100) as u8;
            }
        }
        imageops::overlay(&mut base, &mark, x.into(), y.into());
    }
    if extension(p) == "png" {
        DynamicImage::ImageRgba8(base)
            .write_to(out, image::ImageFormat::Png)
            .map_err(err)
    } else {
        let rgb = DynamicImage::ImageRgba8(base).into_rgb8();
        image::codecs::jpeg::JpegEncoder::new_with_quality(out, options.quality.clamp(1, 100))
            .encode_image(&rgb)
            .map_err(err)
    }
}
fn movie(
    p: &Path,
    logos: &[tempfile::NamedTempFile],
    opts: &Options,
    target: &Path,
) -> JobResult<()> {
    let exe = std::env::current_exe()
        .map_err(err)?
        .with_file_name("ffmpeg.exe");
    if !exe.is_file() {
        return Err("Place ffmpeg.exe beside the application.".into());
    }
    let encoder = match opts.encoder.as_str() {
        "h264_nvenc" | "h264_qsv" | "h264_amf" => opts.encoder.as_str(),
        _ => "libx264",
    };
    let mut filter = String::new();
    let mut previous = "0:v".to_string();
    for i in 0..logos.len() {
        let t = opts
            .tracks
            .get(i)
            .cloned()
            .unwrap_or_else(|| Track::for_index(i));
        let width = if t.width > 0 {
            t.width
        } else {
            opts.width.clamp(1, 95)
        };
        let size = if opts.full {
            "rw:h=rh".into()
        } else {
            format!("rw*{width}/100:h=rh:force_original_aspect_ratio=decrease")
        };
        let when = if t.end > 0. {
            format!("between(t,{},{})", t.start, t.end)
        } else {
            format!("gte(t,{})", t.start)
        };
        filter.push_str(&format!("[{}:v][0:v]scale=w={size},format=rgba,colorchannelmixer=aa={}[m{i}];[{previous}][m{i}]overlay=(W-w)*{}/100:(H-h)*{}/100:enable='{when}'[v{i}];",i+1,t.opacity as f64/100.,t.x,t.y));
        previous = format!("v{i}");
    }
    filter.push_str(&format!("[{previous}]pad=ceil(iw/2)*2:ceil(ih/2)*2"));
    let mut command = Command::new(exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    command
        .args([
            "-nostdin",
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-protocol_whitelist",
            "file,pipe",
            "-i",
        ])
        .arg(p);
    for logo in logos {
        command.arg("-i").arg(logo.path());
    }
    let result = command
        .args([
            "-filter_complex",
            &filter,
            "-map",
            "0:a?",
            "-map_metadata",
            "-1",
            "-c:v",
            encoder,
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-f",
            "mp4",
        ])
        .arg(target)
        .output()
        .map_err(err)?;
    if !result.status.success() {
        return Err(String::from_utf8_lossy(&result.stderr)
            .chars()
            .take(500)
            .collect());
    }
    Ok(())
}
pub fn run(
    input: &Path,
    out: &Path,
    logo_paths: &[PathBuf],
    db: &Path,
    opts: &Options,
    job: &Job,
    only: Option<&[PathBuf]>,
) -> JobResult<Progress> {
    let src = input.canonicalize().map_err(err)?;
    let dest = out.canonicalize().map_err(err)?;
    if src == dest || opts.recursive && dest.starts_with(&src) {
        return Err("Choose a different output folder".into());
    }
    if !(1..=16).contains(&logo_paths.len()) {
        return Err("Choose 1–16 logos".into());
    }
    for t in &opts.tracks {
        if !t.start.is_finite()
            || !t.end.is_finite()
            || t.start < 0.
            || (t.end != 0. && t.end <= t.start)
            || t.opacity > 100
            || t.opacity == 0
            || t.x > 100
            || t.y > 100
            || t.width > 95
        {
            return Err("Invalid track position, duration or opacity".into());
        }
    }
    let mut files = candidates(input, opts.video, opts.recursive)?;
    files.retain(|p| !logo_paths.contains(p));
    let subset = only.map(|list| list.iter().collect::<std::collections::HashSet<_>>());
    let files: Vec<_> = files
        .into_iter()
        .enumerate()
        .filter(|(_, p)| subset.as_ref().is_none_or(|set| set.contains(p)))
        .collect();
    if files.is_empty() {
        return Err("No matching files".into());
    }
    if files.len() > 10000 {
        return Err("Split into groups of up to 10,000 files".into());
    }
    *job.status.lock().unwrap() = Progress {
        total: files.len(),
        running: true,
        ..Default::default()
    };
    let mut logos = Vec::new();
    let mut video_logos = Vec::new();
    let mut remaining = 16_000_000;
    let mut hash = Sha256::new();
    for path in logo_paths {
        let logo = load(path, remaining)?.into_rgba8();
        if !logo.pixels().any(|p| p[3] > 0) {
            return Err("Empty logo".into());
        }
        remaining -= u64::from(logo.width()) * u64::from(logo.height());
        hash.update(logo.width().to_le_bytes());
        hash.update(logo.height().to_le_bytes());
        hash.update(logo.as_raw());
        if opts.video {
            let mut snapshot = tempfile::Builder::new()
                .suffix(".png")
                .tempfile()
                .map_err(err)?;
            logo.write_to(&mut snapshot, image::ImageFormat::Png)
                .map_err(err)?;
            video_logos.push(snapshot);
        } else {
            logos.push(logo);
        }
    }
    let stamp = hash.finalize();
    let conn = Connection::open(db).map_err(err)?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS verified_exports(hash TEXT PRIMARY KEY, file TEXT NOT NULL, digest TEXT NOT NULL)",
    )
    .map_err(err)?;
    let conn = Mutex::new(conn);
    let workers = if opts.video {
        1
    } else {
        opts.workers.clamp(1, 8).min((opts.memory / 256).max(1))
    };
    let cap = ((opts.memory.clamp(256, 8192) * 1024 * 1024 / workers) / 24).min(40_000_000) as u64;
    let pool = rayon::ThreadPoolBuilder::new()
        .num_threads(workers)
        .build()
        .map_err(err)?;
    pool.install(|| {
        files.par_iter().for_each(|(i, p)| {
            while job.pause.load(Ordering::Relaxed) && !job.stop.load(Ordering::Relaxed) {
                std::thread::sleep(std::time::Duration::from_millis(150));
            }
            if job.stop.load(Ordering::Relaxed) {
                return;
            }
            let result = (|| -> JobResult<bool> {
                let out = subfolder(out, p.strip_prefix(input).map_err(err)?.parent().unwrap())?;
                let stem = basename(&opts.pattern, p, i + 1)?;
                let source_digest = digest(p)?;
                let version = env!("CARGO_PKG_VERSION");
                let hash = format!(
                    "{:x}",
                    Sha256::digest(format!(
                        "{version}:{p:?}:{source_digest}:{stem}:{out:?}:{stamp:x}:{:?}:{}:{}:{}:{}",
                        opts.tracks, opts.width, opts.full, opts.encoder, opts.quality
                    ))
                );
                if opts.resume {
                    let existing: Option<(String, String)> = conn
                        .lock()
                        .unwrap()
                        .query_row(
                            "SELECT file,digest FROM verified_exports WHERE hash=?1",
                            [&hash],
                            |r| Ok((r.get(0)?, r.get(1)?)),
                        )
                        .optional()
                        .map_err(err)?;
                    if existing.is_some_and(|(name, expected)| {
                        Path::new(&name).file_name() == Some(name.as_ref())
                            && digest(&out.join(name)).is_ok_and(|actual| actual == expected)
                    }) {
                        return Ok(false);
                    }
                }
                let ext = if opts.video {
                    "mp4"
                } else if extension(p) == "png" {
                    "png"
                } else {
                    "jpg"
                };
                let mut tmp = tempfile::Builder::new()
                    .suffix(&format!(".{ext}"))
                    .tempfile_in(&out)
                    .map_err(err)?;
                if opts.video {
                    movie(p, &video_logos, opts, tmp.path())?;
                } else {
                    render(p, &logos, opts, cap, tmp.as_file_mut())?;
                }
                tmp.flush().map_err(err)?;
                let fingerprint = digest(tmp.path())?;
                for i in 1..=10000 {
                    let name = if i == 1 {
                        format!("{stem}.{ext}")
                    } else {
                        format!("{stem} ({i}).{ext}")
                    };
                    match tmp.persist_noclobber(out.join(&name)) {
                        Ok(_) => {
                            conn.lock()
                                .unwrap()
                                .execute(
                                    "INSERT OR REPLACE INTO verified_exports VALUES(?1,?2,?3)",
                                    [&hash, &name, &fingerprint],
                                )
                                .map_err(err)?;
                            return Ok(true);
                        }
                        Err(e) if e.error.kind() == std::io::ErrorKind::AlreadyExists => {
                            tmp = e.file
                        }
                        Err(e) => return Err(err(e)),
                    }
                }
                Err("Duplicate filename limit".into())
            })();
            let mut status = job.status.lock().unwrap();
            match result {
                Ok(true) => status.done += 1,
                Ok(false) => status.skipped += 1,
                Err(e) => {
                    status.failed.push(p.clone());
                    status.errors.push(format!("{}: {e}", p.display()));
                }
            }
        })
    });
    let mut status = job.status.lock().unwrap();
    status.running = false;
    Ok(status.clone())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn resume_only_skips_verified_files() {
        let temp = tempfile::tempdir().unwrap();
        let input = temp.path().join("photos");
        let nested = input.join("Hà Nội");
        let output = temp.path().join("result");
        let logo = temp.path().join("logo.png");
        fs::create_dir_all(&nested).unwrap();
        fs::create_dir(&output).unwrap();
        image::RgbaImage::from_pixel(4, 4, image::Rgba([255, 0, 0, 255]))
            .save(&logo)
            .unwrap();
        image::RgbaImage::new(64, 64)
            .save(nested.join("a.png"))
            .unwrap();
        let options = Options {
            recursive: true,
            pattern: "{index:04}-{filename}".into(),
            ..Default::default()
        };
        let go = || {
            run(
                &input,
                &output,
                std::slice::from_ref(&logo),
                &temp.path().join("test.db"),
                &options,
                &Job::default(),
                None,
            )
            .unwrap()
        };
        assert_eq!(go().done, 1);
        assert_eq!(go().skipped, 1);
        let target = output.join("Hà Nội/0001-a.png");
        assert!(target.is_file());
        fs::write(&target, b"another photo").unwrap();
        assert_eq!(go().done, 1);
        assert_eq!(fs::read(target).unwrap(), b"another photo");
        assert!(output.join("Hà Nội/0001-a (2).png").is_file());
        assert_eq!(go().skipped, 1);
        fs::write(nested.join("bad.jpg"), b"broken").unwrap();
        let status = go();
        assert_eq!(status.errors.len(), 1);
        assert_eq!(status.skipped, 1);
    }
    #[test]
    fn overlays_multiple_tracks() {
        let temp = tempfile::tempdir().unwrap();
        let p = temp.path().join("frame.png");
        image::RgbaImage::new(100, 100).save(&p).unwrap();
        let logos = [[255, 0, 0, 255], [0, 255, 0, 255]]
            .map(|c| image::RgbaImage::from_pixel(8, 8, image::Rgba(c)));
        let opts = Options {
            tracks: vec![
                Track {
                    x: 0,
                    y: 0,
                    ..Default::default()
                },
                Track {
                    x: 100,
                    y: 100,
                    opacity: 50,
                    ..Default::default()
                },
            ],
            ..Default::default()
        };
        let target = temp.path().join("result.png");
        render(
            &p,
            &logos,
            &opts,
            10000,
            &mut fs::File::create(&target).unwrap(),
        )
        .unwrap();
        let out = image::open(target).unwrap().into_rgba8();
        assert_eq!(out.get_pixel(0, 0).0, [255, 0, 0, 255]);
        assert_eq!(out.get_pixel(99, 99).0, [0, 255, 0, 127]);
        assert_eq!(out.get_pixel(50, 50)[3], 0);
    }
    #[test]
    fn reject_unsafe_paths() {
        let tmp = tempfile::tempdir().unwrap();
        assert!(subfolder(tmp.path(), Path::new("../out")).is_err());
        assert!(basename("../{filename}", Path::new("a.png"), 1).is_err());
    }
}
