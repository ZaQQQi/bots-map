//! Команды, которые вызывает интерфейс. Запись и git доступны только после ввода PIN.

use crate::gitops::{blocking_changes, Git, ALLOWED_COMMIT_FILES};
use crate::nodeops::{run_script, Script};
use crate::pin::{PinStore, UnlockResult};
use crate::project::{data_file, find_project};
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};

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
    Ok(ProjectData {
        bots: read("src/data/bots.json")?,
        notes: read("src/data/notes.json")?,
        reports: read("src/data/reports.json")?,
        skills,
    })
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
