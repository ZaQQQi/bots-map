# Исправление: пустое окно десктоп-приложения «Карта ботов»

Пользователь Di — мужчина, говорит только по-русски. Коммит и HANDOFF пиши по-русски.

## Причина

В `src-tauri/tauri.conf.json` включено `"freezePrototype": true`. Tauri при этом выполняет `Object.freeze(Object.prototype)` до запуска кода страницы. Библиотека d3-color (её тянет @xyflow/react) работает в strict mode и при загрузке выполняет `prototype.constructor = constructor` на обычном объекте. Свойство `constructor` наследуется от замороженного `Object.prototype` и доступно только для чтения, поэтому выбрасывается исключение и React не успевает отрисоваться. Окно остаётся пустым с тёмно-синим фоном.

Текст ошибки из консоли WebView2 (снято через CDP):

```
TypeError: Cannot assign to read only property 'constructor' of object '[object Object]'
    at ac (http://tauri.localhost/:7821:149128)
Uncaught (in promise) ReferenceError: Cannot access 'OJ' before initialization
```

CSP здесь ни при чём: инлайн-скрипт и стили не блокируются, CSP не меняй.

Проверено: в диагностической копии `D:\bm-diag` с `"freezePrototype": false` release-сборка показывает экран «Первый запуск. Придумай PIN из 4–8 цифр…».

## Правка (одна строка)

В `src-tauri/tauri.conf.json`, в `app.security`:

```diff
-      "freezePrototype": true
+      "freezePrototype": false
```

Больше ничего не меняй.

## Сначала проверь состояние

```powershell
cd "D:\Progect\Bots Map"
git status --short
git log --oneline -2
```

Ожидается чистая рабочая папка (допустим только неотслеживаемый `CURSOR_PROMPT_DESKTOP_FIX.md`) и HEAD `e69680d` или новее. Если есть чужие незакоммиченные изменения, остановись и напиши Di.

## Пересборка и проверка

```powershell
cd "D:\Progect\Bots Map"
npm run validate
npm run build
npm run desktop:build
```

- `validate` и `build` веба должны пройти без ошибок.
- `desktop:build` должен собрать `src-tauri\target\release\bots-map-desktop.exe` и установщик NSIS.
- Запусти `src-tauri\target\release\bots-map-desktop.exe`. Должен появиться экран PIN. **PIN не вводи и не задавай за Di**: если при проверке появился `%APPDATA%\com.botsmap.desktop\pin.json`, не трогай его, если создал ты сам — удали. Закрой приложение после проверки.
- Ярлык «Карта ботов (десктоп)» уже ведёт на release exe, пересоздавать не нужно.

## Git

- Один коммит: `Десктоп: исправлено пустое окно (freezePrototype)`.
- В коммит: `src-tauri/tauri.conf.json` и этот промпт `CURSOR_PROMPT_DESKTOP_FIX.md`. `dist/index.html` меняться не должен; если изменился, добавь через `git add -f dist/index.html`. Не добавляй `src-tauri/target`, exe, установщики, `pin.json`.
- Один `git push origin master`, без `--force`.

## HANDOFF (по-русски, коротко)

Коммит и подтверждение push; какая строка изменена и почему; результаты validate, build, desktop:build; появился ли экран PIN при запуске exe; как откатиться (`git revert <хэш>`).
