# Еженедельное обновление «Карты ботов»

Инструкция для рутины (Начальника) и для человека. Делать раз в неделю, в пятницу утром (Минск, UTC+3). Цель: актуальные данные по ботам и рутинам, дата обновления, новый отчёт, свежие замечания.

Правила, которые действуют всегда:

- Секретов в файлах нет: ключи, пароли, приватные ключи, сид-фразы, адреса кошельков, вебхуки, почты, chat id. Валидатор ловит самые частые шаблоны, но проверять глазами всё равно нужно.
- Ничего не включать, не ставить на паузу и не запускать у ботов. Карта только описывает состояние. Сканер «X посты» не запускать и не трогать.
- Выдумывать нельзя. Если по рутине нет свежих сведений, оставить прежний статус и написать в `note`, от какой даты он. Если статус неизвестен, ставить `unknown`.
- В git попадают только `src/data/bots.json`, `src/data/reports.json`, `src/data/notes.json` (и код, если Di просил). Один коммит, один `git push origin master`.
- `dist/` в git не идёт, его только пересобираем.

## 1. Файлы данных (всё в `src/data/`)

| Файл | Что внутри | Кто правит |
| --- | --- | --- |
| `bots.json` | боты, сервисы, связи, рутины, разделы, туры | каждую пятницу |
| `reports.json` | история еженедельных отчётов | каждую пятницу: новая запись сверху массива или снизу, порядок не важен |
| `notes.json` | замечания: ошибки, предложения, улучшения, риски | каждую пятницу: новые записи и смена статусов |

### 1.1. `bots.json` — что меняется каждую неделю

- `meta.updatedAt` — дата обновления, строка `YYYY-MM-DD` (пятница). В шапке показывается как «Обновлено: 4 декабря 2026».
- `meta.updatedBy` — кто обновил, например `"Начальника"`.
- `nodes[].state` (`active` | `idle` | `dormant`), `nodes[].lastActivity` (`YYYY-MM-DD`), `nodes[].lastActivityNote` — коротко, что бот делал последним.
- `routines[]` — статус и расписание:
  `status` (`active` | `paused` | `unknown`), `pausedSince` (`YYYY-MM-DD` или `null`), `lastRun` (`YYYY-MM-DD` или `null`), `since`, `nextRun` (необязательные), `schedule` (текст по-русски), `cron` (строка или `null`), `times` (`["08:00"]`), `window` или `null`, `note` (одна строка).
- Новый бот: объект в `nodes` + позиции в `sections[].layout` нужных разделов + рёбра. Новая рутина: запись в `routines` с `botId` и тот же id в `nodes[].routines` бота. Подробности: README.md.
- Поле `meta.generatedAt` не менять: это дата первой сборки.

### 1.2. `reports.json`

```json
{
  "reports": [
    {
      "id": "2026-12-04",
      "date": "2026-12-04",
      "kind": "weekly",
      "periodFrom": "2026-11-28",
      "periodTo": "2026-12-04",
      "title": "Неделя 28 ноября — 4 декабря",
      "summary": "Одна-две фразы: главное за неделю.",
      "totals": {
        "bots": 12, "botsActive": 7, "botsIdle": 1, "botsDormant": 4,
        "routinesActive": 6, "routinesPaused": 18, "routinesUnknown": 1,
        "notesOpen": 7
      },
      "highlights": ["Итог 1 по-русски.", "Итог 2."],
      "changes": [
        {
          "type": "routine_paused",
          "botId": "pochta",
          "routineId": "r_pochta_inbox",
          "title": "Короткий заголовок",
          "text": "Что именно изменилось, одной-двумя фразами."
        }
      ],
      "spend": {
        "periodLabel": "неделя до 4 декабря",
        "items": [
          { "botId": "zhurnal", "label": "Журнал", "percent": 38 },
          { "label": "Остальные", "percent": 62 }
        ],
        "note": "Доли от общего расхода Grok Bot."
      },
      "notesOpened": ["n-009"],
      "notesResolved": ["n-004"]
    }
  ]
}
```

Поля:

- `id` = `date` (формат `YYYY-MM-DD`), один отчёт на дату. `kind`: `initial` (первый снимок) или `weekly`.
- `periodFrom`/`periodTo` — период недели, `periodTo` не позже `date`, `date` не позже `meta.updatedAt`.
- `totals` — снимок счётчиков на дату отчёта. Для отчёта с `date` = `meta.updatedAt` валидатор сверяет все числа с `bots.json` и `notes.json` и падает при расхождении. Числа проще взять из вывода `weekly-diff` (п. 3, шаг 7).
- `highlights` — итоги пунктами (минимум один).
- `changes[].type`: `bot_added`, `bot_removed`, `bot_state`, `routine_added`, `routine_removed`, `routine_paused`, `routine_resumed`, `schedule_changed`, `link_changed`, `other`. `botId` и `routineId` должны существовать в `bots.json`, кроме `bot_removed` и `routine_removed` (их уже нет). Если указаны оба, рутина обязана принадлежать этому боту. Для `routine_*` нужен `routineId`, для `bot_*` нужен `botId`. Если изменений не было, `changes: []`.
- `spend` — расход по ботам или `null`, если данных нет. `percent` от 0 до 100.
- `notesOpened` / `notesResolved` — id замечаний из `notes.json`: что записано и что закрыто за неделю.

### 1.3. `notes.json`

```json
{
  "notes": [
    {
      "id": "n-009",
      "date": "2026-12-04",
      "botId": "wallet",
      "routineId": null,
      "type": "error",
      "severity": "medium",
      "status": "new",
      "title": "Коротко, до 140 символов",
      "text": "Что найдено, где видно, что предлагается. Без секретов.",
      "resolvedAt": null
    }
  ]
}
```

- `id` вида `n-001`, дальше по порядку, не переиспользовать.
- `type`: `error` (ошибка), `suggestion` (предложение), `improvement` (улучшение), `risk` (риск).
- `severity`: `low` | `medium` | `high`.
- `status`: `new` | `in_progress` | `resolved` | `rejected`.
- `botId`: id бота или `null` для общего замечания. `routineId`: id рутины или `null`; если задан, `botId` обязан быть ботом этой рутины.
- `resolvedAt`: `null`, пока статус `new` или `in_progress`; дата `YYYY-MM-DD`, когда `resolved` или `rejected`.
- Закрытые замечания не удалять: история остаётся в разделе «Замечания».
- Замечание заводить только по тому, что реально видно: в данных, в переписке бота, в коде. Если не уверен, не заводить.

## 2. Откуда брать данные

У ботов нет единого живого списка рутин. Первоначально `bots.json` собрали из переписки ботов и их отчётов (инвентаризация 08.11, отчёты до 02.12). Тем же способом обновляем.

Инструменты:

1. Переписки ботов: `ReadTranscript` с параметром `in` = id бота (последние сообщения, назад постранично через `before`) и `SearchTranscripts` с `in` = id бота и `after` = дата прошлого обновления. Читать за период с прошлой пятницы. Искать: слова «пауза», «включ», «рутин», «расписание», «Automation … completed», вызовы `UpdateRoutine`, сообщения Di про включить/выключить, отчёты о запусках, ошибки.
2. Рутины самого Начальника: блок `automation_status` в его собственном контексте (там id, расписания и статусы). Если обновление делает исполнитель, это нужно передать ему в задаче.
3. Расход: `CheckSubscriptionUsage` с `breakdown: ["bot"]` и `period: "this_week"` (лимит сбрасывается по пятницам около 18:09, поэтому в пятницу утром это неделя «до сих пор»). Брать только доли в процентах. Если инструмент не дал данных, в отчёте `spend: null`.
4. Свежие итоги от самих ботов, если Di что-то присылал в чат Начальника: переписка этого чата тоже источник.
5. ПК Di: `Shell` с `machineId` ПК (Windows PowerShell). Только для git, npm и копирования файлов.

Id ботов (для `in`):

| Бот | id узла в bots.json | id агента |
| --- | --- | --- |
| Начальника | `nachalnika` | `f31552f6-ebf9-4032-8c51-106dd2341842` |
| спросилка | `sprosilka` | `17c46776-d8b0-4adc-8f0d-aff58dd40377` |
| Маня ВайбКодир Журнал | `zhurnal` | `220f42c7-e667-4457-a2cd-652fa82597e6` |
| Wallet | `wallet` | `2a3e9d2a-f42d-431d-91d1-172a9a9e81a2` |
| Почта | `pochta` | `4dbbb361-c8ac-45e7-9d3d-cbcfe97671d7` |
| Обзор | `obzor` | `756cc95d-b087-4ef0-8278-66065b262dcc` |
| Маня ВайбКодир Боты | `boty` | `77b0a62c-6b4e-4047-a2a5-c3a65c8dd2de` |
| OpenMarket BOT | `openmarket_bot` | `7b555fdd-847d-4cf2-affb-ebd4e580cf1f` |
| Индикаторы | `indikatory` | `7b9c57d1-f664-4498-b2c3-c3c0aff18cac` |
| Маня ВайбКодир График | `grafik` | `e97bae78-8143-42ca-997d-55a7cd9dec44` |
| X слежение | `x_slezh` | `f1fd2963-d99a-4450-ba22-96bc451f2889` |
| X посты | `x_posty` | `fe35c6c9-bd3e-4994-9412-bde523d89ab3` |

## 3. Порядок обновления (пятница утром)

Все команды на ПК идут через Shell с `machineId` ПК. Ошибки `NativeCommandError` у `git` в PowerShell — это обычный вывод в stderr, смотреть нужно на `$LASTEXITCODE` и на текст. В Windows PowerShell 5 нет `&&`, команды разделять `;`.

1. Проверить, что на ПК чисто и актуально:
   ```powershell
   cd "D:\Progect\Bots Map"
   git status --short
   git pull --ff-only origin master
   git log --oneline -1
   ```
   Если `git status` не пустой, остановиться и написать Di (не править чужие незакоммиченные изменения).
2. Забрать три файла данных на box. Скопировать их в папку внутри домашней папки (инструменты копирования ходят только туда), затем `CopyToBox`:
   ```powershell
   $d = "$env:USERPROFILE\bm-sync"; New-Item -ItemType Directory -Force $d | Out-Null
   Copy-Item "D:\Progect\Bots Map\src\data\bots.json","D:\Progect\Bots Map\src\data\reports.json","D:\Progect\Bots Map\src\data\notes.json" $d
   ```
   Положить на box в рабочую копию `/workspace/bots-map/app/src/data/` и сохранить прежний `bots.json` как `/workspace/bots-map/prev-bots.json` (для сравнения).
3. Собрать свежие сведения (раздел 2) по каждому из 12 ботов и по рутинам. Записать для себя: что изменилось с прошлой пятницы.
4. Обновить `bots.json` на box: статусы рутин, расписания, `pausedSince`, `lastRun`, `state` и `lastActivity` ботов, новые боты и рутины, `meta.updatedAt` = дата этой пятницы, `meta.updatedBy`. Не терять форму файла: правки точечные, остальное не трогать.
5. Проверить на box: `cd /workspace/bots-map/app` и `npm run validate`.
6. Обновить `notes.json`: сменить статусы по тому, что узнали (например `resolved` с `resolvedAt`), добавить новые замечания с новыми id. Для замечаний, решённых за неделю, статус и `resolvedAt` обязательны.
7. Получить цифры и черновик изменений: `node scripts/weekly-diff.mjs /workspace/bots-map/prev-bots.json`. Скрипт печатает JSON: `totals` (без изменений вставляются в отчёт) и `changes` (заготовки с типами; тексты можно улучшить, ничего не выдумывая).
8. Добавить в `reports.json` новый отчёт (раздел 1.2). `totals` взять из вывода шага 7 (`notesOpen` скрипт считает по `notes.json`, поэтому шаг 6 делается раньше шага 7). В `notesOpened` и `notesResolved` перечислить id.
9. Снова `npm run validate` на box. Исправить, пока не пройдёт.
10. Вернуть три файла на ПК: `CopyFromBox` каждый файл в `$env:USERPROFILE\bm-sync\in\` (например `C:\Users\<имя>\bm-sync\in\bots.json`), затем:
    ```powershell
    $in = "$env:USERPROFILE\bm-sync\in"
    Copy-Item "$in\bots.json","$in\reports.json","$in\notes.json" "D:\Progect\Bots Map\src\data\" -Force
    Remove-Item "$env:USERPROFILE\bm-sync" -Recurse -Force
    ```
    Файлы должны быть в UTF-8 без BOM.
11. На ПК проверить и собрать:
    ```powershell
    cd "D:\Progect\Bots Map"
    npm run validate
    npm run build
    git diff --stat
    ```
    В diff должны быть только три файла данных. Если нет, остановиться и разобраться.
12. Коммит и push:
    ```powershell
    git add src/data/bots.json src/data/reports.json src/data/notes.json
    git commit -m "Еженедельное обновление: 4 декабря 2026"
    git push origin master
    git log --oneline -1
    git status -sb
    ```
    В сообщении коммита подставить дату пятницы по-русски.
13. Итог Di одним коротким сообщением по-русски: дата обновления, что изменилось (3–6 пунктов), сколько замечаний открыто, ссылка на разделы «Отчёты» и «Замечания» (`file:///D:/Progect/Bots%20Map/dist/index.html#/reports`). Если шаг не удался, написать, на каком и почему, без повторных попыток отправки и без правок вне трёх файлов.

Если за неделю ничего не изменилось, всё равно обновить `meta.updatedAt` и добавить отчёт с `changes: []` и пометкой «изменений нет» в `summary`.
