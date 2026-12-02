# design/fix2 — круги в «Орбитах» и аватарки ботов

Проверено в копии приложения (`npm run validate`, `npm run build`, скрины headless Chromium).
Переносить **поверх** уже исправленных раскладок из `design/fix/` (см. CURSOR_PROMPT_FIX2.md).

- `src/assets/avatars/*.webp` — круглые аватарки 96×96, вшиваются в `dist/index.html`
- `src/lib/avatars.ts`, `src/components/NodeAvatar.tsx` — новые файлы
- `src/lib/layouts/orbits.ts` — ровные круги (заменяет версию из design/fix)
- `src/lib/layouts/metro.ts` — станции чуть крупнее, чтобы аватарка читалась
- `src/components/{BotNode,DetailPanel,CommandPalette,CounterListDialog}.tsx`
- `src/types.ts` — поле `avatar?: string` у узла
- `scripts/validate-data.mjs` — проверяет, что файл аватарки есть
- `styles-append.css` — **дописать в конец** `src/styles.css`
- `add-avatar-fields.mjs` + `avatars-map.json` — добавить поле `avatar` в `src/data/bots.json` (запускать из корня проекта: `node design/fix2/add-avatar-fields.mjs`)
- `screens/fixed2-*.png` — как должно выглядеть
