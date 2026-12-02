import type { GraphLayoutId } from '../graphLayoutIds';

export interface LayoutGroup {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface EdgeLayoutMeta {
  pathStyle?: 'bezier' | 'smoothstep';
  strokeWidth?: number;
  lineColor?: string;
}

export interface LayoutResult {
  layoutId: GraphLayoutId;
  positions: Record<string, { x: number; y: number }>;
  groups: LayoutGroup[];
  edgeMeta: Record<string, EdgeLayoutMeta>;
  transferNodes: Set<string>;
  layoutHint?: string;
}