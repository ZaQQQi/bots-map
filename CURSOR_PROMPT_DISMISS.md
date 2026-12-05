# Доработка: кнопка «Не исправлять» (статус dismissed)

Пользователь Di — мужчина, говорит только по-русски. Коммит и HANDOFF пиши по-русски.

## Что делает доработка

Di спросил, что нажать, если замечание исправлять не надо (иначе оно висит постоянно). В десктопе:

1. На карточках со статусом `new`, `sent` (только пока нет `dispatchedAt`) и `in_progress` появляется кнопка **«Не исправлять»**. Комментарий-причина необязателен.
2. Нажатие ставит статус **`dismissed`** (подпись **«Отклонено»**, серый бейдж), поле **`dismissedAt`** (ISO-время с поясом, например `2026-12-04T22:17:00+03:00`) и, если Di написал причину, **`dismissReason`**.
3. Замечание считается закрытым: не входит в счётчик открытых, уходит в **«Архив замечаний»** (рядом с `confirmed`). В архиве есть фильтр «Все в архиве» / «Подтверждено» / «Отклонено».
4. В архиве кнопка **«Вернуть»** возвращает статус `new` и снимает `dismissedAt`, `dismissReason`, а также `sentAt`, `dispatchedAt` и `fixRequest`.
5. Несохранённое нажатие можно отменить тостом (как у «Отправить на исправление»), там же кнопка «Сохранить в git».
6. Новые типы действий в `noteRules.mjs` / `desktop-apply.mjs`: **`dismiss`** и **`restore`**. Валидация: `dismissed` требует `dismissedAt`; у других статусов `dismissedAt` быть не должно; `dismissReason` только у `dismissed`.
7. Сообщение коммита десктопа учитывает «отклонено N» и «возвращено из архива M».
8. Веб-версия только показывает статус и причину, кнопок нет.

Старый статус `rejected` не трогай и не удаляй: это прежний «отклонено» в списке замечаний, не в архиве. Новые «не исправлять» — только `dismissed`.

`notes.json` эта доработка не меняет.

## Предупреждение validate «notesOpen 17 vs 7»

Это не ошибка в `notes.json`. В отчёте `2026-12-04` поле `totals.notesOpen` = 17 — снимок пятницы (тогда 10 замечаний ещё были `fixed` и считались открытыми). После подтверждений Di живой счётчик стал 7. В `scripts/validate-data.mjs` сравнение живого `notesOpen` с отчётом больше не выдаёт предупреждение: отчёт не переписываем. `reports.json` и `notes.json` из-за этого не меняй.

## Пятничная рутина

В `WEEKLY_UPDATE.md` добавлен раздел 1.6 и правки шага 6: рутина статусы `dismissed` не трогает, не переоткрывает такие замечания и не заводит заново то же самое по отчётам ботов. Если бот снова пишет про уже отклонённое — оставить `dismissed`.

## Готовые файлы

Лежат в `D:\Progect\Bots Map\design\dismiss\` и повторяют структуру проекта. Скопируй их поверх файлов проекта (пути совпадают):

- `src/lib/noteRules.mjs`, `src/lib/noteRules.d.mts` — статус `dismissed`, действия `dismiss`/`restore`, `ARCHIVE_STATUSES`, `canDismiss`;
- `src/types.ts` — `NoteStatus` + `dismissed`; поля `dismissedAt`, `dismissReason`;
- `src/lib/confirmations.ts`, `src/lib/journal.ts`;
- `src/components/NoteCard.tsx` — кнопка и диалог «Не исправлять», в архиве «Вернуть»;
- `src/components/NotesView.tsx`, `src/components/ArchiveView.tsx` (фильтр kind), `src/components/Sidebar.tsx`, `src/components/UndoToast.tsx`, `src/components/ConfirmSyncPanel.tsx`;
- `src/journal.css`, `scripts/validate-data.mjs`, `src-tauri/src/commands.rs`;
- `dist/index.html` — пересобранная веб-версия;
- `README.md`, `WEEKLY_UPDATE.md`;
- `screens/` — скриншоты, в коммит не идут.

## Сначала проверь состояние

```powershell
cd "D:\Progect\Bots Map"
git pull --ff-only origin master
git status --short
git log --oneline -3
```

Готовый код сделан от HEAD `babf750` («Десктоп: отправка замечаний ботам на исправление (статус sent)»). Рутина передачи может успеть закоммитить `notes.json` в master — поэтому `git pull --ff-only` обязателен. Если HEAD новее только из-за `notes.json`/`dist/index.html`, копируй код как есть, `notes.json` не перезаписывай. Если менялись те же исходники (`noteRules.mjs`, `NoteCard.tsx`, `ArchiveView.tsx`, `validate-data.mjs`, `commands.rs` и т.д.), не перезаписывай вслепую, а перенеси правки вручную. Если есть чужие незакоммиченные изменения в отслеживаемых файлах, остановись и напиши Di.

Неотслеживаемые допустимы: `CURSOR_PROMPT_*.md` в корне и папки в `design/`. Папка `design\send-to-fix\` уже перенесена в `design\archive\OLD_send-to-fix\` (неотслеживаемая). Не коммить её и не удаляй, если не уверен.

## Копирование

```powershell
cd "D:\Progect\Bots Map"
$src = "design\dismiss"
foreach ($f in @("README.md","WEEKLY_UPDATE.md","dist\index.html","scripts\validate-data.mjs","src-tauri\src\commands.rs","src\types.ts","src\journal.css","src\components\ArchiveView.tsx","src\components\ConfirmSyncPanel.tsx","src\components\NoteCard.tsx","src\components\NotesView.tsx","src\components\Sidebar.tsx","src\components\UndoToast.tsx","src\lib\confirmations.ts","src\lib\journal.ts","src\lib\noteRules.d.mts","src\lib\noteRules.mjs")) {
  Copy-Item "$src\$f" $f -Force
}
```

`src/data/notes.json` не копируй и не меняй.

## Проверка

```powershell
npm run validate
npx tsc --noEmit -p .
npm run build
npm run desktop:build
git status --short
```

- `validate` должен пройти без ошибок и **без предупреждения** про `notesOpen`.
- После `npm run build` оставь пересобранный `dist/index.html`.
- `desktop:build`: собрать `src-tauri\target\release\bots-map-desktop.exe`. Запусти его. Должен появиться экран PIN. **PIN за Di не вводи и не задавай**; `pin.json` не трогай. **Не нажимай «Не исправлять», «Отправить на исправление» и «Сохранить в git» в настоящем приложении**: у Di уже может быть несохранённая отправка (например n-015) в этом окне, её не сбрасывай. Интерфейс кнопок проверен на копии (скриншоты в `design\dismiss\screens\`). Закрой приложение, если открывал сам.

## Git

- Один коммит: `Десктоп: кнопка «Не исправлять» (статус dismissed)`.
- Добавь перечисленные выше файлы, `dist/index.html` через `git add -f dist/index.html` и этот промпт `CURSOR_PROMPT_DISMISS.md`. Не добавляй `src-tauri/target`, exe, установщики, `pin.json`, `design/`, `src/data/notes.json`.
- Перед коммитом `git diff --cached --stat`: `src/data/notes.json` меняться не должен.
- Один `git push origin master`, без `--force`.

## HANDOFF (по-русски, коротко)

Коммит и подтверждение push; от какого HEAD переносилось (после `git pull`); результаты validate (нет предупреждения notesOpen), tsc, build, desktop:build; появился ли экран PIN; имена статуса и полей (`dismissed`, `dismissedAt`, `dismissReason`); что пятничная рутина dismissed не трогает; как откатиться (`git revert <хэш>`).
