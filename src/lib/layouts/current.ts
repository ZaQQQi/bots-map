import type { Section } from '../../types';
import type { LayoutResult } from './types';

export function layoutCurrent(section: Section): LayoutResult {
  return {
    layoutId: 'current',
    positions: { ...section.layout },
    boxes: {},
    stationLabel: {},
    groups: [],
    edgeMeta: {},
    transferNodes: new Set(),
  };
}
