# Десктоп-приложение «Карта ботов» (Tauri 2) с PIN и архивом замечаний

Пользователь Di — мужчина, говорит только по-русски. Все тексты интерфейса, сообщение коммита, README и HANDOFF пиши по-русски.

**Этот промпт заменяет `CURSOR_PROMPT_ARCHIVE.md`.** Старый промпт переименован в `design/archive/OLD_CURSOR_PROMPT_ARCHIVE.md`, его не выполняй.

## Что нужно Di

Di выбрал десктоп-версию «Карты ботов» на Tauri 2 с PIN при входе. В ней есть всё из архива замечаний: статусы `new`, `in_progress`, `fixed` («Исправлено»), `confirmed` («Подтверждено», архив), кнопки «Подтверждаю» и «Не исправлено, вернуть», раздел «Архив замечаний».

- Десктоп читает данные с диска из `D:\Progect\Bots Map`, а не из вшитой при сборке копии.
- По кнопке «Сохранить в git» приложение само пишет `src/data/notes.json`, пересобирает `dist/index.html`, делает `git add` (только `src/data/notes.json`, а для `dist/index.html` — `git add -f`), `git commit` и `git push origin master` без `--force` через уже авторизованный git на ПК.
- Кнопка «Обновить»: `git pull --ff-only origin master` и перечитать данные.
- Защита: файловый доступ только к папке проекта и только к трём файлам данных; только заранее заданные команды git и node в Rust, без shell; строгая CSP; внешних запросов из интерфейса нет. Перед коммитом проверяется, что изменены только разрешённые файлы, иначе отказ и ошибка.
- PIN при входе: при первом запуске Di задаёт PIN сам (4–8 цифр). Хранится только хеш argon2id с солью в `%APPDATA%\com.botsmap.desktop\pin.json`, не в репозитории. После 5 неверных попыток — пауза (1 минута, дальше растёт до 15 минут). Есть «Сменить PIN» и «Заблокировать». Сброс — удалить файл с хешем (описано в README). Без введённого PIN команды чтения данных с диска, записи и git не работают.
- Веб-версия через `file://` (ярлык на `dist/index.html`) работает для просмотра. Кнопок подтверждения там нет, вместо них подсказка открыть десктоп.
- Пятничная рутина (validate, build, `git add -f dist/index.html`) работает как раньше.

Рабочий код уже собран и проверен в копии приложения. Он лежит в `design/desktop/`. Твоя задача — перенести его в проект, собрать, проверить и закоммитить. Логику заново не придумывай.

## Сначала проверь состояние репозитория

```powershell
cd "D:\Progect\Bots Map"
git status --short
git log --oneline -3
```

Ожидается последний коммит `986745e` («Еженедельное обновление: 4 декабря 2026») или новее. Неотслеживаемыми могут быть `CURSOR_PROMPT_DESKTOP.md`, `design/desktop/`, `design/archive/`. Если в `src/` есть чужие незакоммиченные изменения, не затирай их: вмешай правки по смыслу и напиши в HANDOFF. Если данные на ПК ушли вперёд (новый еженедельный коммит), **не заменяй** `src/data/*.json` целиком: перенеси только миграцию `resolved` → `fixed` (см. ниже).

## Проверь, что установлено для сборки Tauri (только чтением)

Проверено заранее: **Rust (rustup/cargo) на ПК нет, Visual Studio Build Tools нет, WebView2 Runtime есть** (версия 158). Проверь ещё раз:

```powershell
Get-Command cargo,rustc -ErrorAction SilentlyContinue
Test-Path "$env:USERPROFILE\.cargo\bin\cargo.exe"
Test-Path "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
```

Если Rust или Build Tools нет, **ничего не устанавливай сам**. Остановись и попроси Di установить (это его решение):

1. Rust: https://rustup.rs — установщик `rustup-init.exe`, вариант по умолчанию (toolchain stable, host `x86_64-pc-windows-msvc`).
2. Visual Studio Build Tools 2022: https://visualstudio.microsoft.com/visual-cpp-build-tools/ — при установке отметить рабочую нагрузку «Разработка классических приложений на C++» (Desktop development with C++), включая Windows SDK.
3. WebView2 Runtime уже есть; если нет — https://developer.microsoft.com/microsoft-edge/webview2/

После установки Di перезапускает терминал. Затем продолжи с этого места. До установки можно перенести код и выполнить `npm run validate` и `npm run build` (веб-часть), но коммит делай только после успешной сборки десктопа, одним коммитом.

## Сначала открой картинки (обязательно, как изображения)

- `@design/desktop/screens/01-pin-setup.png` — первый запуск: задать PIN и повторить
- `@design/desktop/screens/06-pin-login.png` — вход по PIN
- `@design/desktop/screens/07-pin-wrong.png` — неверный PIN
- `@design/desktop/screens/02-notes-desktop.png` — «Замечания» в десктопе: панель сверху («Десктоп», «Обновить», «Сменить PIN», «Заблокировать»), у исправленных замечаний кнопки «Подтверждаю» и «Не исправлено, вернуть»
- `@design/desktop/screens/04-archive-desktop.png` — «Архив замечаний» после «Подтверждаю», в панели «Не сохранено в git: 1» и кнопка «Сохранить в git»
- `@design/desktop/screens/05-archive-saved.png` — сообщение о результате сохранения
- `@design/desktop/screens/08-web-notes-readonly.png` — веб-версия по `file://`: без кнопок, подсказка открыть десктоп

Скрины с PIN и панелью сняты в headless Chromium с подменой моста Tauri (настоящее окно Tauri на Linux не проверялось).

![PIN](design/desktop/screens/01-pin-setup.png)
![Замечания в десктопе](design/desktop/screens/02-notes-desktop.png)
![Архив](design/desktop/screens/04-archive-desktop.png)

## Правила

- Работай в `D:\Progect\Bots Map`. Новых npm-зависимостей, кроме `@tauri-apps/cli`, не добавляй.
- Секреты в файлы не добавляй: ключи, адреса кошельков, вебхуки, почты, chat id, PIN. Токены не печатай. PIN Di задаёт сам в приложении, ты его не знаешь и не спрашиваешь.
- Не трогай `BekapDeskopWeb`, сканер, `.env`, `state.json`.
- Папки `design/*` не удаляй и не правь, кроме добавления в git.
- Не создавай `pin.json` и не клади его в репозиторий.
- `src-tauri/target/` в git не идёт (есть в `.gitignore`). Бинарники и установщики не коммить.

## Что перенести из `design/desktop/`

Структура повторяет корень проекта. Из корня проекта в PowerShell:

```powershell
Copy-Item "design\desktop\src\*" "src\" -Recurse -Force
Copy-Item "design\desktop\scripts\*" "scripts\" -Force
Copy-Item "design\desktop\src-tauri" ".\" -Recurse -Force
Copy-Item "design\desktop\package.json" "package.json" -Force
Copy-Item "design\desktop\package-lock.json" "package-lock.json" -Force
Copy-Item "design\desktop\README.md" "README.md" -Force
Copy-Item "design\desktop\WEEKLY_UPDATE.md" "WEEKLY_UPDATE.md" -Force
Copy-Item "design\desktop\.gitignore" ".gitignore" -Force
```

| Файл | Что в нём |
|---|---|
| `src-tauri/` (новое) | Rust-код Tauri 2: `src/pin.rs` (PIN, argon2id, пауза), `src/gitops.rs` (только заданные команды git), `src/nodeops.rs` (только заданные node-скрипты), `src/project.rs` (поиск папки проекта, белый список файлов), `src/commands.rs` (команды для интерфейса), `tauri.conf.json` (CSP), иконки, `Cargo.lock` |
| `src/lib/desktop.ts`, `desktopSession.ts`, `boot.ts` | мост к Tauri, состояние PIN и операций, загрузка данных с диска до рендера |
| `src/lib/confirmations.ts` | несохранённые нажатия (оверлей), без записи в `inbox` |
| `src/lib/noteRules.mjs`, `noteRules.d.mts` | общие правила статусов и применения нажатий |
| `src/lib/data.ts`, `journal.ts`, `src/types.ts` | данные можно подменить прочитанными с диска; статусы `fixed`/`confirmed` |
| `src/components/PinScreen.tsx`, `ChangePinDialog.tsx`, `DesktopBar.tsx`, `DesktopGate.tsx` | экран PIN, смена PIN, панель десктопа, загрузка данных после входа |
| `src/components/NoteCard.tsx`, `ConfirmSyncPanel.tsx`, `ArchiveView.tsx`, `NotesView.tsx`, `UndoToast.tsx`, `Sidebar.tsx` и др. | архив замечаний; в вебе кнопки скрыты |
| `src/main.tsx`, `src/App.tsx`, `src/journal.css` | запуск после загрузки данных, экран PIN, стили |
| `scripts/desktop-apply.mjs` | применяет нажатия к `notes.json`, сохраняет CRLF и формат файла |
| `scripts/validate-data.mjs`, `weekly-diff.mjs` | новые статусы; `notesOpen` в последнем отчёте — предупреждение, а не ошибка |
| `src/data/notes.json` | **миграция**: 10 замечаний со статусом `resolved` → `fixed` |
| `src/data/reports.json` | **одна правка**: в отчёте за 2026-12-04 `totals.notesOpen` 7 → 17 (исправленные считаются открытыми до подтверждения) |
| `package.json`, `package-lock.json` | devDependency `@tauri-apps/cli`, скрипты `desktop:dev`, `desktop:build` |
| `README.md`, `WEEKLY_UPDATE.md` | раздел «Десктоп-приложение», PIN и сброс; новый порядок подтверждений |
| `.gitignore` | `src-tauri/target/`, `src-tauri/gen/` |

Старый скрипт `scripts/apply-confirmations.mjs` (подтверждения через `inbox/`) в проект не попал и не нужен: подтверждения теперь делает десктоп.

### Проверка, что ничего лишнего не затёрто

`git diff --stat` должен показать только файлы из таблицы плюс новые. `git diff src/data/bots.json` — пусто. В `notes.json` меняются только статусы `resolved` → `fixed` (10 штук), в `reports.json` — одно число.

## Как это устроено (чтобы не сломать)

- Определение десктопа: есть `window.__TAURI_INTERNALS__`. В браузере по `file://` его нет, поэтому веб работает как раньше, но без кнопок подтверждения.
- Данные: `src/main.tsx` ждёт загрузку, в десктопе после ввода PIN читает три файла с диска через команду `read_project_data` и подменяет данные до показа интерфейса. Если папка проекта не найдена, показываются встроенные данные и предупреждение.
- Папка проекта ищется так: переменная `BOTS_MAP_PROJECT_DIR`, сохранённый путь в папке данных приложения, затем `D:\Progect\Bots Map`. Проверка: `package.json` с `"name": "bots-map"`, есть `src/data/notes.json` и `.git`.
- Команды Rust: `pin_status`, `pin_setup`, `pin_unlock`, `pin_change`, `pin_lock`, `read_project_data`, `save_notes_and_publish`, `refresh_from_git`. Все, кроме статуса и ввода PIN, требуют введённого PIN.
- Сохранение: проверка ветки `master` → проверка чужих изменений → `node scripts/desktop-apply.mjs --write` (действия через stdin) → `validate`, `tsc`, `vite build` → повторная проверка изменённых файлов → `git add -- src/data/notes.json`, `git add -f -- dist/index.html` → проверка индекса → `git commit` → `git push origin master`. При ошибке проверки или сборки `notes.json` и `dist/index.html` возвращаются из резервной копии. Если push не удался, коммит остаётся локально, интерфейс сообщает об этом.
- Разрешённые для коммита файлы: `src/data/notes.json` и `dist/index.html`. Неотслеживаемые файлы (`CURSOR_PROMPT_*.md`, `design/`) не мешают и не добавляются.
- CSP в `tauri.conf.json`: `default-src 'self'`, скрипты только свои (Tauri сам добавляет хеши встроенных скриптов), `connect-src ipc: http://ipc.localhost`, запрещены объекты, фреймы, формы.
- Статусы: `new`, `in_progress`, `fixed`, `confirmed`, `rejected`. `resolved` больше нет.

## Приёмка

1. `npm install` (поставит `@tauri-apps/cli`). `npm run validate` печатает «Журнал обновлений в порядке: отчётов 2, замечаний 17 (открытых 17), обновлено 2026-12-04.» `npm run build` — без ошибок.
2. Rust: `cd src-tauri; cargo test` — 7 тестов проходят (PIN, пауза, git на временном репозитории, белый список файлов). `cd ..`.
3. Десктоп: `npm run desktop:build`. Должны появиться `src-tauri\target\release\bots-map-desktop.exe` и установщик в `src-tauri\target\release\bundle\nsis\`. Если NSIS не скачался (нет сети), собери хотя бы exe: `npm run desktop:build -- --no-bundle`, и напиши в HANDOFF.
4. Ярлык: создай на рабочем столе Di ярлык «Карта ботов (десктоп)» на `D:\Progect\Bots Map\src-tauri\target\release\bots-map-desktop.exe` (или на exe из установленной NSIS-версии, если ставил установщик). Рабочий стол: `[Environment]::GetFolderPath('Desktop')` (может быть в OneDrive). Существующий ярлык веб-версии на `dist/index.html` не трогай.
   ```powershell
   $desk = [Environment]::GetFolderPath('Desktop')
   $ws = New-Object -ComObject WScript.Shell
   $lnk = $ws.CreateShortcut("$desk\Карта ботов (десктоп).lnk")
   $lnk.TargetPath = "D:\Progect\Bots Map\src-tauri\target\release\bots-map-desktop.exe"
   $lnk.WorkingDirectory = "D:\Progect\Bots Map"
   $lnk.Save()
   ```
5. Запусти exe. Должен открыться экран «Первый запуск. Придумай PIN…». **PIN задаёт только Di**: сам PIN не вводи и не придумывай. Попроси Di задать PIN, войти, проверить «Замечания» и «Архив замечаний». Проверку записи в git («Сохранить в git») делай только если Di сам нажмёт кнопку; не нажимай за него и не подтверждай замечания за него.
6. Веб: открой `dist\index.html#/notes` через `file://`. Экрана PIN нет, кнопок «Подтверждаю» нет, есть подсказка про десктоп. Всё прежнее работает: пять схем, тур, счётчики, «Отчёты», поиск Ctrl+K.
7. Негативные проверки (на временной копии репозитория, не в рабочей папке): скопируй проект во временную папку, сделай там локальный bare-remote, измени чужой файл (`src/App.tsx`) и убедись, что сохранение отказывает. Либо запусти `cargo test` — там это уже проверено.

## Git

- Один коммит с сообщением: `Десктоп-приложение на Tauri с PIN и архив замечаний`.
- В коммит входят перенесённые файлы, `src-tauri/` (без `target/` и `gen/`), этот промпт `CURSOR_PROMPT_DESKTOP.md`, `design/desktop/` со скринами, `design/archive/` (там `OLD_CURSOR_PROMPT_ARCHIVE.md`) и пересобранный `dist/index.html` (`git add -f dist/index.html`).
- Перед коммитом `git status --short`: не должно быть `src-tauri/target`, exe, установщиков, `pin.json`.
- Затем **один** `git push origin master` (репозиторий private `ZaQQQi/bots-map`). Без `--force`. `NativeCommandError` у git в PowerShell — просто stderr, смотри `git status -sb` и `git log origin/master -1`.

## HANDOFF (по-русски, коротко)

Напиши: коммит и подтверждение push; что сделано; результаты `validate`, `build`, `cargo test`, `desktop:build`; где лежит exe и установщик, создан ли ярлык; чего не хватало для сборки и что ставил Di; результат миграции `resolved` → `fixed`; отличия от `design/desktop/`, если были; напомни Di: PIN задаётся при первом запуске, сброс — удалить `%APPDATA%\com.botsmap.desktop\pin.json`; как откатиться (`git revert <хэш>`).
