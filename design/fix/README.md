# design/fix — рабочий код исправленных раскладок

Всё проверено в копии приложения (npm run build + скриншоты headless Chromium).
Структура повторяет src/ приложения — файлы можно класть поверх (с заменой):

- src/lib/layouts/{types,geom,lanes,orbits,metro,clusters,compute,current}.ts  (shared.ts НЕ менялся)
- src/components/{GraphView,FlowEdge,BotNode,GroupLabelNode}.tsx
- styles-append.css — блок, который ДОПИСЫВАЕТСЯ в конец src/styles.css (блок «Схемы: …»)
- screens/fixed-*.png — как должно выглядеть (all = раздел «Все боты», 2x; trading/code — 1x)
