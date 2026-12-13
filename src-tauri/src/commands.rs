//! Команды, которые вызывает интерфейс. Запись и git доступны только после ввода PIN.

use crate::gitops::{allowed_commit_path, blocking_changes, Change, Git, ALLOWED_COMMIT_FILES};
use crate::nodeops::{run_script, Script};
use crate::pin::{PinStore, UnlockResult};
use crate::project::{backup_file, data_file, find_project};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_window_state::AppHandleExt;

pub struct AppState {
    pub unlocked: Mutex<bool>,
    /// одна операция записи/git за раз
    pub busy: Mutex<()>,
}

fn config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| format!("не найдена папка данных приложения: {e}"))
}

fn require_unlocked(state: &State<AppState>) -> Result<(), String> {
    if *state.unlocked.lock().unwrap() {
        Ok(())
    } else {
        Err("Сначала введи PIN.".into())
    }
}

#[tauri::command]
pub fn window_hide_to_tray(app: AppHandle) -> Result<(), String> {
    app.save_window_state(crate::WINDOW_STATE_FLAGS)
        .map_err(|e| format!("Не удалось сохранить состояние окна: {e}"))?;
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Главное окно не найдено.".to_string())?;
    window.hide().map_err(|e| format!("Не удалось свернуть окно в трей: {e}"))
}

#[tauri::command]
pub fn app_quit(app: AppHandle, state: State<AppState>) -> Result<(), String> {
    let _guard = state
        .busy
        .try_lock()
        .map_err(|_| "Идёт сохранение или резервное копирование. Дождись окончания.".to_string())?;
    app.save_window_state(crate::WINDOW_STATE_FLAGS)
        .map_err(|e| format!("Не удалось сохранить состояние окна: {e}"))?;
    app.exit(0);
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PinStatus {
    configured: bool,
    unlocked: bool,
    lock_seconds: u64,
    attempts_left: u32,
    project_ok: bool,
    project_dir: String,
    project_error: Option<String>,
}

fn status(app: &AppHandle, state: &State<AppState>) -> Result<PinStatus, String> {
    let dir = config_dir(app)?;
    let store = PinStore::new(&dir);
    let (lock_seconds, attempts_left) = store.status();
    let (project_ok, project_dir, project_error) = match find_project(&dir) {
        Ok(p) => (true, p.display().to_string(), None),
        Err(e) => (false, String::new(), Some(e)),
    };
    Ok(PinStatus {
        configured: store.configured(),
        unlocked: *state.unlocked.lock().unwrap(),
        lock_seconds,
        attempts_left,
        project_ok,
        project_dir,
        project_error,
    })
}

#[tauri::command]
pub fn pin_status(app: AppHandle, state: State<AppState>) -> Result<PinStatus, String> {
    status(&app, &state)
}

#[tauri::command]
pub fn pin_setup(pin: String, app: AppHandle, state: State<AppState>) -> Result<PinStatus, String> {
    let store = PinStore::new(&config_dir(&app)?);
    store.setup(&pin)?;
    *state.unlocked.lock().unwrap() = true;
    status(&app, &state)
}

fn unlock_result_err(r: UnlockResult) -> Option<String> {
    match r {
        UnlockResult::Ok => None,
        UnlockResult::Wrong { attempts_left } => {
            Some(format!("Неверный PIN. Осталось попыток до паузы: {attempts_left}."))
        }
        UnlockResult::Paused { seconds } => {
            Some(format!("Слишком много неверных попыток. Подожди {seconds} с."))
        }
        UnlockResult::NotConfigured => Some("PIN ещё не задан.".into()),
    }
}

#[tauri::command]
pub fn pin_unlock(pin: String, app: AppHandle, state: State<AppState>) -> Result<PinStatus, String> {
    let store = PinStore::new(&config_dir(&app)?);
    if let Some(e) = unlock_result_err(store.unlock(&pin)) {
        return Err(e);
    }
    *state.unlocked.lock().unwrap() = true;
    status(&app, &state)
}

#[tauri::command]
pub fn pin_change(
    old_pin: String,
    new_pin: String,
    app: AppHandle,
    state: State<AppState>,
) -> Result<PinStatus, String> {
    require_unlocked(&state)?;
    let store = PinStore::new(&config_dir(&app)?);
    store.change(&old_pin, &new_pin)?;
    status(&app, &state)
}

#[tauri::command]
pub fn pin_lock(app: AppHandle, state: State<AppState>) -> Result<PinStatus, String> {
    *state.unlocked.lock().unwrap() = false;
    status(&app, &state)
}

#[derive(Serialize)]
pub struct ProjectData {
    bots: String,
    notes: String,
    reports: String,
    skills: Option<String>,
    #[serde(rename = "backupConfig")]
    backup_config: Option<String>,
    #[serde(rename = "backupIndex")]
    backup_index: Option<String>,
    #[serde(rename = "backupChanges")]
    backup_changes: Vec<String>,
    #[serde(rename = "backupAhead")]
    backup_ahead: usize,
}

/// Чтение данных. Доступно и до PIN? Нет: экран PIN показывается раньше, но данные для просмотра
/// не секретны. Всё же без PIN интерфейс не показывается, поэтому проверку оставляем.
#[tauri::command]
pub fn read_project_data(app: AppHandle, state: State<AppState>) -> Result<ProjectData, String> {
    require_unlocked(&state)?;
    let root = find_project(&config_dir(&app)?)?;
    let read = |rel: &str| -> Result<String, String> {
        let p = data_file(&root, rel)?;
        fs::read_to_string(&p).map_err(|e| format!("не удалось прочитать {rel}: {e}"))
    };
    let skills = match data_file(&root, "src/data/skills.json") {
        Ok(p) => match fs::read_to_string(p) {
            Ok(text) => Some(text),
            Err(_) => None,
        },
        Err(_) => None,
    };
    let backup_config = read_optional_data(&root, "src/data/backup-config.json")?;
    let backup_index = match backup_file(&root, "backups/index.json") {
        Ok(path) => read_optional_path(&path, "backups/index.json")?,
        Err(_) => None,
    };
    let git = Git::new(&root);
    let (backup_changes, backup_ahead) = backup_git_summary(&git, &root)?;
    Ok(ProjectData {
        bots: read("src/data/bots.json")?,
        notes: read("src/data/notes.json")?,
        reports: read("src/data/reports.json")?,
        skills,
        backup_config,
        backup_index,
        backup_changes,
        backup_ahead,
    })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupGitState {
    changed_files: Vec<String>,
    ahead: usize,
}

fn is_reserved_backup_path(root: &Path, path: &str) -> Result<bool, String> {
    if path == "src/data/backup-config.json" {
        let config_path = data_file(root, path)?;
        match fs::symlink_metadata(&config_path) {
            Ok(metadata) if metadata.file_type().is_symlink() => {
                return Err("Символическая ссылка вместо backup-config.json запрещена.".into());
            }
            Ok(_) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(format!("Не удалось проверить backup-config.json: {error}")),
        }
        return Ok(true);
    }
    if path.starts_with("backups/") {
        backup_file(root, path)?;
        return Ok(true);
    }
    Ok(false)
}

fn backup_git_summary(git: &Git, root: &Path) -> Result<(Vec<String>, usize), String> {
    let changes = git.changes()?;
    let mut files = Vec::new();
    for change in changes {
        if is_reserved_backup_path(root, &change.path)? {
            files.push(format!("{} {}", change.code, change.path));
        }
    }
    files.sort();
    let ahead = if git.branch()? == "master" {
        git.ahead_count()?
    } else {
        0
    };
    Ok((files, ahead))
}

#[tauri::command]
pub fn backup_git_state(
    app: AppHandle,
    state: State<AppState>,
) -> Result<BackupGitState, String> {
    require_unlocked(&state)?;
    let root = find_project(&config_dir(&app)?)?;
    let (changed_files, ahead) = backup_git_summary(&Git::new(&root), &root)?;
    Ok(BackupGitState { changed_files, ahead })
}

fn read_optional_data(root: &Path, rel: &str) -> Result<Option<String>, String> {
    let path = data_file(root, rel)?;
    read_optional_path(&path, rel)
}

fn read_optional_path(path: &Path, rel: &str) -> Result<Option<String>, String> {
    match fs::read_to_string(path) {
        Ok(text) => Ok(Some(text)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(format!("не удалось прочитать {rel}: {error}")),
    }
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct GitOutcome {
    ok: bool,
    message: String,
    details: Vec<String>,
    commit: Option<String>,
    pushed: bool,
}

fn backup(path: &PathBuf) -> Result<Option<Vec<u8>>, String> {
    if path.exists() {
        fs::read(path).map(Some).map_err(|e| format!("не удалось прочитать {}: {e}", path.display()))
    } else {
        Ok(None)
    }
}

fn restore(path: &PathBuf, data: &Option<Vec<u8>>) {
    if let Some(bytes) = data {
        let _ = fs::write(path, bytes);
    }
}

fn short(s: &str, max: usize) -> String {
    let t = s.trim();
    if t.chars().count() <= max {
        t.to_string()
    } else {
        let tail: String = t.chars().rev().take(max).collect::<Vec<_>>().into_iter().rev().collect();
        format!("…{tail}")
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupConfig {
    enabled: bool,
    days: Vec<String>,
    time: String,
    bots: Value,
    keep: usize,
    #[serde(alias = "lastRunAt")]
    last_scheduled_run_at: Option<String>,
    last_manual_run_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupIndexEntry {
    folder: String,
    created_at: String,
    trigger: String,
    bot_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct BackupIndex {
    backups: Vec<BackupIndexEntry>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupBotInput {
    id: String,
    name: String,
    file: String,
    markdown: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreateBackupInput {
    folder: String,
    created_at: String,
    trigger: String,
    data_updated_at: String,
    bots: Vec<BackupBotInput>,
    all_bots_text: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupOutcome {
    outcome: GitOutcome,
    config: String,
    index: String,
}

fn validate_backup_config(config: &BackupConfig) -> Result<(), String> {
    const DAYS: [&str; 7] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
    let mut seen_days = std::collections::HashSet::new();
    for day in &config.days {
        if !DAYS.contains(&day.as_str()) || !seen_days.insert(day) {
            return Err(format!("В настройках резервов неверный или повторный день «{day}»."));
        }
    }
    let time = config.time.as_bytes();
    if time.len() != 5
        || time[2] != b':'
        || !time[..2].iter().all(u8::is_ascii_digit)
        || !time[3..].iter().all(u8::is_ascii_digit)
        || time[..2].iter().fold(0u8, |n, b| n * 10 + (b - b'0')) > 23
        || time[3..].iter().fold(0u8, |n, b| n * 10 + (b - b'0')) > 59
    {
        return Err("В настройках резервов время должно быть в формате ЧЧ:ММ.".into());
    }
    if !(1..=100).contains(&config.keep) {
        return Err("Число хранимых копий должно быть от 1 до 100.".into());
    }
    match &config.bots {
        Value::String(value) if value == "all" => {}
        Value::Array(values) => {
            if values.is_empty() {
                return Err("Выбери хотя бы одного бота для резервной копии.".into());
            }
            let mut seen = std::collections::HashSet::new();
            for value in values {
                let id = value.as_str().ok_or("В списке ботов должны быть строковые id.")?;
                if !valid_bot_id(id) || !seen.insert(id) {
                    return Err(format!("В настройках резервов неверный или повторный id бота «{id}»."));
                }
            }
        }
        _ => return Err("Для выбора ботов укажи «all» или массив id.".into()),
    }
    if let Some(last_run) = &config.last_scheduled_run_at {
        if !valid_created_at(last_run) {
            return Err("lastScheduledRunAt должен быть датой и временем ISO 8601 с часовым поясом.".into());
        }
    }
    if let Some(last_run) = &config.last_manual_run_at {
        if !valid_created_at(last_run) {
            return Err("lastManualRunAt должен быть датой и временем ISO 8601 с часовым поясом.".into());
        }
    }
    Ok(())
}

fn valid_bot_id(id: &str) -> bool {
    !id.is_empty()
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'_')
}

fn valid_created_at(value: &str) -> bool {
    let b = value.as_bytes();
    b.len() == 25
        && b[0..4].iter().all(u8::is_ascii_digit)
        && b[4] == b'-'
        && b[5..7].iter().all(u8::is_ascii_digit)
        && b[7] == b'-'
        && b[8..10].iter().all(u8::is_ascii_digit)
        && b[10] == b'T'
        && b[11..13].iter().all(u8::is_ascii_digit)
        && b[13] == b':'
        && b[14..16].iter().all(u8::is_ascii_digit)
        && b[16] == b':'
        && b[17..19].iter().all(u8::is_ascii_digit)
        && b[19] == b'+'
        && b[20..22].iter().all(u8::is_ascii_digit)
        && b[22] == b':'
        && b[23..25].iter().all(u8::is_ascii_digit)
        && (1..=12).contains(&b[5..7].iter().fold(0u8, |n, c| n * 10 + (c - b'0')))
        && (1..=31).contains(&b[8..10].iter().fold(0u8, |n, c| n * 10 + (c - b'0')))
        && b[11..13].iter().fold(0u8, |n, c| n * 10 + (c - b'0')) <= 23
        && b[14..16].iter().fold(0u8, |n, c| n * 10 + (c - b'0')) <= 59
        && b[17..19].iter().fold(0u8, |n, c| n * 10 + (c - b'0')) <= 59
}

fn backup_git_preflight(git: &Git) -> Result<(), String> {
    let branch = git.branch()?;
    if branch != "master" {
        return Err(format!("Текущая ветка «{branch}», резервные копии записываются только в master."));
    }
    let changes = git.changes()?;
    let blocking = blocking_changes(&changes);
    if !blocking.is_empty() {
        return Err(format!(
            "В папке проекта есть чужие незакоммиченные изменения, операция отменена:\n{}",
            blocking.join("\n")
        ));
    }
    let reserved_changes: Vec<&String> = changes
        .iter()
        .filter(|change| {
            change.path == "src/data/backup-config.json"
                || change.path.starts_with("backups/")
        })
        .map(|change| &change.path)
        .collect();
    if !reserved_changes.is_empty() {
        return Err(format!(
            "В резервных файлах уже есть незакоммиченные изменения: {}.",
            reserved_changes.iter().map(|path| path.as_str()).collect::<Vec<_>>().join(", ")
        ));
    }
    let staged = git.staged()?;
    if !staged.is_empty() {
        return Err(format!(
            "В индексе git уже подготовлены файлы: {}. Сначала заверши их коммит.",
            staged.join(", ")
        ));
    }
    Ok(())
}

fn restore_optional_file(path: &Path, bytes: &Option<Vec<u8>>) {
    match bytes {
        Some(contents) => {
            let _ = fs::write(path, contents);
        }
        None => {
            let _ = fs::remove_file(path);
        }
    }
}

fn restore_optional_file_checked(path: &Path, bytes: &Option<Vec<u8>>) -> Result<(), String> {
    match bytes {
        Some(contents) => fs::write(path, contents)
            .map_err(|e| format!("не удалось восстановить {}: {e}", path.display())),
        None => match fs::remove_file(path) {
            Ok(()) => Ok(()),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(error) => Err(format!("не удалось удалить {} при откате: {error}", path.display())),
        },
    }
}

fn snapshot_backup_tree(dir: &Path) -> Result<Vec<(PathBuf, Vec<u8>)>, String> {
    fn walk(dir: &Path, entries: &mut Vec<(PathBuf, Vec<u8>)>) -> Result<(), String> {
        if !dir.exists() {
            return Ok(());
        }
        for item in fs::read_dir(dir).map_err(|e| format!("не удалось прочитать {}: {e}", dir.display()))? {
            let item = item.map_err(|e| format!("не удалось прочитать содержимое backups/: {e}"))?;
            let kind = item.file_type().map_err(|e| format!("не удалось проверить {}: {e}", item.path().display()))?;
            if kind.is_symlink() {
                return Err(format!("В backups/ обнаружена символическая ссылка: {}", item.path().display()));
            }
            if kind.is_dir() {
                walk(&item.path(), entries)?;
            } else if kind.is_file() {
                let bytes = fs::read(item.path())
                    .map_err(|e| format!("не удалось сохранить резервную копию {}: {e}", item.path().display()))?;
                entries.push((item.path(), bytes));
            } else {
                return Err(format!("В backups/ найден неподдерживаемый объект: {}", item.path().display()));
            }
        }
        Ok(())
    }

    let mut entries = Vec::new();
    walk(dir, &mut entries)?;
    Ok(entries)
}

fn restore_backup_tree(entries: &[(PathBuf, Vec<u8>)]) {
    for (path, contents) in entries {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(path, contents);
    }
}

fn rollback_backup_folder(root: &Path, folder: &str, snapshot: &[(PathBuf, Vec<u8>)]) {
    if let Ok(path) = backup_file(root, &format!("backups/{folder}/manifest.json")) {
        if path.parent().map(Path::exists).unwrap_or(false) {
            let _ = fs::remove_dir_all(path.parent().unwrap());
        }
    }
    restore_backup_tree(snapshot);
}

fn run_backup_secret_check(root: &Path, packages: &[String]) -> Result<(), String> {
    let input = json!({ "packages": packages }).to_string();
    let checked = run_script(root, Script::CheckBackupSecrets, Some(&input))?;
    if checked.ok {
        Ok(())
    } else {
        Err(format!(
            "Копирование остановлено проверкой на секреты:\n{}",
            short(&format!("{}\n{}", checked.stdout, checked.stderr), 1200)
        ))
    }
}

fn reserved_backup_changes(git: &Git, root: &Path) -> Result<Vec<Change>, String> {
    let changes = git.changes()?;
    let mut reserved = Vec::new();
    for change in changes {
        if is_reserved_backup_path(root, &change.path)? {
            reserved.push(change);
        }
    }
    Ok(reserved)
}

fn backup_change_names(changes: &[Change]) -> Vec<String> {
    changes.iter().map(|change| format!("{} {}", change.code, change.path)).collect()
}

fn recovery_preflight(git: &Git, root: &Path) -> Result<Vec<Change>, String> {
    if git.branch()? != "master" {
        return Err("Восстановление резервных копий доступно только в ветке master.".into());
    }
    let changes = git.changes()?;
    let blocking = blocking_changes(&changes);
    if !blocking.is_empty() {
        return Err(format!("Есть незакоммиченные посторонние изменения:\n{}", blocking.join("\n")));
    }
    let reserved = reserved_backup_changes(git, root)?;
    let staged = git.staged()?;
    let mut staged_foreign = Vec::new();
    for path in &staged {
        if !is_reserved_backup_path(root, path)? {
            staged_foreign.push(path);
        }
    }
    if !staged_foreign.is_empty() {
        return Err(format!("В индексе есть посторонние файлы: {}.", staged_foreign.iter().map(|p| p.as_str()).collect::<Vec<_>>().join(", ")));
    }
    Ok(reserved)
}

fn collect_backup_markdown(root: &Path) -> Result<Vec<String>, String> {
    fn walk(root: &Path, dir: &Path, files: &mut Vec<String>) -> Result<(), String> {
        if !dir.exists() {
            return Ok(());
        }
        for item in fs::read_dir(dir).map_err(|e| format!("не удалось прочитать {}: {e}", dir.display()))? {
            let item = item.map_err(|e| format!("не удалось прочитать содержимое backups/: {e}"))?;
            let path = item.path();
            let kind = item.file_type().map_err(|e| format!("не удалось проверить {}: {e}", path.display()))?;
            if kind.is_symlink() {
                return Err(format!("В backups/ обнаружена символическая ссылка: {}", path.display()));
            }
            if kind.is_dir() {
                walk(root, &path, files)?;
            } else if kind.is_file() && path.extension().and_then(|ext| ext.to_str()) == Some("md") {
                let relative = path.strip_prefix(root).map_err(|e| format!("неверный путь резервного файла: {e}"))?;
                let relative = relative.to_str().ok_or("Путь резервного файла имеет неподдерживаемые символы.")?.replace('\\', "/");
                backup_file(root, &relative)?;
                files.push(fs::read_to_string(path).map_err(|e| format!("не удалось прочитать {relative}: {e}"))?);
            }
        }
        Ok(())
    }

    let mut files = Vec::new();
    walk(root, &root.join("backups"), &mut files)?;
    Ok(files)
}

fn retry_push(git: &Git) -> Result<String, String> {
    match git.push() {
        Ok(output) => Ok(output),
        Err(first_error) => {
            let lower = first_error.to_lowercase();
            if !(lower.contains("rejected")
                || lower.contains("non-fast-forward")
                || lower.contains("fetch first")
                || lower.contains("fetch_first"))
            {
                return Err(first_error);
            }
            git.pull_rebase()?;
            git.push()
        }
    }
}

fn recovery_outcome(message: String, ok: bool, commit: Option<String>, details: Vec<String>) -> GitOutcome {
    GitOutcome { ok, message, details, commit, pushed: ok }
}

#[tauri::command]
pub fn recover_backup_changes(
    app: AppHandle,
    state: State<AppState>,
) -> Result<GitOutcome, String> {
    require_unlocked(&state)?;
    let _guard = state.busy.lock().unwrap();
    let root = find_project(&config_dir(&app)?)?;
    let git = Git::new(&root);
    let changes = recovery_preflight(&git, &root)?;
    if changes.is_empty() {
        return Ok(recovery_outcome("Незавершённых изменений резервных копий нет.".into(), true, None, Vec::new()));
    }
    run_backup_secret_check(&root, &collect_backup_markdown(&root)?)?;
    let validation = run_script(&root, Script::Validate, None)?;
    if !validation.ok {
        return Err(format!(
            "Резервные копии не прошли проверку данных:\n{}",
            short(&format!("{}\n{}", validation.stdout, validation.stderr), 1200)
        ));
    }
    git.add_backup_tree()?;
    let staged = git.staged()?;
    let mut unexpected = Vec::new();
    for path in &staged {
        if !is_reserved_backup_path(&root, path)? {
            unexpected.push(path);
        }
    }
    if !unexpected.is_empty() {
        git.unstage_backup_changes();
        return Err(format!("В индекс попали посторонние файлы: {}.", unexpected.iter().map(|p| p.as_str()).collect::<Vec<_>>().join(", ")));
    }
    if staged.is_empty() {
        return Err("Для восстановления не найдено файлов для коммита.".into());
    }
    if let Err(error) = git.commit("Резервная копия ботов: восстановлено после сбоя") {
        git.unstage_backup_changes();
        return Err(format!("Коммит восстановления не удался: {error}"));
    }
    let commit = git.head().ok();
    match git.push() {
        Ok(_) => Ok(recovery_outcome(
            "Незавершённая копия проверена, закоммичена и отправлена.".into(),
            true,
            commit,
            Vec::new(),
        )),
        Err(error) => Ok(recovery_outcome(
            "Копия сохранена локально, не отправлена.".into(),
            false,
            commit,
            vec![error],
        )),
    }
}

#[tauri::command]
pub fn discard_backup_changes(
    app: AppHandle,
    state: State<AppState>,
) -> Result<GitOutcome, String> {
    require_unlocked(&state)?;
    let _guard = state.busy.lock().unwrap();
    let root = find_project(&config_dir(&app)?)?;
    let git = Git::new(&root);
    let changes = recovery_preflight(&git, &root)?;
    if changes.is_empty() {
        return Ok(recovery_outcome("Незавершённых изменений резервных копий нет.".into(), true, None, Vec::new()));
    }
    git.restore_backup_changes()?;
    git.clean_backup_untracked()?;
    Ok(recovery_outcome("Незавершённые изменения резервных копий откачены к HEAD.".into(), true, None, Vec::new()))
}

#[tauri::command]
pub fn retry_backup_push(
    app: AppHandle,
    state: State<AppState>,
) -> Result<GitOutcome, String> {
    require_unlocked(&state)?;
    let _guard = state.busy.lock().unwrap();
    let root = find_project(&config_dir(&app)?)?;
    let git = Git::new(&root);
    if git.branch()? != "master" {
        return Err("Отправка резервных копий доступна только в ветке master.".into());
    }
    let changes = git.changes()?;
    if changes.iter().any(|change| change.code != "??")
        || !reserved_backup_changes(&git, &root)?.is_empty()
        || !git.staged()?.is_empty()
    {
        return Err("Сначала разберись с незакоммиченными изменениями.".into());
    }
    let commit = git.head().ok();
    match retry_push(&git) {
        Ok(_) => Ok(recovery_outcome("Локальные коммиты отправлены в origin/master.".into(), true, commit, Vec::new())),
        Err(error) => Ok(recovery_outcome(
            "Копия сохранена локально, не отправлена.".into(),
            false,
            commit,
            vec![error],
        )),
    }
}

/// Сохранить настройки резервного копирования с проверкой и отдельным коммитом.
#[tauri::command]
pub fn save_backup_config(
    config_json: String,
    app: AppHandle,
    state: State<AppState>,
) -> Result<GitOutcome, String> {
    require_unlocked(&state)?;
    let _guard = state.busy.lock().unwrap();
    let root = find_project(&config_dir(&app)?)?;
    let config: BackupConfig = serde_json::from_str(&config_json)
        .map_err(|e| format!("Не удалось прочитать настройки резервирования: {e}"))?;
    validate_backup_config(&config)?;
    let config_text = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Не удалось подготовить настройки резервирования: {e}"))? + "\n";
    let git = Git::new(&root);
    backup_git_preflight(&git)?;
    let path = data_file(&root, "src/data/backup-config.json")?;
    let old = backup(&path)?;
    if let Err(error) = fs::write(&path, &config_text) {
        return match restore_optional_file_checked(&path, &old) {
            Ok(()) => Err(format!("Не удалось сохранить настройки; исходный файл восстановлен: {error}")),
            Err(rollback) => Err(format!("Не удалось сохранить настройки: {error}; откат тоже не удался: {rollback}")),
        };
    }

    let validation = match run_script(&root, Script::Validate, None) {
        Ok(result) => result,
        Err(error) => {
            restore_optional_file(&path, &old);
            return Err(format!("Настройки не прошли проверку и были отменены: {error}"));
        }
    };
    if !validation.ok {
        restore_optional_file(&path, &old);
        return Err(format!(
            "Настройки не прошли проверку и были отменены:\n{}",
            short(&format!("{}\n{}", validation.stdout, validation.stderr), 1200)
        ));
    }
    if let Err(error) = git.add_backup_config() {
        git.unstage_backup_changes();
        restore_optional_file(&path, &old);
        return Err(error);
    }
    let staged = match git.staged() {
        Ok(paths) => paths,
        Err(error) => {
            git.unstage_backup_changes();
            restore_optional_file(&path, &old);
            return Err(error);
        }
    };
    if staged != ["src/data/backup-config.json"] {
        git.unstage_backup_changes();
        restore_optional_file(&path, &old);
        return Err(format!("В индекс попали неожиданные файлы: {}.", staged.join(", ")));
    }
    if let Err(error) = git.commit("Настройки резервных копий") {
        git.unstage_backup_changes();
        restore_optional_file(&path, &old);
        return Err(format!("Коммит настроек не удался, изменения отменены: {error}"));
    }
    let commit = git.head().ok();
    match git.push() {
        Ok(_) => Ok(GitOutcome {
            ok: true,
            message: "Настройки резервных копий сохранены и отправлены в git.".into(),
            details: vec!["Настройки проверены; создан коммит «Настройки резервных копий».".into()],
            commit,
            pushed: true,
        }),
        Err(error) => Ok(GitOutcome {
            ok: false,
            message: "Настройки закоммичены локально, но push не удался.".into(),
            details: vec![error],
            commit,
            pushed: false,
        }),
    }
}

/// Создать резервную копию выбранных ботов, обновить индекс и отправить коммит.
#[tauri::command]
pub fn create_backup(
    input_json: String,
    app: AppHandle,
    state: State<AppState>,
) -> Result<BackupOutcome, String> {
    require_unlocked(&state)?;
    let _guard = state.busy.lock().unwrap();
    let root = find_project(&config_dir(&app)?)?;
    let input: CreateBackupInput = serde_json::from_str(&input_json)
        .map_err(|e| format!("Не удалось разобрать данные резервной копии: {e}"))?;
    if !valid_created_at(&input.created_at) {
        return Err("Дата копии должна быть ISO 8601 с часовым поясом Минска.".into());
    }
    if !["manual", "schedule"].contains(&input.trigger.as_str()) {
        return Err("Неизвестный тип резервной копии.".into());
    }
    let expected_folder = format!(
        "{}_{}-{}",
        &input.created_at[..10],
        &input.created_at[11..13],
        &input.created_at[14..16]
    );
    if input.folder != expected_folder {
        return Err("Имя папки копии не совпадает с временем создания.".into());
    }
    if input.bots.is_empty() || input.all_bots_text.trim().is_empty() {
        return Err("Нельзя создать пустую резервную копию.".into());
    }
    let config_path = data_file(&root, "src/data/backup-config.json")?;
    let config_text = fs::read_to_string(&config_path)
        .map_err(|e| format!("Не удалось прочитать backup-config.json: {e}"))?;
    let mut config: BackupConfig = serde_json::from_str(&config_text)
        .map_err(|e| format!("Настройки резервов повреждены: {e}"))?;
    validate_backup_config(&config)?;
    if input.trigger == "schedule" && !config.enabled {
        return Err("Резервирование по расписанию выключено.".into());
    }

    let skills_text = fs::read_to_string(data_file(&root, "src/data/skills.json")?)
        .map_err(|e| format!("Не удалось прочитать skills.json: {e}"))?;
    let skills: Value = serde_json::from_str(&skills_text)
        .map_err(|e| format!("skills.json повреждён: {e}"))?;
    let current_updated_at = skills.pointer("/meta/updatedAt").and_then(Value::as_str).unwrap_or("");
    if current_updated_at != input.data_updated_at {
        return Err("skills.json изменился; обнови данные и сформируй пакеты снова.".into());
    }
    let known_bots = skills.pointer("/bots").and_then(Value::as_array)
        .ok_or("В skills.json отсутствует массив bots.")?;
    let requested_ids: Vec<&str> = input.bots.iter().map(|bot| bot.id.as_str()).collect();
    let mut seen_ids = std::collections::HashSet::new();
    for bot in &input.bots {
        if !valid_bot_id(&bot.id) || !seen_ids.insert(&bot.id) {
            return Err(format!("В пакете неверный или повторный id «{}».", bot.id));
        }
        let existing = known_bots.iter().find(|item| item.get("id").and_then(Value::as_str) == Some(&bot.id))
            .ok_or_else(|| format!("Бот «{}» отсутствует в skills.json.", bot.id))?;
        if existing.pointer("/profile/name").and_then(Value::as_str) != Some(&bot.name) {
            return Err(format!("Имя бота «{}» не совпадает с skills.json.", bot.id));
        }
        if bot.file != format!("bot-{}.md", bot.id) || bot.markdown.trim().is_empty() {
            return Err(format!("Пакет бота «{}» имеет неверное имя или пустое содержимое.", bot.id));
        }
        let rel = format!("backups/{}/{}", input.folder, bot.file);
        backup_file(&root, &rel)?;
        if !input.all_bots_text.contains(&bot.markdown) {
            return Err(format!("Общий пакет не содержит текст бота «{}».", bot.id));
        }
    }
    let expected_ids: Vec<String> = match &config.bots {
        Value::String(selection) if selection == "all" => known_bots
            .iter()
            .filter_map(|bot| bot.get("id").and_then(Value::as_str).map(str::to_string))
            .collect(),
        Value::Array(ids) => ids.iter().filter_map(Value::as_str).map(str::to_string).collect(),
        _ => Vec::new(),
    };
    if input.trigger == "schedule" {
        let selected: std::collections::HashSet<String> =
            requested_ids.iter().map(|id| id.to_string()).collect();
        let expected: std::collections::HashSet<String> = expected_ids.into_iter().collect();
        if selected != expected {
            return Err("Список ботов в копии не совпадает с настройками расписания.".into());
        }
    }

    let packages: Vec<String> = input.bots.iter().map(|bot| bot.markdown.clone())
        .chain(std::iter::once(input.all_bots_text.clone()))
        .collect();
    run_backup_secret_check(&root, &packages)?;

    let index_path = backup_file(&root, "backups/index.json")?;
    let index_bytes = backup(&index_path)?;
    let mut index: BackupIndex = match &index_bytes {
        Some(bytes) => serde_json::from_slice(bytes)
            .map_err(|e| format!("backups/index.json повреждён: {e}"))?,
        None => BackupIndex { backups: Vec::new() },
    };
    if index.backups.iter().any(|entry| entry.folder == input.folder) {
        return Err("Для этой минуты уже есть копия. Повтори через минуту.".into());
    }
    let folder_path = backup_file(&root, &format!("backups/{}/manifest.json", input.folder))?
        .parent().unwrap().to_path_buf();
    if folder_path.exists() {
        return Err("Папка копии уже существует, создание отменено.".into());
    }

    let git = Git::new(&root);
    backup_git_preflight(&git)?;
    let backups_dir = root.join("backups");
    let tree_snapshot = snapshot_backup_tree(&backups_dir)?;
    let config_snapshot = backup(&config_path)?;
    let manifest_bots: Vec<Value> = input.bots.iter().map(|bot| json!({
        "id": bot.id,
        "name": bot.name,
        "file": bot.file,
    })).collect();
    let manifest = json!({
        "createdAt": input.created_at,
        "trigger": input.trigger,
        "bots": manifest_bots,
        "dataUpdatedAt": input.data_updated_at,
    });
    let write_result = (|| -> Result<(), String> {
        fs::create_dir_all(&folder_path)
            .map_err(|e| format!("Не удалось создать папку резервной копии: {e}"))?;
        for bot in &input.bots {
            let path = backup_file(&root, &format!("backups/{}/{}", input.folder, bot.file))?;
            fs::write(path, &bot.markdown)
                .map_err(|e| format!("Не удалось записать пакет «{}»: {e}", bot.file))?;
        }
        let all_path = backup_file(&root, &format!("backups/{}/all-bots.md", input.folder))?;
        fs::write(all_path, &input.all_bots_text)
            .map_err(|e| format!("Не удалось записать общий пакет: {e}"))?;
        let manifest_path = backup_file(&root, &format!("backups/{}/manifest.json", input.folder))?;
        fs::write(&manifest_path, serde_json::to_string_pretty(&manifest).unwrap() + "\n")
            .map_err(|e| format!("Не удалось записать manifest.json: {e}"))?;

        index.backups.insert(0, BackupIndexEntry {
            folder: input.folder.clone(),
            created_at: input.created_at.clone(),
            trigger: input.trigger.clone(),
            bot_count: input.bots.len(),
        });
        index.backups.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        let removed: Vec<BackupIndexEntry> = if index.backups.len() > config.keep {
            index.backups.split_off(config.keep)
        } else {
            Vec::new()
        };
        for entry in removed {
            let old_dir = backup_file(&root, &format!("backups/{}/manifest.json", entry.folder))?
                .parent().unwrap().to_path_buf();
            if old_dir.exists() {
                fs::remove_dir_all(old_dir)
                    .map_err(|e| format!("Не удалось удалить старую копию «{}»: {e}", entry.folder))?;
            }
        }
        let index_text = serde_json::to_string_pretty(&index)
            .map_err(|e| format!("Не удалось обновить индекс копий: {e}"))? + "\n";
        fs::write(&index_path, &index_text)
            .map_err(|e| format!("Не удалось записать индекс копий: {e}"))?;
        if input.trigger == "schedule" {
            config.last_scheduled_run_at = Some(input.created_at.clone());
        } else {
            config.last_manual_run_at = Some(input.created_at.clone());
        }
        let updated_config = serde_json::to_string_pretty(&config)
            .map_err(|e| format!("Не удалось обновить время последней копии: {e}"))? + "\n";
        fs::write(&config_path, updated_config)
            .map_err(|e| format!("Не удалось сохранить время последней копии: {e}"))?;
        Ok(())
    })();
    if let Err(error) = write_result {
        rollback_backup_folder(&root, &input.folder, &tree_snapshot);
        restore_optional_file(&config_path, &config_snapshot);
        return Err(error);
    }

    let validation = match run_script(&root, Script::Validate, None) {
        Ok(result) => result,
        Err(error) => {
            rollback_backup_folder(&root, &input.folder, &tree_snapshot);
            restore_optional_file(&config_path, &config_snapshot);
            return Err(format!("Копия не прошла проверку данных; запись отменена:\n{error}"));
        }
    };
    if !validation.ok {
        rollback_backup_folder(&root, &input.folder, &tree_snapshot);
        restore_optional_file(&config_path, &config_snapshot);
        return Err(format!(
            "Копия не прошла проверку данных; запись отменена:\n{}",
            short(&format!("{}\n{}", validation.stdout, validation.stderr), 1200)
        ));
    }
    if let Err(error) = git.add_backup_tree() {
        git.unstage_backup_changes();
        rollback_backup_folder(&root, &input.folder, &tree_snapshot);
        restore_optional_file(&config_path, &config_snapshot);
        return Err(error);
    }
    let staged = match git.staged() {
        Ok(paths) => paths,
        Err(error) => {
            git.unstage_backup_changes();
            rollback_backup_folder(&root, &input.folder, &tree_snapshot);
            restore_optional_file(&config_path, &config_snapshot);
            return Err(error);
        }
    };
    let unexpected: Vec<&String> = staged.iter().filter(|path| !allowed_commit_path(path)).collect();
    if !unexpected.is_empty() {
        git.unstage_backup_changes();
        rollback_backup_folder(&root, &input.folder, &tree_snapshot);
        restore_optional_file(&config_path, &config_snapshot);
        return Err(format!("В индекс попали посторонние файлы: {}.", unexpected.iter().map(|p| p.as_str()).collect::<Vec<_>>().join(", ")));
    }
    if staged.is_empty() {
        rollback_backup_folder(&root, &input.folder, &tree_snapshot);
        restore_optional_file(&config_path, &config_snapshot);
        return Err("Для коммита резервной копии не найдено файлов.".into());
    }
    let message = format!("Резервная копия ботов: {}, ботов {}", &input.created_at[..16].replace('T', " "), input.bots.len());
    if let Err(error) = git.commit(&message) {
        git.unstage_backup_changes();
        rollback_backup_folder(&root, &input.folder, &tree_snapshot);
        restore_optional_file(&config_path, &config_snapshot);
        return Err(format!("Коммит резервной копии не удался; запись отменена: {error}"));
    }
    let commit = git.head().ok();
    match git.push() {
        Ok(_) => Ok(BackupOutcome {
            outcome: GitOutcome {
                ok: true,
                message: format!("Создана копия ботов: {}.", input.bots.len()),
                details: vec![format!("Коммит {} отправлен в origin/master.", commit.clone().unwrap_or_default())],
                commit,
                pushed: true,
            },
            config: serde_json::to_string_pretty(&config).unwrap() + "\n",
            index: serde_json::to_string_pretty(&index).unwrap() + "\n",
        }),
        Err(error) => Ok(BackupOutcome {
            outcome: GitOutcome {
                ok: false,
                message: "Копия сохранена локально, не отправлена.".into(),
                details: vec![error],
                commit,
                pushed: false,
            },
            config: serde_json::to_string_pretty(&config).unwrap() + "\n",
            index: serde_json::to_string_pretty(&index).unwrap() + "\n",
        }),
    }
}

/// Прочитать markdown-файл из каталога резервов после проверки его безопасного пути.
#[tauri::command]
pub fn read_backup_file(
    file: String,
    app: AppHandle,
    state: State<AppState>,
) -> Result<String, String> {
    require_unlocked(&state)?;
    let root = find_project(&config_dir(&app)?)?;
    let path = backup_file(&root, &file)?;
    fs::read_to_string(path).map_err(|e| format!("Не удалось открыть файл копии: {e}"))
}

/// Записать нажатия в notes.json, проверить данные, пересобрать dist, commit и push.
#[tauri::command]
pub fn save_notes_and_publish(
    actions_json: String,
    app: AppHandle,
    state: State<AppState>,
) -> Result<GitOutcome, String> {
    require_unlocked(&state)?;
    let _guard = state.busy.lock().unwrap();
    let root = find_project(&config_dir(&app)?)?;
    let git = Git::new(&root);
    let mut details: Vec<String> = Vec::new();

    let branch = git.branch()?;
    if branch != "master" {
        return Err(format!("Текущая ветка «{branch}», а сохранять можно только в master."));
    }
    let before = git.changes()?;
    let pending_backups = reserved_backup_changes(&git, &root)?;
    if !pending_backups.is_empty() {
        return Err(format!(
            "Незавершённые изменения резервных копий:\n{}",
            backup_change_names(&pending_backups).join("\n")
        ));
    }
    let blocking = blocking_changes(&before);
    if !blocking.is_empty() {
        return Err(format!(
            "В папке проекта есть чужие незакоммиченные изменения, сохранение отменено:\n{}",
            blocking.join("\n")
        ));
    }
    let notes_dirty_before = before.iter().any(|c| c.path == "src/data/notes.json" && c.code != "??");
    if notes_dirty_before {
        return Err("src/data/notes.json уже изменён и не закоммичен. Сохранение отменено, чтобы не смешать изменения.".into());
    }

    let notes_path = data_file(&root, "src/data/notes.json")?;
    let dist_path = root.join("dist/index.html");
    let notes_backup = backup(&notes_path)?;
    let dist_backup = backup(&dist_path)?;

    // 1. применить нажатия
    let applied = run_script(&root, Script::DesktopApplyWrite, Some(&actions_json))?;
    let parsed: serde_json::Value = serde_json::from_str(&applied.stdout).unwrap_or(serde_json::Value::Null);
    if !applied.ok {
        restore(&notes_path, &notes_backup);
        return Err(format!("Не удалось применить нажатия: {}", short(&format!("{} {}", applied.stdout, applied.stderr), 600)));
    }
    let n_applied = parsed.get("applied").and_then(|a| a.as_array()).map(|a| a.len()).unwrap_or(0);
    if let Some(skipped) = parsed.get("skipped").and_then(|a| a.as_array()) {
        for s in skipped {
            let id = s.get("noteId").and_then(|x| x.as_str()).unwrap_or("?");
            let reason = s.get("reason").and_then(|x| x.as_str()).unwrap_or("");
            details.push(format!("Пропущено {id}: {reason}"));
        }
    }
    let written = parsed.get("written").and_then(|w| w.as_bool()).unwrap_or(false);
    if !written {
        return Ok(GitOutcome {
            ok: false,
            message: "Ни одно нажатие не применилось, записывать нечего.".into(),
            details,
            commit: None,
            pushed: false,
        });
    }
    details.push(format!("Применено нажатий: {n_applied}."));

    // 2. проверка данных и пересборка dist
    for script in [Script::Validate, Script::Tsc, Script::ViteBuild] {
        let out = run_script(&root, script, None)?;
        if !out.ok {
            restore(&notes_path, &notes_backup);
            restore(&dist_path, &dist_backup);
            return Err(format!(
                "Не прошла {}. Изменения в notes.json отменены.\n{}",
                script.title(),
                short(&format!("{}\n{}", out.stdout, out.stderr), 1200)
            ));
        }
    }
    details.push("Данные проверены, dist/index.html пересобран.".into());

    // 3. проверка: изменены только разрешённые файлы
    let after = git.changes()?;
    let blocking = blocking_changes(&after);
    if !blocking.is_empty() {
        restore(&notes_path, &notes_backup);
        restore(&dist_path, &dist_backup);
        return Err(format!(
            "После сборки изменились лишние файлы, коммит отменён, notes.json возвращён:\n{}",
            blocking.join("\n")
        ));
    }

    // 4. git add только разрешённых файлов
    let changed_allowed: Vec<String> = after
        .iter()
        .filter(|c| ALLOWED_COMMIT_FILES.contains(&c.path.as_str()))
        .map(|c| c.path.clone())
        .collect();
    if changed_allowed.iter().any(|p| p == "src/data/notes.json") {
        git.add("src/data/notes.json", false)?;
    }
    if changed_allowed.iter().any(|p| p == "dist/index.html") {
        git.add("dist/index.html", true)?;
    }
    let staged = git.staged()?;
    let foreign: Vec<&String> = staged.iter().filter(|p| !ALLOWED_COMMIT_FILES.contains(&p.as_str())).collect();
    if !foreign.is_empty() {
        return Err(format!(
            "В индексе git есть посторонние файлы: {}. Коммит отменён.",
            foreign.iter().map(|s| s.as_str()).collect::<Vec<_>>().join(", ")
        ));
    }
    if staged.is_empty() {
        return Ok(GitOutcome {
            ok: false,
            message: "Изменений для коммита нет.".into(),
            details,
            commit: None,
            pushed: false,
        });
    }

    // 5. commit
    let confirmed = parsed
        .get("applied")
        .and_then(|a| a.as_array())
        .map(|a| a.iter().filter(|x| x.get("action").and_then(|k| k.as_str()) == Some("confirm")).count())
        .unwrap_or(0);
    let count_kind = |kind: &str| -> usize {
        parsed
            .get("applied")
            .and_then(|a| a.as_array())
            .map(|a| a.iter().filter(|x| x.get("action").and_then(|k| k.as_str()) == Some(kind)).count())
            .unwrap_or(0)
    };
    let returned = count_kind("return");
    let sent = count_kind("send");
    let unsent = count_kind("unsend");
    let dismissed = count_kind("dismiss");
    let restored = count_kind("restore");
    let mut parts: Vec<String> = Vec::new();
    if confirmed > 0 { parts.push(format!("подтверждено {confirmed}")); }
    if returned > 0 { parts.push(format!("возвращено {returned}")); }
    if sent > 0 { parts.push(format!("отправлено на исправление {sent}")); }
    if unsent > 0 { parts.push(format!("отменено отправок {unsent}")); }
    if dismissed > 0 { parts.push(format!("отклонено {dismissed}")); }
    if restored > 0 { parts.push(format!("возвращено из архива {restored}")); }
    let only_confirm = sent == 0 && unsent == 0 && dismissed == 0 && restored == 0;
    let only_send = confirmed == 0 && returned == 0 && dismissed == 0 && restored == 0;
    let message = if only_confirm {
        format!("Подтверждения замечаний (десктоп): подтверждено {confirmed}, возвращено {returned}")
    } else if only_send {
        format!("Замечания ботам на исправление (десктоп): {}", parts.join(", "))
    } else {
        format!("Замечания (десктоп): {}", parts.join(", "))
    };
    if let Err(e) = git.commit(&message) {
        return Err(format!("Коммит не удался: {e}"));
    }
    let commit = git.head().ok();
    details.push(format!("Коммит {} создан: {}", commit.clone().unwrap_or_default(), staged.join(", ")));

    // 6. push
    match git.push() {
        Ok(_) => {
            details.push("Отправлено в origin/master.".into());
            Ok(GitOutcome {
                ok: true,
                message: "Сохранено и отправлено в git.".into(),
                details,
                commit,
                pushed: true,
            })
        }
        Err(e) => {
            details.push(e);
            Ok(GitOutcome {
                ok: false,
                message: "Коммит создан на этом компьютере, но отправить в git не удалось. Нажми «Обновить» позже или сообщи.".into(),
                details,
                commit,
                pushed: false,
            })
        }
    }
}

/// git pull --ff-only origin master. Данные интерфейс перечитывает сам после ответа.
#[tauri::command]
pub fn refresh_from_git(app: AppHandle, state: State<AppState>) -> Result<GitOutcome, String> {
    require_unlocked(&state)?;
    let _guard = state.busy.lock().unwrap();
    let root = find_project(&config_dir(&app)?)?;
    let git = Git::new(&root);
    let branch = git.branch()?;
    if branch != "master" {
        return Err(format!("Текущая ветка «{branch}», а обновлять можно только master."));
    }
    let before = git.changes()?;
    let blocking = blocking_changes(&before);
    if !blocking.is_empty() {
        return Err(format!(
            "В папке проекта есть чужие незакоммиченные изменения, обновление отменено:\n{}",
            blocking.join("\n")
        ));
    }
    let head_before = git.head().unwrap_or_default();
    let out = git.pull_ff_only()?;
    let head_after = git.head().unwrap_or_default();
    let message = if head_before == head_after {
        "Обновлений нет, данные перечитаны с диска.".to_string()
    } else {
        format!("Получены обновления: {head_before} → {head_after}. Данные перечитаны.")
    };
    Ok(GitOutcome {
        ok: true,
        message,
        details: if out.is_empty() { vec![] } else { vec![short(&out, 600)] },
        commit: Some(head_after),
        pushed: false,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn legacy_backup_timestamp_migrates_to_scheduled_field() {
        let config: BackupConfig = serde_json::from_value(json!({
            "enabled": false,
            "days": ["fri"],
            "time": "22:30",
            "bots": "all",
            "keep": 12,
            "lastRunAt": "2026-12-11T22:30:00+03:00"
        }))
        .unwrap();
        assert_eq!(
            config.last_scheduled_run_at.as_deref(),
            Some("2026-12-11T22:30:00+03:00")
        );
        assert_eq!(config.last_manual_run_at, None);
        let saved = serde_json::to_value(config).unwrap();
        assert!(saved.get("lastRunAt").is_none());
        assert!(saved.get("lastScheduledRunAt").is_some());
        assert!(saved.get("lastManualRunAt").is_some());
    }
}
