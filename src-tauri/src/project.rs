//! Папка проекта «Bots Map». Приложение работает только с ней и только с тремя файлами данных.

use std::env;
use std::fs;
use std::path::{Path, PathBuf};

pub const DEFAULT_PROJECT_DIR: &str = r"D:\Progect\Bots Map";

pub const DATA_FILES: [&str; 4] = [
    "src/data/bots.json",
    "src/data/notes.json",
    "src/data/reports.json",
    "src/data/skills.json",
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_data_files() {
        let root = Path::new("/x");
        assert!(data_file(root, "src/data/notes.json").is_ok());
        assert!(data_file(root, "../secret").is_err());
        assert!(data_file(root, "src/data/../../.env").is_err());
        assert!(data_file(root, "package.json").is_err());
    }
}
