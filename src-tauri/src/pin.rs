//! PIN при входе. Хранится только хеш argon2id (с солью) в папке данных приложения
//! в профиле пользователя, не в репозитории.

use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use rand_core::OsRng;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

pub const MAX_ATTEMPTS: u32 = 5;
/// Пауза после каждых 5 неверных попыток, секунды (растёт: 60, 120, 240 … до 15 минут)
const BASE_LOCK_SECS: u64 = 60;
const MAX_LOCK_SECS: u64 = 900;

#[derive(Serialize, Deserialize, Default)]
struct PinFile {
    version: u32,
    /// PHC-строка argon2id: алгоритм, параметры, соль и хеш
    hash: String,
    #[serde(default)]
    failed: u32,
    /// unix-время окончания паузы
    #[serde(default)]
    locked_until: u64,
    /// сколько раз уже назначалась пауза (для роста паузы)
    #[serde(default)]
    lockouts: u32,
}

pub struct PinStore {
    path: PathBuf,
}

#[derive(Debug, PartialEq)]
pub enum UnlockResult {
    Ok,
    Wrong { attempts_left: u32 },
    Paused { seconds: u64 },
    NotConfigured,
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

pub fn pin_format_ok(pin: &str) -> bool {
    (4..=8).contains(&pin.len()) && pin.chars().all(|c| c.is_ascii_digit())
}

impl PinStore {
    pub fn new(dir: &Path) -> Self {
        PinStore { path: dir.join("pin.json") }
    }

    fn load(&self) -> Option<PinFile> {
        let text = fs::read_to_string(&self.path).ok()?;
        serde_json::from_str(&text).ok()
    }

    fn save(&self, f: &PinFile) -> Result<(), String> {
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("не удалось создать папку данных: {e}"))?;
        }
        let text = serde_json::to_string_pretty(f).map_err(|e| e.to_string())?;
        let tmp = self.path.with_extension("json.tmp");
        fs::write(&tmp, text).map_err(|e| format!("не удалось записать файл PIN: {e}"))?;
        fs::rename(&tmp, &self.path).map_err(|e| format!("не удалось сохранить файл PIN: {e}"))?;
        Ok(())
    }

    pub fn configured(&self) -> bool {
        self.load().map(|f| !f.hash.is_empty()).unwrap_or(false)
    }

    /// Секунд до конца паузы (0 — паузы нет) и сколько попыток осталось до паузы.
    pub fn status(&self) -> (u64, u32) {
        match self.load() {
            Some(f) => {
                let left = f.locked_until.saturating_sub(now());
                (left, MAX_ATTEMPTS.saturating_sub(f.failed % MAX_ATTEMPTS))
            }
            None => (0, MAX_ATTEMPTS),
        }
    }

    fn hash_pin(pin: &str) -> Result<String, String> {
        let salt = SaltString::generate(&mut OsRng);
        Argon2::default()
            .hash_password(pin.as_bytes(), &salt)
            .map(|h| h.to_string())
            .map_err(|e| format!("не удалось посчитать хеш PIN: {e}"))
    }

    fn verify(hash: &str, pin: &str) -> bool {
        match PasswordHash::new(hash) {
            Ok(parsed) => Argon2::default().verify_password(pin.as_bytes(), &parsed).is_ok(),
            Err(_) => false,
        }
    }

    /// Первый запуск: задать PIN. Если PIN уже задан — отказ (сначала сброс удалением файла).
    pub fn setup(&self, pin: &str) -> Result<(), String> {
        if self.configured() {
            return Err("PIN уже задан.".into());
        }
        if !pin_format_ok(pin) {
            return Err("PIN — от 4 до 8 цифр.".into());
        }
        self.save(&PinFile { version: 1, hash: Self::hash_pin(pin)?, ..Default::default() })
    }

    pub fn unlock(&self, pin: &str) -> UnlockResult {
        let mut f = match self.load() {
            Some(f) if !f.hash.is_empty() => f,
            _ => return UnlockResult::NotConfigured,
        };
        let t = now();
        if f.locked_until > t {
            return UnlockResult::Paused { seconds: f.locked_until - t };
        }
        if Self::verify(&f.hash, pin) {
            f.failed = 0;
            f.locked_until = 0;
            f.lockouts = 0;
            let _ = self.save(&f);
            return UnlockResult::Ok;
        }
        f.failed += 1;
        if f.failed % MAX_ATTEMPTS == 0 {
            let secs = (BASE_LOCK_SECS << f.lockouts.min(4)).min(MAX_LOCK_SECS);
            f.lockouts += 1;
            f.locked_until = t + secs;
            let _ = self.save(&f);
            return UnlockResult::Paused { seconds: secs };
        }
        let _ = self.save(&f);
        UnlockResult::Wrong { attempts_left: MAX_ATTEMPTS - (f.failed % MAX_ATTEMPTS) }
    }

    pub fn change(&self, old: &str, new: &str) -> Result<(), String> {
        if !pin_format_ok(new) {
            return Err("Новый PIN — от 4 до 8 цифр.".into());
        }
        match self.unlock(old) {
            UnlockResult::Ok => {}
            UnlockResult::Wrong { attempts_left } => {
                return Err(format!("Текущий PIN неверный. Осталось попыток: {attempts_left}."))
            }
            UnlockResult::Paused { seconds } => {
                return Err(format!("Слишком много неверных попыток. Подожди {seconds} с."))
            }
            UnlockResult::NotConfigured => return Err("PIN ещё не задан.".into()),
        }
        let mut f = self.load().ok_or("файл PIN не читается")?;
        f.hash = Self::hash_pin(new)?;
        self.save(&f)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmpdir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("bm-pin-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn format() {
        assert!(pin_format_ok("1234"));
        assert!(pin_format_ok("12345678"));
        assert!(!pin_format_ok("123"));
        assert!(!pin_format_ok("123456789"));
        assert!(!pin_format_ok("12a4"));
    }

    #[test]
    fn setup_unlock_change() {
        let s = PinStore::new(&tmpdir("a"));
        assert!(!s.configured());
        assert_eq!(s.unlock("1234"), UnlockResult::NotConfigured);
        assert!(s.setup("12").is_err());
        s.setup("4321").unwrap();
        assert!(s.configured());
        assert!(s.setup("5555").is_err());
        assert_eq!(s.unlock("0000"), UnlockResult::Wrong { attempts_left: 4 });
        assert_eq!(s.unlock("4321"), UnlockResult::Ok);
        s.change("4321", "987654").unwrap();
        assert_eq!(s.unlock("4321"), UnlockResult::Wrong { attempts_left: 4 });
        assert_eq!(s.unlock("987654"), UnlockResult::Ok);
        // в файле нет самого PIN
        let text = fs::read_to_string(&s.path).unwrap();
        assert!(!text.contains("987654"));
        assert!(text.contains("argon2id"));
    }

    #[test]
    fn lockout_after_five() {
        let s = PinStore::new(&tmpdir("b"));
        s.setup("1111").unwrap();
        for i in (1..5).rev() {
            assert_eq!(s.unlock("2222"), UnlockResult::Wrong { attempts_left: i });
        }
        match s.unlock("2222") {
            UnlockResult::Paused { seconds } => assert!(seconds > 0),
            r => panic!("{r:?}"),
        }
        // даже верный PIN во время паузы не пускает
        assert!(matches!(s.unlock("1111"), UnlockResult::Paused { .. }));
        // пауза переживает перезапуск (хранится в файле)
        let s2 = PinStore::new(s.path.parent().unwrap());
        assert!(s2.status().0 > 0);
    }
}
