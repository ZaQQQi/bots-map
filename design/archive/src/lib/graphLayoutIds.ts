export const GRAPH_LAYOUT_IDS = [
  'current',
  'lanes',
  'orbits',
  'metro',
  'clusters',
] as const;

export type GraphLayoutId = (typeof GRAPH_LAYOUT_IDS)[number];

export const GRAPH_LAYOUT_LABELS: Record<GraphLayoutId, string> = {
  current: 'Текущая',
  lanes: 'Дорожки',
  orbits: 'Орбиты',
  metro: 'Метро',
  clusters: 'Кластеры',
};

export const GRAPH_LAYOUT_STORAGE_KEY = 'bots-map.graphLayout';

export function parseGraphLayoutId(raw: string | null | undefined): GraphLayoutId {
  if (raw && GRAPH_LAYOUT_IDS.includes(raw as GraphLayoutId)) {
    return raw as GraphLayoutId;
  }
  return 'current';
}

export function readStoredGraphLayout(): GraphLayoutId {
  try {
    const v = localStorage.getItem(GRAPH_LAYOUT_STORAGE_KEY);
    return parseGraphLayoutId(v);
  } catch {
    return 'current';
  }
}