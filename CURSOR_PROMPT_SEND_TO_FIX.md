# Доработка: кнопка «Отправить на исправление» (десктоп «Карта ботов»)

Пользователь Di — мужчина, говорит только по-русски. Коммит и HANDOFF пиши по-русски.

## Что делает доработка

Di в десктоп-приложении может отправить замечание боту на исправление:

1. На карточках со статусом «Новое» (`new`) и «В работе» (`in_progress`) в десктопе есть кнопка **«Отправить на исправление»**. Над списком есть **«Отправить все новые (N)»**. Открывается маленький диалог с необязательным комментарием.
2. Нажатие ставит статус **`sent`** (подпись **«Отправлено ботам»**, янтарный бейдж), поле **`sentAt`** (ISO-время с поясом, например `2026-12-04T21:57:00+03:00`) и, если Di написал комментарий, **`fixRequest`**. Как и подтверждения, нажатия копятся локально до кнопки «Сохранить в git». После отправки внизу появляется подсказка с кнопками «Сохранить в git» и «Отменить».
3. Пока нет **`dispatchedAt`**, на карточке `sent` есть **«Отменить отправку»**: статус возвращается в `new`. Если отправка ещё не сохранена в git, она просто убирается из несохранённых. Если уже сохранена, добавляется несохранённое действие `unsend`.
4. Рутина передачи (её делает заказчик, в этом промпте её нет) на push в ZaQQQi/bots-map ищет `status == "sent"` без `dispatchedAt`, пишет боту, ставит `dispatchedAt` и `status: "in_progress"`, коммитит.
5. Порядок статусов: `new` → `sent` → `in_progress` → `fixed` → `confirmed` (confirmed только Di). Есть ещё `rejected`.
6. Веб-версия (`dist/index.html` по file://) только показывает статус «Отправлено ботам», кнопок отправки там нет.

Десктопный коммит по-прежнему содержит только `src/data/notes.json` и `dist/index.html`. Изменилось только сообщение коммита, если были отправки: `Замечания ботам на исправление (десктоп): отправлено на исправление N[, отменено отправок M]`. Если были только подтверждения и возвраты, сообщение прежнее.

## Как замечание связано с ботом (для рутины передачи)

- `notes[].botId` — id узла бота в `src/data/bots.json` → `nodes[].id`. `null` — общее замечание.
- Адресат = `botId`, а для общего замечания — `nachalnika` (Начальника).
- В `bots.json` у каждого узла с `type: "bot"` добавлено поле **`agentId`** — id агента (UUID). Значения взяты из таблицы в `WEEKLY_UPDATE.md`, раздел 2. `npm run validate` проверяет, что `agentId` есть у всех 12 ботов, имеет вид UUID и не повторяется.
- Алгоритм рутины: взять `note.botId ?? "nachalnika"`, найти `bots.nodes.find(n => n.id === адресат).agentId`, написать этому агенту.
- Очередь рутины: `notes.filter(n => n.status === "sent" && !n.dispatchedAt)`. После отправки боту рутина ставит `dispatchedAt` (ISO с поясом) **и** `status: "in_progress"` одним коммитом. Если `dispatchedAt` есть, а статус `sent`, валидация выдаст ошибку.
- Если Di снова отправит замечание из `in_progress`, `dispatchedAt` снимается, а `sentAt` обновляется, и рутина передаст его ещё раз.

Сейчас 7 замечаний `new`: n-002, n-004 (Начальника), n-005 (Почта), n-006 (общее → Начальника), n-015, n-016, n-017 (Wallet). Данные `notes.json` этой доработкой не меняются.

## Готовые файлы

Лежат в `D:\Progect\Bots Map\design\send-to-fix\` и повторяют структуру проекта. Скопируй их поверх файлов проекта (пути совпадают):

- `src/lib/noteRules.mjs`, `src/lib/noteRules.d.mts` — статус `sent`, действия `send` и `unsend`, `GENERAL_NOTE_RECIPIENT`, `SENDABLE_STATUSES`;
- `src/types.ts` — `NoteStatus` + `sent`; `Note.sentAt`, `Note.dispatchedAt`, `Note.fixRequest`; `BotNodeData.agentId`;
- `src/lib/confirmations.ts` — массовая отправка, отмена последнего нажатия целиком, «Отменить отправку»;
- `src/lib/journal.ts`, `src/lib/dates.ts` — подпись «Отправлено ботам», порядок, адресат, формат даты со временем;
- `src/components/NoteCard.tsx` — кнопка и диалог отправки, блок «Отправлено на исправление … адресат …», «Отменить отправку»;
- `src/components/NotesView.tsx` — фильтр и счётчик «Отправлено ботам», «Отправить все новые»;
- `src/components/OpenNotesCounter.tsx`, `src/components/Sidebar.tsx` — `sent` входит в открытые;
- `src/components/UndoToast.tsx` — подсказка после отправки с «Сохранить в git»;
- `src/journal.css` — стили;
- `scripts/validate-data.mjs` — проверки `sent`, `sentAt`, `dispatchedAt`, `fixRequest`, `agentId`;
- `src-tauri/src/commands.rs` — сообщение коммита;
- `src/data/bots.json` — `agentId` у 12 ботов (добавлено по одному полю в строку узла, остальное не менялось);
- `dist/index.html` — пересобранная веб-версия;
- `README.md`, `WEEKLY_UPDATE.md` — описание (новый раздел 1.5 в WEEKLY_UPDATE.md);
- `screens/` — скриншоты, в коммит не идут.

## Сначала проверь состояние

```powershell
cd "D:\Progect\Bots Map"
git status --short
git log --oneline -3
```

Готовый код сделан от HEAD `8765a4f` («Подтверждения замечаний (десктоп): подтверждено 10, возвращено 0»). Ожидается чистая рабочая папка; допустимы неотслеживаемые `CURSOR_PROMPT_*.md` и папки в `design/`. Если HEAD новее, сравни `src/data/notes.json` и код: если менялись те же файлы (`noteRules.mjs`, `NoteCard.tsx`, `NotesView.tsx`, `confirmations.ts`, `validate-data.mjs`, `commands.rs`, `bots.json`), не перезаписывай вслепую, а перенеси правки вручную. Если есть чужие незакоммиченные изменения, остановись и напиши Di.

## Копирование

```powershell
cd "D:\Progect\Bots Map"
$src = "design\send-to-fix"
foreach ($f in @("README.md","WEEKLY_UPDATE.md","dist\index.html","scripts\validate-data.mjs","src-tauri\src\commands.rs","src\data\bots.json","src\types.ts","src\journal.css","src\components\NoteCard.tsx","src\components\NotesView.tsx","src\components\OpenNotesCounter.tsx","src\components\Sidebar.tsx","src\components\UndoToast.tsx","src\lib\confirmations.ts","src\lib\dates.ts","src\lib\journal.ts","src\lib\noteRules.d.mts","src\lib\noteRules.mjs")) {
  Copy-Item "$src\$f" $f -Force
}
```

## Проверка

```powershell
npm run validate
npx tsc --noEmit -p .
npm run build
npm run desktop:build
git status --short
```

- `validate`: «Данные bots.json прошли валидацию». Предупреждение про `notesOpen` в отчёте допустимо.
- После `npm run build` в `git status` для `dist/index.html` не должно быть отличий от скопированного (если есть, оставь пересобранный).
- `desktop:build`: собрать `src-tauri\target\release\bots-map-desktop.exe`. Запусти его. Должен появиться экран PIN. **PIN за Di не вводи и не задавай**; `pin.json` не трогай. **Не нажимай «Отправить на исправление» и «Сохранить в git» в настоящем приложении**: это изменит `notes.json` и отправит данные в git. Интерфейс кнопок проверен на копии (скриншоты в `design\send-to-fix\screens\`). Закрой приложение.

## Git

- Один коммит: `Десктоп: отправка замечаний ботам на исправление (статус sent)`.
- Добавь перечисленные выше файлы, `dist/index.html` через `git add -f dist/index.html` и этот промпт `CURSOR_PROMPT_SEND_TO_FIX.md`. Не добавляй `src-tauri/target`, exe, установщики, `pin.json`, `design/`.
- Перед коммитом `git diff --cached --stat`: `src/data/notes.json` меняться не должен.
- Один `git push origin master`, без `--force`.

## HANDOFF (по-русски, коротко)

Коммит и подтверждение push; от какого HEAD переносилось; результаты validate, tsc, build, desktop:build; появился ли экран PIN; имена статуса и полей (`sent`, `sentAt`, `dispatchedAt`, `fixRequest`, `bots.json → nodes[].agentId`); как откатиться (`git revert <хэш>`).
