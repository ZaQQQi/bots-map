import type { GraphLayoutId } from '../graphLayoutIds';

export type NodeVariant = 'card' | 'compact' | 'station';
export type StationLabelSide = 'up' | 'down' | 'left' | 'right';

/** Размер и вид карточки узла в конкретной схеме. */
export interface NodeBox {
  variant: NodeVariant;
  w: number;
  h: number;
}

export interface LayoutGroup {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Базовый цвет категории вида #rrggbb: фон и рамка считаются из него. */
  color: string;
  /** band — полоса или кластер, banner — плашка Начальника, text — просто подпись, svg — декоративный слой. */
  kind?: 'band' | 'banner' | 'text' | 'svg';
  /** Для kind='svg': разметка внутри <svg> в мировых координатах. */
  svg?: string;
  /** Для kind='svg': viewBox = "x y w h" (совпадает с x,y,width,height). */
  zIndex?: number;
}

/** Готовый путь ребра в координатах потока (flow), считается раскладкой, а не React Flow. */
export interface EdgeRoute {
  d: string;
  label?: { x: number; y: number };
  width?: number;
  color?: string;
  dotColor?: string;
  dotRadius?: number;
}

export interface EdgeLayoutMeta {
  /** Старый режим: bezier/smoothstep от React Flow (только для «Текущей»). */
  pathStyle?: 'bezier' | 'smoothstep';
  sourceHandle?: string;
  targetHandle?: string;
  strokeWidth?: number;
  lineColor?: string;
  route?: EdgeRoute;
  hidden?: boolean;
}

export interface LayoutResult {
  layoutId: GraphLayoutId;
  /** Левый верхний угол карточки (для станций — тоже левый верхний угол круга). */
  positions: Record<string, { x: number; y: number }>;
  boxes: Record<string, NodeBox>;
  stationLabel: Record<string, StationLabelSide>;
  groups: LayoutGroup[];
  edgeMeta: Record<string, EdgeLayoutMeta>;
  transferNodes: Set<string>;
  layoutHint?: string;
}
