//! Папка проекта «Bots Map». Приложение работает только с ней и с разрешёнными файлами данных и резервов.

use std::env;
use std::fs;
use std::path::{Path, PathBuf};

pub const DEFAULT_PROJECT_DIR: &str = r"D:\Progect\Bots Map";

pub const DATA_FILES: [&str; 5] = [
    "src/data/bots.json",
    "src/data/notes.json",
    "src/data/reports.json",
    "src/data/skills.json",
    "src/data/backup-config.json",
];

/// Проверка, что это папка проекта: package.json с "name": "bots-map" и есть src/data/notes.json.
pub fn is_project_dir(dir: &Path) -> bool {
    let pkg = match fs::read_to_string(dir.join("package.json")) {
        Ok(t) => t,
        Err(_) => return false,
    };
    let name_ok = serde_json::from_str::<serde_json::Value>(pkg.trim_start_matches('\u{feff}'))
        .ok()
        .and_then(|v| v.get("name").and_then(|n| n.as_str()).map(|n| n == "bots-map"))
        .unwrap_or(false);
    name_ok && dir.join("src/data/notes.json").is_file() && dir.join(".git").exists()
}

fn read_saved(config_dir: &Path) -> Option<PathBuf> {
    let text = fs::read_to_string(config_dir.join("project-path.txt")).ok()?;
    let p = text.trim();
    if p.is_empty() {
        None
    } else {
        Some(PathBuf::from(p))
    }
}

/// Порядок поиска: переменная BOTS_MAP_PROJECT_DIR, сохранённый путь, D:\Progect\Bots Map.
pub fn find_project(config_dir: &Path) -> Result<PathBuf, String> {
    let mut tried = Vec::new();
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(p) = env::var("BOTS_MAP_PROJECT_DIR") {
        if !p.trim().is_empty() {
            candidates.push(PathBuf::from(p.trim()));
        }
    }
    if let Some(p) = read_saved(config_dir) {
        candidates.push(p);
    }
    candidates.push(PathBuf::from(DEFAULT_PROJECT_DIR));
    for c in candidates {
        if is_project_dir(&c) {
            return Ok(c);
        }
        tried.push(c.display().to_string());
    }
    Err(format!("проверены: {}", tried.join("; ")))
}

/// Безопасный путь к одному из файлов данных: только из списка DATA_FILES.
pub fn data_file(root: &Path, rel: &str) -> Result<PathBuf, String> {
    if !DATA_FILES.contains(&rel) {
        return Err(format!("доступ к файлу «{rel}» запрещён"));
    }
    Ok(root.join(rel))
}

fn valid_backup_folder(folder: &str) -> bool {
    let bytes = folder.as_bytes();
    let number = |from: usize, to: usize| {
        std::str::from_utf8(&bytes[from..to])
            .ok()
            .and_then(|part| part.parse::<u8>().ok())
    };
    bytes.len() == 16
        && bytes[0..4].iter().all(u8::is_ascii_digit)
        && bytes[4] == b'-'
        && bytes[5..7].iter().all(u8::is_ascii_digit)
        && bytes[7] == b'-'
        && bytes[8..10].iter().all(u8::is_ascii_digit)
        && bytes[10] == b'_'
        && bytes[11..13].iter().all(u8::is_ascii_digit)
        && bytes[13] == b'-'
        && bytes[14..16].iter().all(u8::is_ascii_digit)
        && number(5, 7).map(|n| (1..=12).contains(&n)).unwrap_or(false)
        && number(8, 10).map(|n| (1..=31).contains(&n)).unwrap_or(false)
        && number(11, 13).map(|n| n <= 23).unwrap_or(false)
        && number(14, 16).map(|n| n <= 59).unwrap_or(false)
}

/// Безопасный путь к index или файлу одной папки копии.
pub fn backup_file(root: &Path, rel: &str) -> Result<PathBuf, String> {
    if rel == "backups/index.json" {
        let mut path = root.to_path_buf();
        for part in ["backups", "index.json"] {
            path.push(part);
            match fs::symlink_metadata(&path) {
                Ok(metadata) if metadata.file_type().is_symlink() => {
                    return Err(format!("символические ссылки в backups/ запрещены: {}", path.display()));
                }
                Ok(_) => {}
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
                Err(error) => return Err(format!("не удалось проверить путь резервной копии: {error}")),
            }
        }
        return Ok(root.join(rel));
    }
    if rel.contains('\\') || rel.contains(':') || rel.starts_with('/') {
        return Err(format!("путь к резервной копии «{rel}» запрещён"));
    }
    let parts: Vec<&str> = rel.split('/').collect();
    let valid_bot_file = parts
        .get(2)
        .and_then(|name| name.strip_prefix("bot-"))
        .and_then(|name| name.strip_suffix(".md"))
        .map(|id| {
            !id.is_empty()
                && id
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'_')
        })
        .unwrap_or(false);
    let valid_file = parts.len() == 3
        && parts[0] == "backups"
        && valid_backup_folder(parts[1])
        && (parts[2] == "manifest.json"
            || parts[2] == "all-bots.md"
            || valid_bot_file);
    if !valid_file {
        return Err(format!("путь к резервной копии «{rel}» запрещён"));
    }
    let mut path = root.to_path_buf();
    for part in &parts {
        path.push(part);
        match fs::symlink_metadata(&path) {
            Ok(metadata) if metadata.file_type().is_symlink() => {
                return Err(format!("символические ссылки в backups/ запрещены: {}", path.display()));
            }
            Ok(_) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(format!("не удалось проверить путь резервной копии: {error}")),
        }
    }
    Ok(root.join(rel))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_data_files() {
        let root = Path::new("/x");
        assert!(data_file(root, "src/data/notes.json").is_ok());
        assert!(data_file(root, "src/data/backup-config.json").is_ok());
        assert!(data_file(root, "../secret").is_err());
        assert!(data_file(root, "src/data/../../.env").is_err());
        assert!(data_file(root, "package.json").is_err());
    }

    #[test]
    fn only_backup_markdown_and_json_paths() {
        let root = Path::new("/x");
        assert!(backup_file(root, "backups/index.json").is_ok());
        assert!(backup_file(root, "backups/2026-12-13_17-30/manifest.json").is_ok());
        assert!(backup_file(root, "backups/2026-12-13_17-30/bot-wallet.md").is_ok());
        assert!(backup_file(root, "backups/2026-12-13_17-30/all-bots.md").is_ok());
        assert!(backup_file(root, "backups/2026-12-13_17-30/bot-wallet.txt").is_err());
        assert!(backup_file(root, "backups/../package.json").is_err());
        assert!(backup_file(root, "backups/2026-12-13_17-30/../../.env").is_err());
        assert!(backup_file(root, "backups/2026-12-13_17-30/bot-../x.md").is_err());
    }
}
