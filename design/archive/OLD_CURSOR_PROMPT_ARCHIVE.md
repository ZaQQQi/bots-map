# Подтверждение замечаний и «Архив замечаний»

Пользователь Di — мужчина, говорит только по-русски. Все тексты интерфейса, сообщение коммита, README и HANDOFF пиши по-русски.

## Что нужно Di

Когда замечание исправлено, оно получает статус **«Исправлено»**. Di открывает карточку и нажимает **«Подтверждаю»**, после чего замечание уходит в новый раздел **«Архив замечаний»** и пропадает из основного списка «Замечания» и из счётчиков открытых. Если исправление не помогло, есть кнопка **«Не исправлено, вернуть»** (с обязательным комментарием): замечание снова «В работе».

Приложение статическое и открывается по `file://`, поэтому нажатие надо надёжно доставить в `src/data/notes.json` через пятничную рутину. Выбранный способ:

1. Нажатие мгновенно применяется в приложении и хранится в `localStorage` браузера (оверлей поверх `notes.json`).
2. Один раз Di выбирает папку проекта (`D:\Progect\Bots Map`) кнопкой «Выбрать папку проекта». Хэндл папки хранится в IndexedDB. Дальше каждое нажатие приложение дописывает в `inbox\confirmations.json` (File System Access API).
3. Запасной путь: кнопка «Скачать подтверждения» (файл `bots-map-confirmations.json` в «Загрузки»).
4. Пятничная рутина запускает `node scripts/apply-confirmations.mjs --write`: скрипт читает `inbox\confirmations.json` и файлы из «Загрузки», меняет `notes.json` (`confirmed`, `confirmedAt`, `returns`, `appliedActions`) и идемпотентен. После push рутина запускает `--prune`.

Рабочий код, данные и скрины уже собраны и проверены в копии приложения (headless Chromium, `file://`). Они лежат в `design/archive/`. Твоя задача: перенести их в проект, пересобрать, сверить со скринами и закоммитить. Логику заново не придумывай.

## Сначала проверь состояние репозитория

`git status --short` и `git log --oneline -3`. Ожидается чистое дерево и последний коммит `fdac7c8` (или новее, если Di что-то менял). Если в `src/` есть чужие незакоммиченные изменения, не затирай их: вмешай правки по смыслу и напиши в HANDOFF.

## Сначала открой картинки (обязательно, как изображения)

Скрины в `design/archive/screens/`. Даты «Обновлено: 4 декабря 2026» на части скринов сняты на тестовой копии данных (применённое подтверждение требует `updatedAt` не раньше даты нажатия). В проект тестовые данные не переносятся: в реальных данных `meta.updatedAt` остаётся `2026-12-02`.

- `@design/archive/screens/notes-fixed-card.png` — «Замечания»: карточка n-008 «Исправлено» с кнопками «Подтверждаю» и «Не исправлено, вернуть», счётчики «8 открыто / 1 ждут подтверждения / 7 новых», фильтр «Исправлено, ждёт подтверждения»
- `@design/archive/screens/notes-after-confirm.png` — после «Подтверждаю»: карточка ушла, в меню «Замечания 7» и «Архив замечаний 1»
- `@design/archive/screens/archive.png` — «Архив замечаний» с подтверждённой карточкой и кнопкой «Вернуть в работу»
- `@design/archive/screens/archive-return-form.png` — форма возврата с комментарием
- `@design/archive/screens/notes-after-return.png` — после возврата: статус «В работе»
- `@design/archive/screens/archive-after-apply.png` — после пятничного применения: подтверждение уже в данных, без пометки «ждёт записи в данные»
- `@design/archive/screens/file-not-connected.png` — папка проекта ещё не выбрана: предупреждение, кнопки «Выбрать папку проекта» и «Скачать подтверждения», плашка «ждёт записи в данные»
- `@design/archive/screens/file-downloaded.png`, `@design/archive/screens/no-fsa-downloaded.png` — после «Скачать подтверждения» и вариант браузера без доступа к папкам

![Замечания](design/archive/screens/notes-fixed-card.png)
![После подтверждения](design/archive/screens/notes-after-confirm.png)
![Архив](design/archive/screens/archive.png)
![Возврат](design/archive/screens/archive-return-form.png)
![Папка не выбрана](design/archive/screens/file-not-connected.png)

## Правила

- Работай в `D:\Progect\Bots Map`. Новых зависимостей не добавляй.
- Приложение по-прежнему одним файлом `dist/index.html`, работает через `file://` (HashRouter), без сети.
- Секреты в файлы не добавляй: ключи, адреса кошельков, вебхуки, почты, chat id. Токены не печатай.
- `src/data/bots.json` не менять. Папки `design/*` и PNG в них не удаляй. `design/archive/` не правь, кроме добавления в git.
- Не создавай и не коммить `inbox\` и `confirmations.json`: это личные данные нажатий, папка в `.gitignore`.

## Что перенести из `design/archive/`

Из корня проекта в PowerShell (всё кладётся поверх с заменой):

```powershell
Copy-Item "design\archive\src\*" "src\" -Recurse -Force
Copy-Item "design\archive\scripts\*" "scripts\" -Force
Copy-Item "design\archive\package.json" "package.json" -Force
Copy-Item "design\archive\README.md" "README.md" -Force
Copy-Item "design\archive\WEEKLY_UPDATE.md" "WEEKLY_UPDATE.md" -Force
Copy-Item "design\archive\.gitignore" ".gitignore" -Force
```

| Файл | Что в нём |
|---|---|
| `src/lib/noteRules.mjs`, `noteRules.d.mts` | единые правила статусов и применения нажатий; их импортируют и приложение, и скрипты |
| `src/lib/confirmations.ts` | хранилище нажатий: `localStorage`, папка проекта (File System Access, IndexedDB), скачивание |
| `src/lib/journal.ts`, `src/types.ts` | статусы `fixed`/`confirmed`, поля `fixNote`, `confirmedAt`, `returns`, `appliedActions`, счётчики открытых |
| `src/components/NoteCard.tsx`, `ConfirmSyncPanel.tsx`, `UndoToast.tsx`, `ArchiveView.tsx` | новые: карточка с кнопками, панель синхронизации, «Отменить» 10 секунд, раздел «Архив замечаний» |
| `src/components/NotesView.tsx`, `Sidebar.tsx`, `OpenNotesCounter.tsx`, `DetailPanel.tsx`, `ReportsView.tsx`, `src/App.tsx` | фильтры и счётчики, пункт «Архив замечаний», маршрут `/archive`, блок «Подтверждено Di» в отчёте |
| `src/journal.css` | стили этой задачи (`styles.css` не трогать) |
| `src/data/notes.json` | **единственная правка**: n-008 теперь `fixed` + `fixNote`, ждёт подтверждения Di |
| `src/data/reports.json` | **единственная правка**: `totals.notesOpen` 7 → 8 (исправленное считается открытым до подтверждения) |
| `scripts/validate-data.mjs`, `weekly-diff.mjs`, `apply-confirmations.mjs` | валидатор новых статусов и полей; счёт открытых; применение подтверждений (`--write`, `--prune`) |
| `package.json` | добавлены скрипты `confirmations:apply`, `confirmations:prune` |
| `README.md`, `WEEKLY_UPDATE.md` | новые статусы, раздел 1.4 «Подтверждения», шаги 1а и 12а в порядке обновления |
| `.gitignore` | добавлено `inbox/` |

### Проверка, что ничего лишнего не затёрто

`git diff --stat` должен показать только файлы из таблицы. `git diff src/data/bots.json` — пусто. `git diff src/data/notes.json` — изменения только у n-008 (статус и `fixNote`); `git diff src/data/reports.json` — одно число `notesOpen`. Если проект ушёл вперёд, не заменяй файлы целиком, а вмешай правки по смыслу и напиши в HANDOFF.

Если данные на ПК уже поменялись (например, рутина успела обновить `notes.json`), не затирай их: перенеси только перевод n-008 в `fixed` (если он ещё нужен) и пересчитай `notesOpen`.

## Как это устроено (чтобы не сломать)

- Статусы замечаний: `new`, `in_progress`, `fixed` («Исправлено»), `confirmed` («Подтверждено», архив), `rejected`. Статуса `resolved` больше нет. Открытые: `new`, `in_progress`, `fixed`.
- Рутина ставит `fixed` с `resolvedAt` и `fixNote`. `confirmed` ставит только применение нажатия Di (`apply-confirmations.mjs`).
- Маршруты: `#/notes?status=open|all|new|in_progress|fixed|rejected`, `#/archive` (`?type=`, `?bot=`, `?period=all|7|30|month`, `?q=`, `?id=`).
- Действие в файле: `{ id: "a-…", noteId, action: "confirm"|"return", at, date, comment? }`. `confirm` применяется только к `fixed`, `return` к `fixed` и `confirmed`. Id записывается в `notes[].appliedActions`, повтор ничего не делает.
- Если нажатие уже применено (есть в `appliedActions`), приложение убирает его из `localStorage`, поэтому двойного применения нет.
- Валидатор: `confirmed` требует `confirmedAt` (не раньше `resolvedAt`, не позже `meta.updatedAt`); `new`/`in_progress` не имеют `resolvedAt`; `fixed`/`confirmed`/`rejected` обязаны его иметь; `appliedActions` без повторов.

## Приёмка

1. `npm run validate` печатает «Журнал обновлений в порядке: отчётов 1, замечаний 8 (открытых 8), обновлено 2026-12-02.» и «Данные bots.json прошли валидацию.» `npm run build` — без ошибок.
2. Негативные проверки валидатора (выполни и верни файлы: `git checkout -- src/data/notes.json` нельзя, там ожидаемая правка n-008, поэтому верни руками): поставь n-008 `"status": "confirmed"` без `confirmedAt` — сборка падает; поставь любому замечанию `"status": "resolved"` — падает; добавь в текст замечания `test@example.com` — падает.
3. Проверка скрипта на копии: создай временный файл `inbox\confirmations.json` с одним действием `{"version":1,"actions":[{"id":"a-test0001","noteId":"n-008","action":"confirm","at":"2026-12-02T12:00:00+03:00","date":"2026-12-02"}]}`, выполни `node scripts/apply-confirmations.mjs` (сухой прогон: `applied` содержит n-008, ничего не записано), затем **не применяй `--write` к реальным данным**: удали временный файл и папку `inbox`, убедись, что `git status` не показывает `inbox` и `notes.json` без лишних изменений.
4. Открой `dist/index.html#/notes` через `file://`: карточка n-008 «Исправлено» с кнопками, 7 новых, как `notes-fixed-card.png`. Меню: «Замечания 8», «Архив замечаний 0». Если нажимаешь «Подтверждаю» для проверки, потом нажми «Отменить» в плашке (10 секунд) или очисти `localStorage` ключ `bots-map.confirmations.v1`, чтобы Di не получил «подтверждённое» замечание, которое он не подтверждал.
5. Раздел «Архив замечаний» открывается из меню (`#/archive`), пустой архив показывает понятную подсказку.
6. Всё прежнее работает: пять схем, переключатель, тур, счётчики, «Отчёты», поиск Ctrl+K, чувствительные данные, аватарки. Размер `dist/index.html` вырос не больше чем на ~40 КБ.
7. Разовая настройка делается Di руками и тобой не проверяется: «Выбрать папку проекта» открывает системный диалог. Не пытайся выбрать папку за него и не создавай `inbox\confirmations.json` вручную.

## Git

- Один коммит с сообщением: `Подтверждение замечаний и Архив`.
- В коммит входят все перенесённые файлы, этот промпт `CURSOR_PROMPT_ARCHIVE.md`, папка `design/archive/` со скринами и пересобранный `dist/index.html` (он отслеживается в git: `git add -f dist/index.html`). `inbox\` не входит.
- Затем **один** `git push origin master` (репозиторий private `ZaQQQi/bots-map`, `gh` авторизован). Без `--force`. `NativeCommandError` у `git` в PowerShell — просто stderr, смотри на `git status -sb` и `git log origin/master -1`.
- Не печатай токены.

## HANDOFF (по-русски, коротко)

Напиши: коммит и подтверждение push (`git log origin/master -1`); что сделано; результат `validate` и `build`; результат негативных проверок и сухого прогона скрипта; отличия от `design/archive/`, если были, и почему; напомни Di про разовую настройку (открыть `dist/index.html#/notes`, нажать «Выбрать папку проекта», выбрать `D:\Progect\Bots Map`, разрешить запись; в начале новой сессии Chrome может спросить разрешение снова); как откатиться (`git revert <хэш>`).
