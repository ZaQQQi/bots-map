//! Только заранее заданные команды git. Никакого shell: программа `git` запускается напрямую,
//! аргументы фиксированы в коде, пользовательский ввод в аргументы не попадает.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

/// Файлы, которые десктоп имеет право коммитить.
pub const ALLOWED_COMMIT_FILES: [&str; 2] = ["src/data/notes.json", "dist/index.html"];

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Change {
    /// два символа статуса из `git status --porcelain` (например " M", "M ", "??")
    pub code: String,
    pub path: String,
}

pub struct Git {
    root: PathBuf,
}

pub struct Output {
    pub ok: bool,
    pub stdout: String,
    pub stderr: String,
}

impl Git {
    pub fn new(root: &Path) -> Self {
        Git { root: root.to_path_buf() }
    }

    fn run(&self, args: &[&str]) -> Result<Output, String> {
        let mut cmd = Command::new("git");
        cmd.args(args)
            .current_dir(&self.root)
            .env("GIT_TERMINAL_PROMPT", "0")
            .env("GCM_INTERACTIVE", "never")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let out = cmd.output().map_err(|e| format!("не удалось запустить git: {e}"))?;
        Ok(Output {
            ok: out.status.success(),
            stdout: String::from_utf8_lossy(&out.stdout).to_string(),
            stderr: String::from_utf8_lossy(&out.stderr).to_string(),
        })
    }

    fn ok_or_err(&self, args: &[&str], what: &str) -> Result<String, String> {
        let o = self.run(args)?;
        if o.ok {
            Ok(o.stdout)
        } else {
            Err(format!("{what}: {}", clean(&format!("{}{}", o.stdout, o.stderr))))
        }
    }

    pub fn branch(&self) -> Result<String, String> {
        Ok(self.ok_or_err(&["rev-parse", "--abbrev-ref", "HEAD"], "git rev-parse")?.trim().to_string())
    }

    pub fn head(&self) -> Result<String, String> {
        Ok(self.ok_or_err(&["rev-parse", "--short", "HEAD"], "git rev-parse")?.trim().to_string())
    }

    /// Изменения отслеживаемых файлов и неотслеживаемые файлы.
    pub fn changes(&self) -> Result<Vec<Change>, String> {
        let text = self.ok_or_err(
            &["-c", "core.quotepath=off", "status", "--porcelain=v1", "--untracked-files=all"],
            "git status",
        )?;
        Ok(parse_porcelain(&text))
    }

    pub fn pull_ff_only(&self) -> Result<String, String> {
        let o = self.run(&["pull", "--ff-only", "origin", "master"])?;
        if o.ok {
            Ok(clean(&format!("{}{}", o.stdout, o.stderr)))
        } else {
            Err(format!("git pull --ff-only не удался: {}", clean(&format!("{}{}", o.stdout, o.stderr))))
        }
    }

    pub fn pull_rebase(&self) -> Result<String, String> {
        let o = self.run(&["pull", "--rebase", "origin", "master"])?;
        if o.ok {
            Ok(clean(&format!("{}{}", o.stdout, o.stderr)))
        } else {
            Err(format!("git pull --rebase не удался: {}", clean(&format!("{}{}", o.stdout, o.stderr))))
        }
    }

    pub fn ahead_count(&self) -> Result<usize, String> {
        let value = self.ok_or_err(&["rev-list", "--count", "origin/master..HEAD"], "git rev-list")?;
        value.trim().parse::<usize>().map_err(|e| format!("не удалось разобрать число локальных коммитов: {e}"))
    }

    pub fn add(&self, path: &str, force: bool) -> Result<(), String> {
        if !ALLOWED_COMMIT_FILES.contains(&path) {
            return Err(format!("файл «{path}» нельзя добавлять в коммит"));
        }
        let mut args = vec!["add"];
        if force {
            args.push("-f");
        }
        args.push("--");
        args.push(path);
        self.ok_or_err(&args, "git add").map(|_| ())
    }

    pub fn add_backup_config(&self) -> Result<(), String> {
        self.ok_or_err(
            &["add", "--", "src/data/backup-config.json"],
            "git add настроек резервного копирования",
        )
        .map(|_| ())
    }

    pub fn add_backup_tree(&self) -> Result<(), String> {
        // -A нужен, чтобы в резервном коммите учитывались удаления старых копий по retention.
        self.ok_or_err(
            &["add", "-A", "--", "backups/", "src/data/backup-config.json"],
            "git add резервных копий",
        )
        .map(|_| ())
    }

    pub fn unstage_backup_changes(&self) {
        let _ = self.run(&["reset", "--", "backups/", "src/data/backup-config.json"]);
    }

    pub fn restore_backup_changes(&self) -> Result<(), String> {
        self.ok_or_err(
            &["restore", "--source=HEAD", "--staged", "--worktree", "--", "backups/", "src/data/backup-config.json"],
            "git restore резервных копий",
        )
        .map(|_| ())
    }

    pub fn clean_backup_untracked(&self) -> Result<(), String> {
        self.ok_or_err(
            &["clean", "-fd", "--", "backups/", "src/data/backup-config.json"],
            "git clean неотслеживаемых резервных копий",
        )
        .map(|_| ())
    }

    /// Коммит только того, что в индексе. Сообщение формирует приложение.
    pub fn commit(&self, message: &str) -> Result<(), String> {
        self.ok_or_err(&["commit", "-m", message], "git commit").map(|_| ())
    }

    pub fn push(&self) -> Result<String, String> {
        let o = self.run(&["push", "origin", "master"])?;
        if o.ok {
            Ok(clean(&format!("{}{}", o.stdout, o.stderr)))
        } else {
            Err(format!("git push не удался: {}", clean(&format!("{}{}", o.stdout, o.stderr))))
        }
    }

    /// Список файлов, попавших в индекс (после git add).
    pub fn staged(&self) -> Result<Vec<String>, String> {
        let text = self.ok_or_err(
            &["-c", "core.quotepath=off", "diff", "--cached", "--name-only"],
            "git diff --cached",
        )?;
        Ok(text.lines().map(|l| l.trim().to_string()).filter(|l| !l.is_empty()).collect())
    }
}

fn clean(s: &str) -> String {
    s.lines().map(str::trim_end).filter(|l| !l.is_empty()).collect::<Vec<_>>().join("\n")
}

pub fn parse_porcelain(text: &str) -> Vec<Change> {
    let mut v = Vec::new();
    for line in text.lines() {
        if line.len() < 4 {
            continue;
        }
        let code = line[..2].to_string();
        let mut path = line[3..].to_string();
        // переименование: "R  old -> new"
        if let Some(idx) = path.find(" -> ") {
            path = path[idx + 4..].to_string();
        }
        let path = path.trim_matches('"').replace('\\', "/");
        v.push(Change { code, path });
    }
    v
}

/// Проверка перед записью и коммитом: среди отслеживаемых изменённых файлов только разрешённые.
/// Неотслеживаемые файлы (например, CURSOR_PROMPT_*.md) не мешают: приложение их не добавляет.
pub fn blocking_changes(changes: &[Change]) -> Vec<String> {
    changes
        .iter()
        .filter(|c| c.code != "??" && c.code != "!!")
        .filter(|c| !allowed_commit_path(&c.path))
        .map(|c| format!("{} {}", c.code, c.path))
        .collect()
}

pub fn allowed_commit_path(path: &str) -> bool {
    ALLOWED_COMMIT_FILES.contains(&path)
        || path == "src/data/backup-config.json"
        || crate::project::backup_file(Path::new(""), path).is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn sh(dir: &Path, args: &[&str]) -> String {
        let out = Command::new("git")
            .args(["-c", "safe.bareRepository=all"])
            .args(args)
            .current_dir(dir)
            .output()
            .unwrap();
        assert!(out.status.success(), "git {:?}: {}", args, String::from_utf8_lossy(&out.stderr));
        String::from_utf8_lossy(&out.stdout).to_string()
    }

    fn setup(name: &str) -> (PathBuf, PathBuf) {
        let base = std::env::temp_dir().join(format!("bm-git-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let remote = base.join("remote.git");
        let work = base.join("work");
        fs::create_dir_all(&remote).unwrap();
        fs::create_dir_all(work.join("src/data")).unwrap();
        fs::create_dir_all(work.join("dist")).unwrap();
        sh(&remote, &["init", "--bare", "-b", "master"]);
        sh(&work, &["init", "-b", "master"]);
        sh(&work, &["config", "user.name", "test"]);
        sh(&work, &["config", "user.email", "test@example.com"]);
        fs::write(work.join("src/data/notes.json"), "{\n  \"notes\": []\n}\n").unwrap();
        fs::write(work.join("src/data/bots.json"), "{}\n").unwrap();
        fs::write(work.join("dist/index.html"), "<html></html>\n").unwrap();
        fs::write(work.join(".gitignore"), "dist/\n").unwrap();
        sh(&work, &["add", "-A"]);
        sh(&work, &["add", "-f", "dist/index.html"]);
        sh(&work, &["commit", "-m", "init"]);
        sh(&work, &["remote", "add", "origin", remote.to_str().unwrap()]);
        sh(&work, &["push", "-u", "origin", "master"]);
        (work, remote)
    }

    #[test]
    fn porcelain_parsing() {
        let c = parse_porcelain(" M src/data/notes.json\n?? CURSOR_PROMPT_X.md\nR  a.txt -> b.txt\n");
        assert_eq!(c.len(), 3);
        assert_eq!(c[2].path, "b.txt");
        assert_eq!(blocking_changes(&c), vec!["R  b.txt".to_string()]);
        let c2 = parse_porcelain(" M src/App.tsx\n");
        assert_eq!(blocking_changes(&c2).len(), 1);
        assert!(allowed_commit_path("src/data/backup-config.json"));
        assert!(allowed_commit_path("backups/index.json"));
        assert!(allowed_commit_path("backups/2026-12-13_17-30/bot-wallet.md"));
        assert!(!allowed_commit_path("backups/../package.json"));
    }

    #[test]
    fn commit_and_push_allowed_files() {
        let (work, remote) = setup("a");
        let g = Git::new(&work);
        assert_eq!(g.branch().unwrap(), "master");
        fs::write(work.join("src/data/notes.json"), "{\n  \"notes\": [1]\n}\n").unwrap();
        fs::write(work.join("dist/index.html"), "<html>2</html>\n").unwrap();
        let ch = g.changes().unwrap();
        assert!(blocking_changes(&ch).is_empty());
        g.add("src/data/notes.json", false).unwrap();
        g.add("dist/index.html", true).unwrap();
        assert!(g.add("src/data/bots.json", false).is_err());
        let staged = g.staged().unwrap();
        assert_eq!(staged.len(), 2);
        g.commit("Подтверждение замечаний").unwrap();
        g.push().unwrap();
        let log = sh(&remote, &["log", "--oneline", "master"]);
        assert!(log.contains("Подтверждение замечаний"));
        let files = sh(&remote, &["show", "--name-only", "--format=", "master"]);
        assert!(files.contains("dist/index.html"));
    }

    #[test]
    fn refuses_foreign_changes_and_pull() {
        let (work, remote) = setup("b");
        let g = Git::new(&work);
        fs::write(work.join("src/data/bots.json"), "{\"a\":1}\n").unwrap();
        assert_eq!(blocking_changes(&g.changes().unwrap()).len(), 1);

        // изменения на «сервере» подтягиваются pull --ff-only
        let clone = work.parent().unwrap().join("other");
        sh(work.parent().unwrap(), &["clone", remote.to_str().unwrap(), clone.to_str().unwrap()]);
        sh(&clone, &["config", "user.name", "t"]);
        sh(&clone, &["config", "user.email", "t@example.com"]);
        fs::write(clone.join("src/data/notes.json"), "{\n  \"notes\": [2]\n}\n").unwrap();
        sh(&clone, &["commit", "-am", "remote change"]);
        sh(&clone, &["push", "origin", "master"]);
        fs::write(work.join("src/data/bots.json"), "{}\n").unwrap();
        g.pull_ff_only().unwrap();
        assert!(fs::read_to_string(work.join("src/data/notes.json")).unwrap().contains("[2]"));
    }
}
