# Задача для Cursor Agent: приложение «Карта ботов»

Ты — Cursor Agent. Нужно за одну сессию построить локальное веб-приложение **«Карта ботов»**: интерактивную схему ИИ-помощников (Grok Bot) пользователя Di. Для каждого бота видно, чем он занят, какие у него рутины (расписание, статус «работает» или «на паузе», последняя активность) и кому он передаёт работу. Всё интерфейсное, на русском языке, без английских подписей.

Пользователь Di — мужчина, говорит только по-русски. Все тексты интерфейса, README и комментарии для пользователя пиши по-русски, в мужском роде там, где обращение к нему.

## 1. Что за образец

Образец — видео: панель документации ИТ-инфраструктуры строительной компании. Повтори её стиль и поведение, но вместо серверов показываем ботов. Образец был статической сборкой, которую открывали двойным кликом: `file:///.../dist/index.html#/network`. У нас так же: **собранный `dist/index.html` должен работать при открытии по `file://` без сервера и без интернета.**

Что было в образце и что нужно повторить:
- Тёмная тема, спокойные тона, скруглённые карточки.
- **Левое боковое меню** (ширина ~280 px): название («Карта ботов») с подзаголовком; поле поиска с подсказкой `Ctrl K`; переключатель **«Показывать чувствительные данные — скрыты»** (текст меняется на «показаны»); список разделов с иконками и счётчиками; внизу мелко дата обновления данных.
- **Основная область:** заголовок раздела и описание; **3 карточки-счётчика**; синяя кнопка **«Объяснить схему по шагам»**; **цветная легенда**; ниже граф на React Flow.
- **Граф:** скруглённые карточки-узлы с иконкой, жирным названием и мелким подзаголовком, цвет по категории; **изогнутые рёбра с анимированными точками, бегущими вдоль линии** (показывают, куда идёт работа); при клике на раздел в меню **весь граф заменяется** на граф этого раздела.

## 2. Технологии и ограничения

- **Vite + React + TypeScript**, граф: **`@xyflow/react`** (React Flow, актуальная версия 12).
- Стили: **обычный CSS с переменными** (один файл `src/styles.css` или несколько), без Tailwind. Тёмная тема, без переключателя темы.
- Иконки: `lucide-react` (имена иконок лежат в данных в поле `icon`; если иконки с таким именем нет, показывай запасную `Circle`).
- Маршрутизация: **`HashRouter`** из `react-router-dom` (маршруты `#/all`, `#/trading`, `#/x`, `#/code`, `#/services`, `#/routines`; корень перенаправляет на `#/all`).
- `vite.config.ts`: **`base: './'`**. Чтобы сборка работала по `file://`, используй плагин **`vite-plugin-singlefile`**: JS и CSS должны быть вшиты в один `dist/index.html`. Причина: Chrome не загружает `<script type="module" crossorigin src=...>` с `file://`. Данные `bots.json` импортируй статически (`import data from './data/bots.json'`, включи `resolveJsonModule`), а не через `fetch`.
- Никаких шрифтов и скриптов с CDN: используй системные шрифты (`Inter, "Segoe UI", system-ui, sans-serif`).
- **Запрещено:** бэкенд, авторизация, любые сетевые вызовы (`fetch`, XHR, WebSocket, аналитика, внешние картинки и шрифты), запись данных на диск. Единственное хранилище — `localStorage`, и только для мелких настроек интерфейса (например, свёрнутость меню).
- Секретов в проекте быть не должно. Если в данных что-то помечено `sensitive: true`, это скрывается переключателем (см. п. 7).

## 3. Где создавать проект

- Папка: **`D:\Progect\Bots Map`** (новая, **отдельная от `D:\Progect\Trader Jurnal`**, ту не трогай). Путь содержит пробел: в командах заключай его в кавычки.
- Допустимо выполнить `git init` и первый коммит локально, удалённый репозиторий не создавай.

Структура:

```
Bots Map/
  index.html
  package.json
  vite.config.ts
  tsconfig.json
  README.md
  scripts/validate-data.mjs
  src/
    main.tsx
    App.tsx
    styles.css
    types.ts
    data/bots.json          <- единственный файл с данными (вставь содержимое из конца этого промпта)
    components/
      Sidebar.tsx
      SectionHeader.tsx     (заголовок, описание, 3 счётчика, кнопка тура, легенда)
      BotNode.tsx           (кастомный узел)
      FlowEdge.tsx          (кастомное ребро с бегущими точками)
      GraphView.tsx
      DetailPanel.tsx       (правая панель с подробностями узла)
      TourBar.tsx           (подпись и кнопки режима по шагам)
      CommandPalette.tsx    (поиск Ctrl K)
      RoutinesView.tsx      (таблица и суточная шкала)
    lib/
      data.ts               (типизированный доступ к bots.json, расчёт счётчиков)
      search.ts
```

`package.json`, скрипты: `dev` (vite), `build` (`node scripts/validate-data.mjs && tsc --noEmit && vite build`), `preview` (vite preview), `validate` (`node scripts/validate-data.mjs`).

`scripts/validate-data.mjs` проверяет `src/data/bots.json` и падает с понятным русским сообщением, если: у ребра `source` или `target` не существует среди `nodes`; в `routines` бота или в `sections[].nodeIds`, `tours[].steps[].nodeIds/edgeIds` есть неизвестный id; у рутины `botId` не существует или рутина не перечислена у своего бота; нет `layout` для узла из `nodeIds` раздела с `kind: "graph"`; повторяются id. Это нужно, чтобы бот «Начальника» мог править данные без кода и сразу видеть ошибку.

## 4. Схема данных (`src/data/bots.json`)

Корневые поля:
- `meta`: `title`, `subtitle`, `generatedAt` (дата данных, показывать внизу меню как «Данные от …»), `howToUpdate`, `notes[]` (показывай их в маленьком блоке «О данных» в нижней части меню или в окне по клику на дату).
- `categories[]`: `{id,label,color}`. Цвет карточки узла и пункт легенды берутся отсюда.
- `stateLabels`, `routineStatusLabels`, `edgeKinds`: подписи для интерфейса.
- `sections[]`: `{id,title,icon,kind:"graph"|"routines",tour,description,nodeIds[],layout{nodeId:{x,y}}}`. Раздел с `kind:"graph"` показывает только узлы из `nodeIds` в позициях из `layout` и только те рёбра, у которых оба конца присутствуют. `tour` — id сценария из `tours` или `null`.
- `nodes[]`: `{id,type:"bot"|"service",category,title,subtitle,icon,state:"active"|"idle"|"dormant",lastActivity?,lastActivityNote?,role,does[]?,routines[] (id рутин),fields[{label,value,sensitive}]}`.
- `edges[]`: `{id,source,target,label,kind:"data"|"task"|"notify"|"code"|"infra"|"hub",status:"active"|"idle"|"paused"}`.
- `routines[]`: `{id,botId,title,trigger:"cron"|"webhook"|"webhook+cron"|"email",cron?,schedule (человеческое описание),times[] ("HH:MM", запуски по суткам),window?{from,to,count},status:"active"|"paused"|"unknown",pausedSince?,lastRun?,note,fields[]}`.
- `tours[]`: `{id,title,steps[{nodeIds[],edgeIds[],caption}]}`.

Типы опиши в `src/types.ts`. Все эти данные уже собраны и приведены ниже; **не выдумывай новых ботов, рутин и связей и не меняй смысл** (можно поправить только `layout`, если карточки налезают друг на друга).

## 5. Узлы и рёбра

**Узел (`BotNode`)**, размер около 240×92 px:
- скруглённая карточка (радиус 16 px), тонкая рамка и лёгкая заливка цвета категории;
- слева квадрат с иконкой цвета категории; справа жирное название и мелкий серый подзаголовок (в одну строку с многоточием);
- у ботов: цветная точка состояния (`active` зелёная, `idle` жёлтая, `dormant` серая, подсказка с `stateLabels`) и маленькие значки рутин: «▶ 2» (работают) и «⏸ 3» (на паузе); у сервисов значков нет;
- по клику узел подсвечивается и открывается правая панель `DetailPanel`: роль, список «Чем занят» (`does`), состояние, последняя активность (дата и `lastActivityNote`), его рутины (название, расписание, статус-бейдж, заметка), поля `fields` (с учётом скрытия), входящие и исходящие связи с подписями;
- соединительные точки (handles) невидимые, со всех четырёх сторон; граф не редактируется: узлы нельзя таскать, соединять и удалять (`nodesDraggable={false}`, `nodesConnectable={false}`), но можно двигать и масштабировать холст.

**Ребро (`FlowEdge`)**: кастомный тип рёбер на `getBezierPath`:
- `status: "active"`: цветная линия (цвет категории источника) и 2–3 **анимированные точки**, бегущие вдоль линии (`<circle><animateMotion path=... dur="3s" repeatCount="indefinite"/></circle>`, точки разнесены по фазе);
- `status: "idle"`: тусклая линия и одна медленная точка;
- `status: "paused"`: серая пунктирная линия без точек;
- `kind: "hub"` (Начальника раздаёт задачи): тонкая пунктирная линия с низкой непрозрачностью и без точек, чтобы не забивать схему; при выбранном узле «Начальника» или при подсветке в туре становится заметнее;
- подпись `label` показывается при наведении на ребро и на подсвеченных рёбрах в туре (через `EdgeLabelRenderer`), по умолчанию скрыта, чтобы схема не была перегружена;
- стрелка на конце линии.

Над графом: **легенда** из категорий (цветные кружки с названиями) и справа от неё мини-легенда рёбер («бегущие точки: работает», «серый пунктир: на паузе», «тонкий пунктир: Начальника раздаёт задачи»). В графе: `fitView` при открытии раздела, `Controls` и небольшая `MiniMap` в тёмной теме, фон `Background` с точками.

## 6. Разделы, счётчики и переключение

Разделы: **Все боты, Трейдинг, X, Код, Сервисы, Рутины** (в этом порядке, данные в `sections`). Клик по разделу меняет маршрут и **полностью заменяет граф** (плавное появление ~200 мс, `fitView` заново). В меню у каждого раздела справа число ботов (для «Рутины» число рутин).

**Три карточки-счётчика** над графом (считаются по данным, не хардкодом):
1. «Ботов» — число узлов с `type:"bot"` в разделе (для «Рутины» и «Все боты» — всего), подпись мелко: «работают N · простаивают M» по `state`.
2. «Рутин работает» — рутины со `status:"active"` у ботов этого раздела.
3. «Рутин на паузе» — рутины со `status:"paused"`; если есть `unknown`, добавь мелкую подпись «ещё N не проверено».

Раздел **«Рутины»** (`kind:"routines"`) вместо графа показывает:
- фильтры-чипы «Все / Работают / На паузе / Не проверено» и выпадающий фильтр по боту;
- **таблицу**: Бот, Рутина, Как запускается (cron / по событию / смешанно), Расписание, Статус (цветной бейдж), Последний запуск или «на паузе с…», Заметка;
- под таблицей **суточную шкалу 00:00–24:00**: строка на каждую рутину с `times` или `window`, засечки в моменты запуска, работающие — цветом, паузные — серой штриховкой; рутины без времени (по событию) вынеси в отдельный список «Запускаются по событию»;
- подсветка и прокрутка к рутине, если пришли из поиска.

## 7. Чувствительные данные

В левом меню переключатель **«Показывать чувствительные данные — скрыты»**. По умолчанию **скрыто при каждом открытии** (не сохранять включённое состояние). Всё, что в `fields[]` узлов и рутин имеет `sensitive: true`, при скрытии показывается как «••••••••» (с иконкой замка) и не участвует в поиске; при показе выводится значение. Не-чувствительные поля показываются всегда. Дополнительно: при скрытии названия репозиториев и путей нигде не должны «протекать» в другие тексты (в данных они лежат только в полях с `sensitive:true`).

## 8. Режим «Объяснить схему по шагам»

Кнопка в шапке раздела работает по сценарию `tours` раздела (`section.tour`); если `tour` равен `null`, кнопку не показывай.
- При запуске всё затемняется (узлы и рёбра ~25% непрозрачности).
- На каждом шаге подсвечиваются узлы из `nodeIds` и рёбра из `edgeIds` (яркие, рёбра толще, точки быстрее, подписи рёбер видны), камера плавно перелетает к ним (`fitView` с `nodes`, `duration ~600`, `padding` 0.4).
- Внизу по центру панель `TourBar`: «Шаг N из M», **текстовая подпись шага** (`caption`), кнопки «Назад», «Далее», «Авто» (автопроход, шаг ~4 с, повторное нажатие ставит на паузу) и «Закрыть». Клавиши `←` `→` `Esc` тоже работают.
- На последнем шаге вместо «Далее» кнопка «Готово». Закрытие тура возвращает обычный вид.

## 9. Поиск `Ctrl K`

`Ctrl+K` (и `Cmd+K`, а также клик по полю в меню) открывает окно поиска по центру. Ищем по ботам, сервисам и рутинам: название, подзаголовок, роль, расписание, заметка (без чувствительных значений при скрытии; `ё` и `е` считаются одинаковыми, регистр не важен). Результаты сгруппированы («Боты», «Сервисы», «Рутины»), навигация стрелками, `Enter` выбирает, `Esc` закрывает. Выбор бота или сервиса: перейти в первый раздел, где есть этот узел (приоритет у текущего), выделить его, центрировать и открыть правую панель. Выбор рутины: перейти в раздел «Рутины» и подсветить строку.

## 10. Визуальный стиль

Фон `#0b1020`, поверхности `#111830` и `#161f3d`, границы `rgba(255,255,255,.08)`, текст `#e6e9f2`, второй текст `#8b93ad`, акцент для кнопки `#2563eb` (синяя «Объяснить схему по шагам», с иконкой). Радиусы 12–16 px, мягкие тени. Цвета категорий берутся из `categories[].color`. Интерфейс должен нормально выглядеть на экране 1366×768 и выше.

## 11. README.md (по-русски)

В корне проекта. Разделы: что это; как запустить для разработки (`npm install`, `npm run dev`, адрес из консоли); **как собрать** (`npm run build`, результат — `dist/index.html`, открывается двойным кликом по `file://`, адрес вида `file:///D:/Progect/Bots%20Map/dist/index.html#/all`); **как обновлять данные** (правится только `src/data/bots.json`, затем `npm run validate` и `npm run build`; пошаговые примеры: добавить бота, добавить рутину или поставить на паузу, добавить связь, добавить шаг в сценарий, пометить поле чувствительным; пояснение полей и допустимых значений); как это сможет делать бот «Начальника» без правки кода; чего в проекте нет специально (бэкенда, авторизации, сети, секретов).

## 12. Критерии приёмки (проверь все и отметь в конце ответа)

- [ ] `npm install` и `npm run build` проходят без ошибок и предупреждений TypeScript.
- [ ] `dist/index.html` — один самодостаточный файл; открывается двойным кликом в Chrome по `file://`, тёмная тема, граф рисуется, ошибок в консоли нет; в нём нет ссылок на `http(s)://` ресурсы.
- [ ] Левое меню: название, поиск с `Ctrl K`, переключатель чувствительных данных (по умолчанию «скрыты»), 6 разделов с иконками и счётчиками.
- [ ] Шапка раздела: заголовок, описание, 3 счётчика (посчитанные из данных), синяя кнопка «Объяснить схему по шагам», легенда цветов.
- [ ] Узлы: скруглённые карточки с иконкой, жирным названием, подзаголовком, цветом категории, точкой состояния и значками рутин у ботов.
- [ ] Рёбра изогнутые, у активных бегут точки, у рутин на паузе серый пунктир без точек, у связей «Начальника» тонкий пунктир.
- [ ] Клик по разделу полностью заменяет граф; маршруты `#/all`, `#/trading`, `#/x`, `#/code`, `#/services`, `#/routines` открываются напрямую и после обновления страницы.
- [ ] Клик по узлу открывает правую панель с ролью, рутинами, связями и полями.
- [ ] Режим по шагам: затемнение, подсветка узлов и рёбер по шагам, подпись, «Назад/Далее/Авто/Закрыть», стрелки клавиатуры.
- [ ] `Ctrl K` ищет по ботам, сервисам и рутинам и переходит к найденному.
- [ ] Переключатель чувствительных данных скрывает все поля с `sensitive:true` (по умолчанию скрыты) и их значения не находятся поиском.
- [ ] Раздел «Рутины»: таблица с фильтрами и суточная шкала.
- [ ] Все данные берутся только из `src/data/bots.json`; ничего не захардкожено в компонентах; `npm run validate` ловит битые ссылки.
- [ ] Нет бэкенда, авторизации и сетевых вызовов; README написан по-русски.

В финальном ответе кратко (по-русски) напиши: что сделано, как открыть приложение, что не удалось проверить.

## 13. Данные: содержимое `src/data/bots.json`

Скопируй блок ниже целиком в `src/data/bots.json` (это валидный JSON, ничего не меняй, кроме `layout` при необходимости):

```json
{
 "meta":{"title":"Карта ботов","subtitle":"Кто чем занят: боты Di, их рутины и передача работы","owner":"Di","generatedAt":"2026-12-02","updatedBy":"спросилка","howToUpdate":"Редактируйте только этот файл. Новый бот или сервис добавьте в nodes, связь в edges, рутину в routines и id рутины в routines бота. Для нового узла задайте позицию в layout нужных разделов.","notes":["Живого списка рутин у ботов нет: данные собраны из их переписки и отчётов (инвентаризация 08.11, отчёты до 02.12). Паузы указаны по последнему упоминанию.","Ключей, паролей, адресов кошельков, вебхуков и контактов в файле нет."]},
 "categories":[
  {"id":"hub","label":"Координатор","color":"#f59e0b"},
  {"id":"trading","label":"Трейдинг","color":"#3b82f6"},
  {"id":"social","label":"X и публикации","color":"#06b6d4"},
  {"id":"mail","label":"Почта","color":"#14b8a6"},
  {"id":"code","label":"Код","color":"#8b5cf6"},
  {"id":"helper","label":"Помощники","color":"#ec4899"},
  {"id":"external","label":"Внешний сервис","color":"#64748b"},
  {"id":"infra","label":"Компьютеры","color":"#22c55e"}
 ],
 "stateLabels":{"active":"Работает","idle":"Эпизодически","dormant":"Простаивает"},
 "routineStatusLabels":{"active":"Работает","paused":"На паузе","unknown":"Не проверено"},
 "edgeKinds":{"data":"Данные","task":"Задача","notify":"Уведомление","code":"Код","infra":"Инфраструктура","hub":"Начальника раздаёт задачи"},
 "sections":[
  {"id":"all","title":"Все боты","icon":"LayoutGrid","kind":"graph","tour":"tour_all","description":"Вся картина: 12 ботов, внешние сервисы и компьютеры. Тонкие пунктирные линии от Начальника показывают, что он раздаёт задачи всем; цепочки передачи работы выделены цветом.","nodeIds":["nachalnika","obzor","openmarket_bot","wallet","indikatory","x_slezh","x_posty","pochta","sprosilka","zhurnal","boty","grafik","youtube_ilya","pc","github","cursor","box","openmarket","hyperliquid","telegram","x","buffer","gmail"],"layout":{"nachalnika":{"x":450,"y":0},"obzor":{"x":0,"y":240},"openmarket_bot":{"x":300,"y":240},"wallet":{"x":600,"y":240},"indikatory":{"x":900,"y":240},"x_slezh":{"x":0,"y":480},"x_posty":{"x":300,"y":480},"pochta":{"x":600,"y":480},"sprosilka":{"x":900,"y":480},"zhurnal":{"x":0,"y":720},"boty":{"x":300,"y":720},"grafik":{"x":600,"y":720},"youtube_ilya":{"x":1300,"y":120},"pc":{"x":1300,"y":320},"github":{"x":1300,"y":520},"cursor":{"x":1300,"y":720},"box":{"x":1300,"y":920},"openmarket":{"x":1620,"y":120},"hyperliquid":{"x":1620,"y":280},"telegram":{"x":1620,"y":440},"x":{"x":1620,"y":600},"buffer":{"x":1620,"y":760},"gmail":{"x":1620,"y":920}}},
  {"id":"trading","title":"Трейдинг","icon":"TrendingUp","kind":"graph","tour":"tour_trading","description":"Ролики и посты Ильи превращаются в уровни на графиках и в сделки: Обзор → OpenMarket BOT → Wallet. Ещё сюда приходит выгрузка сделок из Trader Journal.","nodeIds":["youtube_ilya","telegram","nachalnika","pc","github","obzor","wallet","indikatory","openmarket_bot","hyperliquid","box","openmarket"],"layout":{"youtube_ilya":{"x":0,"y":0},"telegram":{"x":0,"y":220},"nachalnika":{"x":0,"y":440},"pc":{"x":330,"y":110},"github":{"x":660,"y":110},"obzor":{"x":990,"y":0},"wallet":{"x":990,"y":260},"indikatory":{"x":990,"y":480},"openmarket_bot":{"x":1320,"y":0},"hyperliquid":{"x":1320,"y":260},"box":{"x":1320,"y":480},"openmarket":{"x":1650,"y":0}}},
  {"id":"x","title":"X","icon":"AtSign","kind":"graph","tour":"tour_x","description":"Слежение за постами и публикации в X. Сейчас почти всё на паузе: Di сам присылает материалы, X посты публикует после его согласия.","nodeIds":["nachalnika","x_slezh","x_posty","box","x","telegram","buffer"],"layout":{"nachalnika":{"x":0,"y":0},"x_slezh":{"x":330,"y":-120},"x_posty":{"x":330,"y":160},"box":{"x":0,"y":300},"x":{"x":660,"y":-120},"telegram":{"x":660,"y":60},"buffer":{"x":660,"y":240}}},
  {"id":"code","title":"Код","icon":"Code2","kind":"graph","tour":"tour_code","description":"Три «Мани» пишут промпты, Di переносит их в Cursor на своём ПК, код уходит в GitHub.","nodeIds":["nachalnika","zhurnal","boty","grafik","pc","cursor","github"],"layout":{"nachalnika":{"x":0,"y":0},"zhurnal":{"x":330,"y":-120},"boty":{"x":330,"y":100},"grafik":{"x":330,"y":320},"pc":{"x":0,"y":200},"cursor":{"x":660,"y":100},"github":{"x":990,"y":100}}},
  {"id":"services","title":"Сервисы","icon":"Plug","kind":"graph","tour":"tour_services","description":"Какие боты каким сервисом и компьютером пользуются: Telegram, X, Gmail, Buffer, OpenMarket, Hyperliquid, GitHub, Cursor, ПК и box.","nodeIds":["pochta","x_slezh","x_posty","wallet","obzor","openmarket_bot","zhurnal","sprosilka","gmail","x","buffer","hyperliquid","youtube_ilya","openmarket","github","telegram","pc","box","cursor"],"layout":{"pochta":{"x":0,"y":0},"x_slezh":{"x":0,"y":160},"x_posty":{"x":0,"y":320},"wallet":{"x":0,"y":480},"obzor":{"x":0,"y":640},"openmarket_bot":{"x":0,"y":800},"zhurnal":{"x":0,"y":960},"sprosilka":{"x":0,"y":1120},"gmail":{"x":520,"y":0},"x":{"x":520,"y":160},"buffer":{"x":520,"y":320},"hyperliquid":{"x":520,"y":480},"youtube_ilya":{"x":520,"y":640},"openmarket":{"x":520,"y":800},"github":{"x":520,"y":960},"telegram":{"x":520,"y":1120},"pc":{"x":1040,"y":320},"box":{"x":1040,"y":640},"cursor":{"x":1040,"y":960}}},
  {"id":"routines","title":"Рутины","icon":"CalendarClock","kind":"routines","tour":null,"description":"Все автоматические задачи ботов: расписание, статус, когда сработала последний раз. Ниже суточная шкала по времени запуска.","nodeIds":[],"layout":{}}
 ],
 "nodes":[
  {"id":"nachalnika","type":"bot","category":"hub","title":"Начальника","subtitle":"Главный бот, раздаёт задачи","icon":"Crown","state":"active","lastActivity":"2026-12-01","lastActivityNote":"Проверил, какие рутины можно перевести на события; ничего не менял","role":"Единая точка входа: раздаёт задачи остальным ботам, следит за расходом лимита и рутинами. Приносит Di только то, где нужно его решение.","does":["Раздаёт задачи другим ботам","Раз в неделю присылает расшифровку расхода лимита","Проверяет рутины и скрипты ботов (сейчас такие проверки на паузе)"],"routines":["r_nach_usage","r_nach_boxcheck","r_nach_wakepc","r_nach_journal_recon","r_nach_inactivity"],"fields":[{"label":"Лимит","value":"Общий лимит с Cursor на тарифе Premium, сброс по пятницам около 18:09 (Минск)","sensitive":false}]},
  {"id":"wallet","type":"bot","category":"trading","title":"Wallet","subtitle":"Торговля по аналитике Ильи","icon":"Wallet","state":"active","lastActivity":"2026-12-02","lastActivityNote":"Разобрал ролик Ильи от 02.12, поставил лимитную заявку по BTC","role":"Автономно торгует на Hyperliquid по аналитике «Крипто Илья» (ролики и посты), ведёт слоты позиций, присылает ежедневную сводку и отчёты в Telegram.","does":["Получает расшифровки роликов от Обзора и посты канала Ильи через вебхук","Ставит и снимает лимитные ордера на Hyperliquid по своим правилам","Шлёт сводку счёта каждый день в 10:00 и отчёты о сделках в Telegram","Запасной наблюдатель за каналом Ильи и счётом работает на box"],"routines":["r_wallet_trade","r_wallet_wallets","r_wallet_sun"],"fields":[{"label":"Скрипты на box","value":"/workspace/hl_bot: наблюдатель канала Ильи и наблюдатель за счётом (только чтение)","sensitive":true},{"label":"Правило","value":"Перед действием сначала смотрит, что уже поставил автоматический запуск, чтобы не было дублей","sensitive":false}]},
  {"id":"obzor","type":"bot","category":"trading","title":"Обзор","subtitle":"Разбор роликов Ильи, PDF","icon":"FileText","state":"active","lastActivity":"2026-12-02","lastActivityNote":"Разослал расшифровку ролика от 02.12 OpenMarket BOT и Wallet","role":"Разбирает новые ролики «Крипто Илья»: делает расшифровку, печатный PDF-обзор и уровни, рассылает полный текст OpenMarket BOT и Wallet.","does":["Запускается по событию, когда с компьютера приходит сигнал о новом ролике","Рассылает расшифровку OpenMarket BOT и Wallet (по частям)","Присылает Di PDF-обзор"],"routines":["r_obzor_video"],"fields":[{"label":"Папки на box","value":"/workspace/hl_bot/subs (расшифровки) и /workspace/ilya_auto (отметки обработанных роликов)","sensitive":true}]},
  {"id":"openmarket_bot","type":"bot","category":"trading","title":"OpenMarket BOT","subtitle":"Линии и уровни на графиках","icon":"LineChart","state":"active","lastActivity":"2026-12-02","lastActivityNote":"Перенёс разметку из ролика 02.12 на вкладки «Разрисовка 2» и «Обзор 2»","role":"Рисует на графиках OpenMarket уровни и зоны из обзоров Ильи и линии открытых сделок Di. Присылает Wallet справку и скрин разметки (не команду на сделки).","does":["Трижды в день сверяет линии сделок на графиках со свежей выгрузкой","Обновляет вкладки с уровнями после каждого ролика","Отправляет Wallet справку со скрином"],"routines":["r_om_recon"],"fields":[{"label":"Вкладки OpenMarket","value":"«Разрисовка», «Разрисовка 2», «Обзор 2» и макет сделок","sensitive":true},{"label":"Выгрузка сделок","value":"Файлы trades_*.json на box, их присылает Trader Journal около 07:50","sensitive":true}]},
  {"id":"indikatory","type":"bot","category":"trading","title":"Индикаторы","subtitle":"Разбор индикаторов, PDF","icon":"Activity","state":"dormant","lastActivity":"2026-11-08","lastActivityNote":"Отвечал на опрос Журнала; PDF делает только по просьбе Di","role":"Объясняет торговые индикаторы и при просьбе собирает PDF-шпаргалки по каждому индикатору.","does":["Разбирает индикаторы по скриншотам","PDF делает только если Di попросил"],"routines":[],"fields":[]},
  {"id":"x_slezh","type":"bot","category":"social","title":"X слежение","subtitle":"Слежение за постами в X","icon":"Radar","state":"dormant","lastActivity":"2026-11-08","lastActivityNote":"Все 4 рутины на паузе с 23.10 по просьбе Di","role":"Следил за постами в X (крипта, акции, инсайдерские кошельки, сигналы краха) и присылал важное в Telegram.","does":["Читает публичные посты X через подключение Grok Bot","Шлёт только важное в Telegram, если нового нет — молчит"],"routines":["r_xs_musk","r_xs_onchain","r_xs_profit","r_xs_crash"],"fields":[{"label":"Скрипт отправки","value":"Один небольшой скрипт отправки в Telegram на box","sensitive":true}]},
  {"id":"x_posty","type":"bot","category":"social","title":"X посты","subtitle":"Тексты и публикации в X","icon":"PenSquare","state":"active","lastActivity":"2026-12-02","lastActivityNote":"Разбирал чужой пост про ботов; автопубликаций нет","role":"Готовит RU+EN треды и картинки для X Di, публикует через Buffer только после его согласия. Автоматические рубрики на паузе с 01.11.","does":["Редактирует присланные Di ссылки, новости и фото","После одобрения публикует через Buffer","Сканер новостей на box остановлен намеренно с 08.11"],"routines":["r_xp_scanner","r_xp_wd_morning","r_xp_daily_morning","r_xp_wd_noon","r_xp_wd_evening","r_xp_sat","r_xp_sun","r_xp_hot"],"fields":[{"label":"Папки на box","value":"/workspace/news-scanner (сканер) и /workspace/x-visuals (картинки)","sensitive":true}]},
  {"id":"pochta","type":"bot","category":"mail","title":"Почта","subtitle":"Сводки писем в Telegram","icon":"Mail","state":"dormant","lastActivity":"2026-11-08","lastActivityNote":"Обе задачи на паузе с 01.11 по просьбе Di","role":"Присылал в Telegram короткие сводки важных писем из Gmail Di и своего ящика Grok Bot; рекламу пропускал.","does":["Читает Gmail только на чтение, ничего не отправляет","Шлёт в Telegram только важное, если нового нет — молчит"],"routines":["r_pochta_gmail","r_pochta_inbox"],"fields":[{"label":"Отметка последнего письма","value":"Файл с меткой времени на box","sensitive":true}]},
  {"id":"zhurnal","type":"bot","category":"code","title":"Маня ВайбКодир Журнал","subtitle":"Trader Journal, промпты для Cursor","icon":"BookOpen","state":"active","lastActivity":"2026-12-02","lastActivityNote":"Готовит промпт 3.4.50 (Whale Monitor, имя кошелька при сохранении)","role":"Отвечает за приложение Trader Journal: разбирает код, пишет промпты для Cursor и принимает отчёты. Di сам переносит промпты в Cursor на своём ПК.","does":["Готовит промпты и ветки для Cursor","Координировал инвентаризацию ботов для переноса наблюдения на Windows","Больше всех тратит лимит среди ботов"],"routines":[],"fields":[{"label":"Репозиторий","value":"ZaQQQi/trader-journal","sensitive":true}]},
  {"id":"boty","type":"bot","category":"code","title":"Маня ВайбКодир Боты","subtitle":"Код торговых ботов и GitHub","icon":"Bot","state":"idle","lastActivity":"2026-11-21","lastActivityNote":"Помогал с интерфейсом Trader Journal и подключением адресов","role":"Пишет код торговых ботов и интерфейсов для Trader Journal, работает с GitHub Di.","does":["Делает бэкап и тег перед правками","Программу без команды Di не перезапускает"],"routines":[],"fields":[]},
  {"id":"grafik","type":"bot","category":"code","title":"Маня ВайбКодир График","subtitle":"Графики и торговый терминал","icon":"CandlestickChart","state":"dormant","lastActivity":"2026-11-09","lastActivityNote":"Почти не используется с 09.11","role":"Делал настольный терминал с графиками и подключением к Hyperliquid. Почти не используется, его работу можно отдать Журналу.","does":["Правил интерфейс терминала и графики TradingView"],"routines":[],"fields":[]},
  {"id":"sprosilka","type":"bot","category":"helper","title":"спросилка","subtitle":"Вопросы, техпомощь, автоответ Telegram","icon":"MessageCircleQuestion","state":"active","lastActivity":"2026-12-02","lastActivityNote":"Отвечает на вопросы Di про локальные модели, Cursor и боты","role":"Общие вопросы и техпомощь. Через вебхук отвечает в Telegram с запасного аккаунта Di.","does":["Отвечает на вопросы и объясняет, как что настроить","Автоответ в Telegram с запасного аккаунта работает по событию"],"routines":["r_sp_autoreply"],"fields":[{"label":"Аккаунт автоответа","value":"Запасной аккаунт Telegram Di, отдельная сессия на box","sensitive":true}]},
  {"id":"youtube_ilya","type":"service","category":"external","title":"YouTube «Крипто Илья»","subtitle":"Источник роликов","icon":"Youtube","state":"active","routines":[],"fields":[],"role":"Канал, по роликам которого работают Обзор, OpenMarket BOT и Wallet."},
  {"id":"telegram","type":"service","category":"external","title":"Telegram","subtitle":"Уведомления и канал Ильи","icon":"Send","state":"active","routines":[],"fields":[],"role":"Сюда боты шлют отчёты Di; с запасного аккаунта читается канал Ильи и работает автоответ."},
  {"id":"x","type":"service","category":"external","title":"X (Twitter)","subtitle":"Чтение и публикации","icon":"AtSign","state":"active","routines":[],"fields":[],"role":"Публичные посты читают X слежение и X посты; публикации идут через Buffer."},
  {"id":"gmail","type":"service","category":"external","title":"Gmail","subtitle":"Почта Di, только чтение","icon":"Inbox","state":"idle","routines":[],"fields":[],"role":"Читает бот Почта (сейчас на паузе)."},
  {"id":"buffer","type":"service","category":"external","title":"Buffer","subtitle":"Публикация в X","icon":"Share2","state":"active","routines":[],"fields":[],"role":"Через него X посты публикуют согласованные треды."},
  {"id":"openmarket","type":"service","category":"external","title":"OpenMarket","subtitle":"Графики с разметкой","icon":"BarChart3","state":"active","routines":[],"fields":[],"role":"Сервис графиков: сюда OpenMarket BOT наносит уровни и линии."},
  {"id":"hyperliquid","type":"service","category":"external","title":"Hyperliquid","subtitle":"Биржа","icon":"Landmark","state":"active","routines":[],"fields":[],"role":"Биржа, где торгует Wallet; данные для графиков и терминала."},
  {"id":"github","type":"service","category":"external","title":"GitHub","subtitle":"Репозитории Di","icon":"Github","state":"active","routines":[],"fields":[{"label":"Репозитории","value":"ZaQQQi/trader-journal, приватный репозиторий обмена файлами между ПК и ботами","sensitive":true}],"role":"Хранит код Trader Journal и служит почтовым ящиком для файлов между ПК и ботами."},
  {"id":"cursor","type":"service","category":"external","title":"Cursor","subtitle":"Редактор с ИИ на ПК","icon":"MousePointer2","state":"active","routines":[],"fields":[],"role":"Здесь по промптам Манек пишется код. Промпты Di переносит сам."},
  {"id":"pc","type":"service","category":"infra","title":"ПК Di","subtitle":"Trader Journal и наблюдатели","icon":"Monitor","state":"active","routines":[],"fields":[{"label":"Что работает","value":"Trader Journal, наблюдатели за роликами и каналом Ильи, выгрузка сделок около 07:50","sensitive":true}],"role":"Основной компьютер Di: на нём Trader Journal и главные наблюдатели."},
  {"id":"box","type":"service","category":"infra","title":"Облачный компьютер (box)","subtitle":"Скрипты ботов","icon":"Server","state":"active","routines":[],"fields":[],"role":"Общий компьютер ботов. Может засыпать по правилам платформы, поэтому главные наблюдатели перенесены на ПК."}
 ],
 "edges":[
  {"id":"e_yt_pc","source":"youtube_ilya","target":"pc","label":"Наблюдатель на ПК замечает новый ролик","kind":"data","status":"active"},
  {"id":"e_pc_github","source":"pc","target":"github","label":"Субтитры и посты кладутся в репозиторий обмена","kind":"data","status":"active"},
  {"id":"e_pc_obzor","source":"pc","target":"obzor","label":"Вебхук: новый ролик","kind":"task","status":"active"},
  {"id":"e_github_obzor","source":"github","target":"obzor","label":"Обзор берёт субтитры из репозитория","kind":"data","status":"active"},
  {"id":"e_obzor_om","source":"obzor","target":"openmarket_bot","label":"Полная расшифровка и уровни","kind":"task","status":"active"},
  {"id":"e_obzor_wallet","source":"obzor","target":"wallet","label":"Полная расшифровка и уровни","kind":"task","status":"active"},
  {"id":"e_om_service","source":"openmarket_bot","target":"openmarket","label":"Рисует уровни и линии сделок","kind":"data","status":"active"},
  {"id":"e_om_wallet","source":"openmarket_bot","target":"wallet","label":"Справка и скрин разметки (не команда)","kind":"notify","status":"active"},
  {"id":"e_tg_pc","source":"telegram","target":"pc","label":"Посты канала Ильи (запасной аккаунт)","kind":"data","status":"active"},
  {"id":"e_github_wallet","source":"github","target":"wallet","label":"Посты Ильи из репозитория, вебхук","kind":"task","status":"active"},
  {"id":"e_wallet_hl","source":"wallet","target":"hyperliquid","label":"Лимитные ордера и стопы","kind":"data","status":"active"},
  {"id":"e_wallet_tg","source":"wallet","target":"telegram","label":"Сводка в 10:00 и отчёты о сделках","kind":"notify","status":"active"},
  {"id":"e_pc_wallet","source":"pc","target":"wallet","label":"Выгрузка сделок Trader Journal, около 07:50","kind":"data","status":"active"},
  {"id":"e_wallet_om","source":"wallet","target":"openmarket_bot","label":"Файл выгрузки для сверки линий","kind":"data","status":"active"},
  {"id":"e_box_wallet","source":"box","target":"wallet","label":"Запасные скрипты-наблюдатели","kind":"infra","status":"idle"},
  {"id":"e_xs_x","source":"x_slezh","target":"x","label":"Читает публичные посты","kind":"data","status":"paused"},
  {"id":"e_xs_tg","source":"x_slezh","target":"telegram","label":"Только важное","kind":"notify","status":"paused"},
  {"id":"e_xp_buffer","source":"x_posty","target":"buffer","label":"Согласованные RU+EN треды","kind":"task","status":"active"},
  {"id":"e_buffer_x","source":"buffer","target":"x","label":"Публикация в X Di","kind":"data","status":"active"},
  {"id":"e_box_xp","source":"box","target":"x_posty","label":"Сканер новостей (остановлен с 08.11)","kind":"infra","status":"paused"},
  {"id":"e_pochta_gmail","source":"pochta","target":"gmail","label":"Читает входящие, только чтение","kind":"data","status":"paused"},
  {"id":"e_pochta_tg","source":"pochta","target":"telegram","label":"Сводка важных писем","kind":"notify","status":"paused"},
  {"id":"e_zh_cursor","source":"zhurnal","target":"cursor","label":"Промпты (Di переносит вручную)","kind":"code","status":"active"},
  {"id":"e_boty_cursor","source":"boty","target":"cursor","label":"Промпты (Di переносит вручную)","kind":"code","status":"idle"},
  {"id":"e_graf_cursor","source":"grafik","target":"cursor","label":"Промпты (Di переносит вручную)","kind":"code","status":"paused"},
  {"id":"e_cursor_github","source":"cursor","target":"github","label":"Коммиты и ветки Trader Journal","kind":"code","status":"active"},
  {"id":"e_boty_github","source":"boty","target":"github","label":"Работа с репозиториями Di","kind":"code","status":"idle"},
  {"id":"e_zh_wallet","source":"zhurnal","target":"wallet","label":"Запросы по наблюдению и вебхукам","kind":"task","status":"idle"},
  {"id":"e_pc_zh","source":"pc","target":"zhurnal","label":"Trader Journal: отчёты и выгрузки","kind":"data","status":"active"},
  {"id":"e_sp_tg","source":"sprosilka","target":"telegram","label":"Автоответ с запасного аккаунта","kind":"notify","status":"active"},
  {"id":"e_hub_wallet","source":"nachalnika","target":"wallet","label":"Раздаёт задачи","kind":"hub","status":"idle"},
  {"id":"e_hub_obzor","source":"nachalnika","target":"obzor","label":"Раздаёт задачи","kind":"hub","status":"idle"},
  {"id":"e_hub_openmarket_bot","source":"nachalnika","target":"openmarket_bot","label":"Раздаёт задачи","kind":"hub","status":"idle"},
  {"id":"e_hub_indikatory","source":"nachalnika","target":"indikatory","label":"Раздаёт задачи","kind":"hub","status":"idle"},
  {"id":"e_hub_x_slezh","source":"nachalnika","target":"x_slezh","label":"Раздаёт задачи","kind":"hub","status":"idle"},
  {"id":"e_hub_x_posty","source":"nachalnika","target":"x_posty","label":"Раздаёт задачи","kind":"hub","status":"idle"},
  {"id":"e_hub_pochta","source":"nachalnika","target":"pochta","label":"Раздаёт задачи","kind":"hub","status":"idle"},
  {"id":"e_hub_zhurnal","source":"nachalnika","target":"zhurnal","label":"Раздаёт задачи","kind":"hub","status":"idle"},
  {"id":"e_hub_boty","source":"nachalnika","target":"boty","label":"Раздаёт задачи","kind":"hub","status":"idle"},
  {"id":"e_hub_grafik","source":"nachalnika","target":"grafik","label":"Раздаёт задачи","kind":"hub","status":"idle"},
  {"id":"e_hub_sprosilka","source":"nachalnika","target":"sprosilka","label":"Раздаёт задачи","kind":"hub","status":"idle"}
 ],
 "routines":[
  {"id":"r_nach_usage","botId":"nachalnika","title":"Расшифровка расхода лимита за неделю","trigger":"cron","cron":"15 18 * * 5","schedule":"Каждую пятницу около 18:15–18:30 (после сброса лимита)","times":["18:15"],"window":null,"status":"active","pausedSince":null,"lastRun":"2026-11-27","note":"Привязана ко времени сброса, переводить на события не нужно","fields":[]},
  {"id":"r_nach_boxcheck","botId":"nachalnika","title":"Проверка бокс-скриптов всех ботов","trigger":"cron","cron":"0 8,16 * * *","schedule":"Каждый день около 08:00 и 16:00","times":["08:00","16:00"],"window":null,"status":"paused","pausedSince":"2026-11-20","lastRun":null,"note":"Di велел не включать без его команды","fields":[]},
  {"id":"r_nach_wakepc","botId":"nachalnika","title":"Будить компьютер каждые 12 часов","trigger":"cron","cron":"0 0,12 * * *","schedule":"Около 00:00 и 12:00","times":["00:00","12:00"],"window":null,"status":"paused","pausedSince":"2026-11-20","lastRun":null,"note":"Di велел не включать без его команды","fields":[]},
  {"id":"r_nach_journal_recon","botId":"nachalnika","title":"Сверка сделок журнала с графиками (старый поток)","trigger":"cron","cron":"0 10 * * *","schedule":"Каждый день около 10:00","times":["10:00"],"window":null,"status":"paused","pausedSince":null,"lastRun":null,"note":"Передана OpenMarket BOT; возобновлять нельзя, иначе будет двойная сверка","fields":[]},
  {"id":"r_nach_inactivity","botId":"nachalnika","title":"Напоминание при бездействии (check-in)","trigger":"cron","cron":null,"schedule":"Расписание не проверено","times":[],"window":null,"status":"unknown","pausedSince":null,"lastRun":null,"note":"Сработала 28.11 и написала Di про Black Friday; Начальника не называет её среди включённых, статус проверить","fields":[]},
  {"id":"r_wallet_trade","botId":"wallet","title":"Торговля по аналитике Крипто Ильи","trigger":"webhook+cron","cron":"0 10 * * *","schedule":"По событию (вебхук с постами и роликами) и каждый день в 10:00","times":["10:00"],"window":null,"status":"active","pausedSince":null,"lastRun":"2026-12-02","note":"Сводка счёта в 10:00 привязана ко времени. Вебхук получает посты канала Ильи с ПК и ролики","fields":[]},
  {"id":"r_wallet_wallets","botId":"wallet","title":"Слежка за переводами чужих кошельков","trigger":"cron","cron":null,"schedule":"Расписание не сохранено в переписке","times":[],"window":null,"status":"paused","pausedSince":null,"lastRun":null,"note":"На паузе по состоянию на 07.11, помечена «не включать»; название по описанию бота","fields":[]},
  {"id":"r_wallet_sun","botId":"wallet","title":"Слежка за крупными переводами известного инвестора","trigger":"cron","cron":null,"schedule":"Расписание не сохранено в переписке","times":[],"window":null,"status":"paused","pausedSince":null,"lastRun":null,"note":"На паузе по состоянию на 07.11, помечена «не включать»; название по описанию бота","fields":[]},
  {"id":"r_obzor_video","botId":"obzor","title":"Новый ролик Ильи → расшифровка в Wallet и OpenMarket BOT","trigger":"webhook","cron":null,"schedule":"По событию: сигнал с ПК о новом ролике","times":[],"window":null,"status":"active","pausedSince":null,"lastRun":"2026-12-02","note":"Платные проверки по расписанию отключены 02.11, остался только вебхук","fields":[]},
  {"id":"r_om_recon","botId":"openmarket_bot","title":"Ежедневная сверка линий сделок OpenMarket","trigger":"cron","cron":"20 8,15,22 * * *","schedule":"Три раза в день: 8:20, 15:20 и 22:20 (окно до 10 минут)","times":["08:20","15:20","22:20"],"window":null,"status":"active","pausedSince":null,"lastRun":"2026-12-02","note":"Закрытые линии удаляет только по свежей выгрузке; пишет Di, только если на графиках что-то изменилось","fields":[]},
  {"id":"r_xs_musk","botId":"x_slezh","title":"Маск: посты про крипту и акции","trigger":"cron","cron":"12 9-21 * * *","schedule":"Каждый час в :12 с 09:00 до 21:00","times":[],"window":{"from":"09:12","to":"21:12","count":13},"status":"paused","pausedSince":"2026-10-23","lastRun":null,"note":"","fields":[]},
  {"id":"r_xs_onchain","botId":"x_slezh","title":"Инсайдерские кошельки: Lookonchain + Crypto Rover","trigger":"cron","cron":"51 8-21 * * *","schedule":"Каждый час в :51 с 08:00 до 21:00","times":[],"window":{"from":"08:51","to":"21:51","count":14},"status":"paused","pausedSince":"2026-10-23","lastRun":null,"note":"","fields":[]},
  {"id":"r_xs_profit","botId":"x_slezh","title":"Doctor Profit: сделки и уровни","trigger":"cron","cron":"52 8-21 * * *","schedule":"Каждый час в :52 с 08:00 до 21:00","times":[],"window":{"from":"08:52","to":"21:52","count":14},"status":"paused","pausedSince":"2026-10-23","lastRun":null,"note":"","fields":[]},
  {"id":"r_xs_crash","botId":"x_slezh","title":"Сигналы краха: фондовый рынок и крипта","trigger":"cron","cron":"59 * * * *","schedule":"Каждый час в :59, круглосуточно","times":[],"window":{"from":"00:59","to":"23:59","count":24},"status":"paused","pausedSince":"2026-10-23","lastRun":null,"note":"Ночью (23–8) присылал только критичное","fields":[]},
  {"id":"r_xp_scanner","botId":"x_posty","title":"Сканер: суперважные события → пост в X","trigger":"webhook","cron":null,"schedule":"По сигналу сканера на box","times":[],"window":null,"status":"active","pausedSince":null,"lastRun":null,"note":"Включена, но сканер остановлен намеренно с 08.11, поэтому сейчас ничего не запускается","fields":[]},
  {"id":"r_xp_wd_morning","botId":"x_posty","title":"Будничная утренняя подборка","trigger":"cron","cron":"2 8 * * 1-5","schedule":"Пн–пт около 08:02","times":["08:02"],"window":null,"status":"paused","pausedSince":"2026-11-01","lastRun":null,"note":"Название по описанию расписания","fields":[]},
  {"id":"r_xp_daily_morning","botId":"x_posty","title":"Ежедневный утренний пост","trigger":"cron","cron":"7 8 * * *","schedule":"Каждый день около 08:07","times":["08:07"],"window":null,"status":"paused","pausedSince":"2026-11-01","lastRun":null,"note":"Название по описанию расписания","fields":[]},
  {"id":"r_xp_wd_noon","botId":"x_posty","title":"Будничный дневной пост","trigger":"cron","cron":"7 13 * * 1-5","schedule":"Пн–пт около 13:07","times":["13:07"],"window":null,"status":"paused","pausedSince":"2026-11-01","lastRun":null,"note":"Название по описанию расписания","fields":[]},
  {"id":"r_xp_wd_evening","botId":"x_posty","title":"Будничный вечерний пост","trigger":"cron","cron":"9 19 * * 1-5","schedule":"Пн–пт около 19:09","times":["19:09"],"window":null,"status":"paused","pausedSince":"2026-11-01","lastRun":null,"note":"Название по описанию расписания","fields":[]},
  {"id":"r_xp_sat","botId":"x_posty","title":"Субботняя сводка","trigger":"cron","cron":"7 10 * * 6","schedule":"Суббота около 10:07","times":["10:07"],"window":null,"status":"paused","pausedSince":"2026-11-01","lastRun":null,"note":"","fields":[]},
  {"id":"r_xp_sun","botId":"x_posty","title":"Воскресные слухи","trigger":"cron","cron":"7 12 * * 0","schedule":"Воскресенье около 12:07","times":["12:07"],"window":null,"status":"paused","pausedSince":"2026-11-01","lastRun":null,"note":"","fields":[]},
  {"id":"r_xp_hot","botId":"x_posty","title":"Горячие новости","trigger":"cron","cron":"0 0,15,18 * * *","schedule":"Каждый день в 00:00, 15:00 и 18:00","times":["00:00","15:00","18:00"],"window":null,"status":"paused","pausedSince":"2026-11-01","lastRun":null,"note":"","fields":[]},
  {"id":"r_pochta_gmail","botId":"pochta","title":"Gmail: сводки новых писем","trigger":"cron","cron":"6,36 8-22 * * *","schedule":"Каждые 30 минут (в :06 и :36) с 08:00 до 22:36","times":[],"window":{"from":"08:06","to":"22:36","count":30},"status":"paused","pausedSince":"2026-11-01","lastRun":null,"note":"Если включать снова, лучше по событию, а не опросом","fields":[]},
  {"id":"r_pochta_inbox","botId":"pochta","title":"Сводка писем на ящик Grok Bot","trigger":"email","cron":null,"schedule":"По событию: пришло письмо на ящик бота","times":[],"window":null,"status":"paused","pausedSince":"2026-11-01","lastRun":null,"note":"Ни разу не срабатывала","fields":[]},
  {"id":"r_sp_autoreply","botId":"sprosilka","title":"Автоответ Telegram","trigger":"webhook","cron":null,"schedule":"По событию (вебхук от Telegram с запасного аккаунта)","times":[],"window":null,"status":"active","pausedSince":null,"lastRun":null,"note":"","fields":[]}
 ],
 "tours":[
  {"id":"tour_all","title":"Как всё устроено","steps":[{"nodeIds":["nachalnika"],"edgeIds":[],"caption":"Начальника — главный бот. Ты пишешь ему, он раздаёт задачи остальным и следит за лимитом и рутинами."},{"nodeIds":["youtube_ilya","pc","obzor"],"edgeIds":["e_yt_pc","e_pc_obzor"],"caption":"Выходит ролик «Крипто Илья». Наблюдатель на твоём ПК замечает его и будит бота Обзор."},{"nodeIds":["obzor","openmarket_bot","wallet"],"edgeIds":["e_obzor_om","e_obzor_wallet"],"caption":"Обзор делает расшифровку и PDF и отправляет полный текст двум ботам: OpenMarket BOT и Wallet."},{"nodeIds":["openmarket_bot","openmarket","wallet","hyperliquid"],"edgeIds":["e_om_service","e_om_wallet","e_wallet_hl"],"caption":"OpenMarket BOT рисует уровни на графиках и шлёт Wallet справку. Wallet по своим правилам ставит ордера на Hyperliquid."},{"nodeIds":["zhurnal","cursor","github"],"edgeIds":["e_zh_cursor","e_cursor_github"],"caption":"Отдельно Маня Журнал пишет промпты. Ты переносишь их в Cursor, а код уходит в GitHub."},{"nodeIds":["x_posty","buffer","x"],"edgeIds":["e_xp_buffer","e_buffer_x"],"caption":"X посты готовит тексты и после твоего «да» публикует через Buffer."},{"nodeIds":["pochta","x_slezh","indikatory","grafik"],"edgeIds":[],"caption":"Почта, X слежение, Индикаторы и График сейчас простаивают: их рутины на паузе или бот почти не используется."}]},
  {"id":"tour_trading","title":"Путь ролика Ильи до сделки","steps":[{"nodeIds":["youtube_ilya"],"edgeIds":[],"caption":"Всё начинается с нового ролика на канале «Крипто Илья»."},{"nodeIds":["youtube_ilya","pc"],"edgeIds":["e_yt_pc"],"caption":"Наблюдатель на ПК Di замечает ролик и скачивает субтитры."},{"nodeIds":["pc","github","obzor"],"edgeIds":["e_pc_github","e_pc_obzor","e_github_obzor"],"caption":"Субтитры кладутся в репозиторий обмена, а вебхук будит рутину бота Обзор."},{"nodeIds":["obzor"],"edgeIds":[],"caption":"Обзор разбирает ролик: расшифровка, PDF и ключевые уровни."},{"nodeIds":["obzor","openmarket_bot","wallet"],"edgeIds":["e_obzor_om","e_obzor_wallet"],"caption":"Полная расшифровка уходит OpenMarket BOT и Wallet одновременно."},{"nodeIds":["openmarket_bot","openmarket"],"edgeIds":["e_om_service"],"caption":"OpenMarket BOT наносит уровни и зоны на графики OpenMarket."},{"nodeIds":["openmarket_bot","wallet"],"edgeIds":["e_om_wallet"],"caption":"Он же отправляет Wallet справку со скрином. Это информация, а не команда на сделку."},{"nodeIds":["wallet","hyperliquid","telegram"],"edgeIds":["e_wallet_hl","e_wallet_tg"],"caption":"Wallet применяет свои правила, ставит или снимает лимитные ордера на Hyperliquid и присылает тебе отчёт в Telegram."},{"nodeIds":["pc","wallet","openmarket_bot"],"edgeIds":["e_pc_wallet","e_wallet_om"],"caption":"Параллельно Trader Journal выгружает твои сделки; по ним OpenMarket BOT три раза в день сверяет линии на графиках."}]},
  {"id":"tour_x","title":"Как работают X-боты","steps":[{"nodeIds":["x_slezh","x","telegram"],"edgeIds":["e_xs_x","e_xs_tg"],"caption":"X слежение читал посты в X и присылал важное в Telegram. Все 4 рутины на паузе с 23.10."},{"nodeIds":["x_posty"],"edgeIds":[],"caption":"X посты не публикует сам: ты присылаешь ссылку, новость или фото."},{"nodeIds":["x_posty","buffer","x"],"edgeIds":["e_xp_buffer","e_buffer_x"],"caption":"Он готовит RU+EN тред, показывает тебе, и только после «да» отправляет через Buffer в твой X."},{"nodeIds":["box","x_posty"],"edgeIds":["e_box_xp"],"caption":"Сканер новостей на box остановлен намеренно с 08.11, поэтому автоматических постов нет."}]},
  {"id":"tour_code","title":"От идеи до кода","steps":[{"nodeIds":["zhurnal","boty","grafik"],"edgeIds":[],"caption":"Три бота «Маня ВайбКодир» пишут промпты и разбирают код: Журнал, Боты и График."},{"nodeIds":["zhurnal","cursor"],"edgeIds":["e_zh_cursor"],"caption":"Промпт ты переносишь в Cursor на своём ПК сам: боты код на твой ПК сами не отправляют."},{"nodeIds":["cursor","github"],"edgeIds":["e_cursor_github"],"caption":"Cursor пишет код, коммиты и ветки уходят в GitHub."},{"nodeIds":["pc","zhurnal"],"edgeIds":["e_pc_zh"],"caption":"Trader Journal на ПК возвращает отчёты и выгрузки; Журнал принимает их и готовит следующий промпт."}]},
  {"id":"tour_services","title":"Кто каким сервисом пользуется","steps":[{"nodeIds":["telegram","wallet","pochta","x_slezh","sprosilka"],"edgeIds":["e_wallet_tg","e_pochta_tg","e_xs_tg","e_sp_tg"],"caption":"Telegram — главный канал уведомлений: Wallet, Почта, X слежение и автоответ спросилки."},{"nodeIds":["gmail","pochta"],"edgeIds":["e_pochta_gmail"],"caption":"Gmail читает только Почта (сейчас на паузе)."},{"nodeIds":["x","buffer","x_posty"],"edgeIds":["e_xp_buffer","e_buffer_x"],"caption":"X читают X слежение и X посты, публикует Buffer."},{"nodeIds":["openmarket","hyperliquid","wallet","openmarket_bot"],"edgeIds":["e_om_service","e_wallet_hl"],"caption":"OpenMarket и Hyperliquid — рабочие сервисы трейдинга."},{"nodeIds":["pc","box"],"edgeIds":[],"caption":"ПК Di держит главные наблюдатели, box — общий компьютер ботов, он может засыпать."}]}
 ]
}
```
