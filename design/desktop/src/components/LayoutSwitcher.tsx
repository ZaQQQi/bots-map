import {
  GRAPH_LAYOUT_IDS,
  GRAPH_LAYOUT_LABELS,
  type GraphLayoutId,
} from '../lib/graphLayoutIds';
import { useGraphLayout } from '../context/GraphLayoutContext';

export function LayoutSwitcher() {
  const { graphLayout, setGraphLayout } = useGraphLayout();

  return (
    <div
      className="layout-switcher"
      role="group"
      aria-label="Схема связей на графе"
    >
      {GRAPH_LAYOUT_IDS.map((id) => (
        <button
          key={id}
          type="button"
          className={`layout-switcher__seg${
            graphLayout === id ? ' active' : ''
          }`}
          aria-pressed={graphLayout === id}
          onClick={() => setGraphLayout(id)}
        >
          {GRAPH_LAYOUT_LABELS[id]}
        </button>
      ))}
    </div>
  );
}

export function layoutLegendHint(layout: GraphLayoutId): string[] {
  const base = ['бегущие точки: работает', 'серый пунктир: на паузе'];
  if (layout === 'current') {
    return [...base, 'тонкий пунктир: Начальника раздаёт задачи'];
  }
  if (layout === 'metro') {
    return [...base, 'Ветка = цепочка работы'];
  }
  if (layout === 'clusters') {
    return [...base, 'Толщина между кластерами = число связей'];
  }
  return [...base, 'Начальника — задачи по запросу, без лучей'];
}