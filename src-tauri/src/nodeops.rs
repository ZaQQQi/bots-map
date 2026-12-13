//! Запуск заранее заданных node-скриптов проекта напрямую, без shell.
//! Список скриптов фиксирован в коде; из интерфейса путь или команда не передаются.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

#[derive(Clone, Copy)]
pub enum Script {
    /// применить нажатия к notes.json (действия через stdin)
    DesktopApplyWrite,
    /// проверка данных
    Validate,
    /// проверка типов
    Tsc,
    /// сборка dist/index.html
    ViteBuild,
    /// проверка пакетов резервной копии на секреты (JSON передаётся через stdin)
    CheckBackupSecrets,
}

impl Script {
    fn args(self) -> Vec<&'static str> {
        match self {
            Script::DesktopApplyWrite => vec!["scripts/desktop-apply.mjs", "--write"],
            Script::Validate => vec!["scripts/validate-data.mjs"],
            Script::Tsc => vec!["node_modules/typescript/bin/tsc", "--noEmit"],
            Script::ViteBuild => vec!["node_modules/vite/bin/vite.js", "build"],
            Script::CheckBackupSecrets => vec!["scripts/check-backup-secrets.mjs"],
        }
    }
    pub fn title(self) -> &'static str {
        match self {
            Script::DesktopApplyWrite => "применение нажатий",
            Script::Validate => "проверка данных (validate)",
            Script::Tsc => "проверка типов (tsc)",
            Script::ViteBuild => "сборка dist (vite build)",
            Script::CheckBackupSecrets => "проверка пакетов на секреты",
        }
    }
}

fn node_program() -> PathBuf {
    // На Windows node.exe находится по PATH; можно указать полный путь через BOTS_MAP_NODE.
    if let Ok(p) = std::env::var("BOTS_MAP_NODE") {
        if !p.trim().is_empty() {
            return PathBuf::from(p);
        }
    }
    PathBuf::from("node")
}

pub struct ScriptOutput {
    pub ok: bool,
    pub stdout: String,
    pub stderr: String,
}

pub fn run_script(root: &Path, script: Script, stdin_text: Option<&str>) -> Result<ScriptOutput, String> {
    let mut cmd = Command::new(node_program());
    cmd.args(script.args())
        .current_dir(root)
        .stdin(if stdin_text.is_some() { Stdio::piped() } else { Stdio::null() })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("не удалось запустить node ({}): {e}", script.title()))?;
    if let Some(text) = stdin_text {
        if let Some(mut stdin) = child.stdin.take() {
            stdin
                .write_all(text.as_bytes())
                .map_err(|e| format!("не удалось передать данные скрипту: {e}"))?;
        }
    }
    let out = child.wait_with_output().map_err(|e| format!("node завершился с ошибкой: {e}"))?;
    Ok(ScriptOutput {
        ok: out.status.success(),
        stdout: String::from_utf8_lossy(&out.stdout).to_string(),
        stderr: String::from_utf8_lossy(&out.stderr).to_string(),
    })
}
