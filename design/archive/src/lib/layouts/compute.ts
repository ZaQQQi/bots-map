import type { Section } from '../../types';
import type { GraphLayoutId } from '../graphLayoutIds';
import { layoutClusters } from './clusters';
import { layoutCurrent } from './current';
import { layoutLanes } from './lanes';
import { layoutMetro } from './metro';
import { layoutOrbits } from './orbits';
import type { LayoutResult } from './types';

export function computeGraphLayout(
  section: Section,
  layoutId: GraphLayoutId,
): LayoutResult {
  switch (layoutId) {
    case 'lanes':
      return layoutLanes(section);
    case 'orbits':
      return layoutOrbits(section);
    case 'metro':
      return layoutMetro(section);
    case 'clusters':
      return layoutClusters(section);
    default:
      return layoutCurrent(section);
  }
}

export const LAYOUT_HINTS: Record<GraphLayoutId, string | undefined> = {
  current: undefined,
  lanes: 'Слева направо: источник → бот → результат',
  orbits: 'В центре — Начальника, кольцо ботов, снаружи сервисы',
  metro: 'Ветка = цепочка работы, кольцо = пересадка',
  clusters: 'Толщина магистрали и цифра = число связей между блоками',
};
