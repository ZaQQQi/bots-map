import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { getCategory, routinesForBot } from '../lib/data';
import { data } from '../lib/data';
import { resolveIcon } from '../lib/icons';
import type { BotNodeData } from '../types';

export interface BotNodeFlowData {
  node: BotNodeData;
  selected: boolean;
  dimmed: boolean;
  highlighted: boolean;
  categoryColor: string;
  isTransfer?: boolean;
}

function routineCounts(bot: BotNodeData) {
  const list = routinesForBot(bot.id);
  let active = 0;
  let paused = 0;
  for (const r of list) {
    if (r.status === 'active') active++;
    else if (r.status === 'paused') paused++;
  }
  return { active, paused };
}

function BotNodeComponent({ data: d }: NodeProps) {
  const fd = d as unknown as BotNodeFlowData;
  const { node, selected, dimmed, highlighted, categoryColor, isTransfer } =
    fd;
  const cat = getCategory(node.category);
  const color = categoryColor || cat?.color || '#64748b';
  const className = [
    'bot-node',
    selected ? 'selected' : '',
    dimmed ? 'dimmed' : '',
    highlighted ? 'highlighted' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const counts = node.type === 'bot' ? routineCounts(node) : null;
  const stateLabel = data.stateLabels[node.state];

  return (
    <div
      className={`${className}${isTransfer ? ' bot-node--transfer' : ''}`}
      title={stateLabel}
    >
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
      <Handle type="target" position={Position.Left} style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Right} style={{ opacity: 0 }} />
      <div
        className="bot-node__icon"
        style={{ background: `${color}22`, color }}
      >
        {resolveIcon(node.icon, 22)}
      </div>
      <div className="bot-node__body">
        <div className="bot-node__title">{node.title}</div>
        <div className="bot-node__subtitle">{node.subtitle}</div>
        {node.type === 'bot' && (
          <div className="bot-node__meta">
            <span
              className={`state-dot ${node.state}`}
              title={stateLabel}
            />
            {counts && counts.active > 0 && <span>▶ {counts.active}</span>}
            {counts && counts.paused > 0 && <span>⏸ {counts.paused}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

export const BotNode = memo(BotNodeComponent);