import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { getCategory, routinesForBot } from '../lib/data';
import { data } from '../lib/data';
import type { BotNodeData } from '../types';
import { NodeAvatar } from './NodeAvatar';

export interface BotNodeFlowData {
  node: BotNodeData;
  selected: boolean;
  dimmed: boolean;
  highlighted: boolean;
  categoryColor: string;
  isTransfer?: boolean;
  variant?: 'card' | 'compact' | 'station';
  size?: { w: number; h: number };
  stationLabel?: 'up' | 'down' | 'left' | 'right';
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
  const {
    node,
    selected,
    dimmed,
    highlighted,
    categoryColor,
    isTransfer,
    variant = 'card',
    size,
    stationLabel = 'down',
  } = fd;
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

  const handles = (
    <>
      <Handle id="t-t" type="target" position={Position.Top} style={{ opacity: 0 }} />
      <Handle id="s-b" type="source" position={Position.Bottom} style={{ opacity: 0 }} />
      <Handle id="t-l" type="target" position={Position.Left} style={{ opacity: 0 }} />
      <Handle id="s-r" type="source" position={Position.Right} style={{ opacity: 0 }} />
      <Handle id="s-t" type="source" position={Position.Top} style={{ opacity: 0 }} />
      <Handle id="t-b" type="target" position={Position.Bottom} style={{ opacity: 0 }} />
      <Handle id="s-l" type="source" position={Position.Left} style={{ opacity: 0 }} />
      <Handle id="t-r" type="target" position={Position.Right} style={{ opacity: 0 }} />
    </>
  );

  if (variant === 'station') {
    const textCls = `station__label station__label--${stationLabel}`;
    return (
      <div
        className={`station${selected ? ' selected' : ''}${dimmed ? ' dimmed' : ''}${highlighted ? ' highlighted' : ''}${isTransfer ? ' station--transfer' : ''}${node.state === 'dormant' ? ' station--dormant' : ''}${node.type === 'bot' && node.avatar ? ' station--avatar' : ''}`}
        style={{ width: size?.w ?? 26, height: size?.h ?? 26, borderColor: color }}
        title={stateLabel}
      >
        {handles}
        {node.type === 'bot' && node.avatar ? (
          <NodeAvatar node={node} size={(size?.w ?? 32) - 6} className="station__avatar" />
        ) : (
          <span className={`state-dot ${node.state}`} />
        )}
        <div className={textCls}>
          <div className="station__title">{node.title}</div>
          <div className="station__sub">{node.subtitle}</div>
        </div>
      </div>
    );
  }

  const compact = variant === 'compact';
  return (
    <div
      className={`${className}${isTransfer ? ' bot-node--transfer' : ''}${compact ? ' bot-node--compact' : ''}`}
      style={
        compact && size
          ? { width: size.w, height: size.h, minHeight: size.h, borderLeft: `4px solid ${color}` }
          : undefined
      }
      title={stateLabel}
    >
      {handles}
      <NodeAvatar node={node} size={compact ? 30 : 44} className="bot-node__icon" />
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
        {node.type !== 'bot' && compact && (
          <div className="bot-node__meta">
            <span className={`state-dot ${node.state}`} title={stateLabel} />
          </div>
        )}
      </div>
    </div>
  );
}

export const BotNode = memo(BotNodeComponent);
