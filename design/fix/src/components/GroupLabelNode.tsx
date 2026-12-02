import type { NodeProps } from '@xyflow/react';

export interface GroupLabelData {
  label: string;
  width: number;
  height: number;
  color: string;
  kind?: 'band' | 'banner' | 'text' | 'svg';
  svg?: string;
  ox: number;
  oy: number;
}

export function GroupLabelNode({ data }: NodeProps) {
  const d = data as unknown as GroupLabelData;
  const kind = d.kind ?? 'band';
  if (kind === 'svg') {
    return (
      <svg
        width={d.width}
        height={d.height}
        style={{ overflow: 'visible', pointerEvents: 'none', display: 'block' }}
      >
        <g
          transform={`translate(${-d.ox},${-d.oy})`}
          dangerouslySetInnerHTML={{ __html: d.svg ?? '' }}
        />
      </svg>
    );
  }
  if (kind === 'text') {
    return (
      <div
        className="layout-group-text"
        style={{ width: d.width, height: d.height, color: d.color }}
      >
        {d.label}
      </div>
    );
  }
  return (
    <div
      className={`layout-group-node layout-group-node--${kind}`}
      style={{
        width: d.width,
        height: d.height,
        borderColor: `${d.color}66`,
        background: `${d.color}${kind === 'banner' ? '1f' : '12'}`,
      }}
    >
      <span className="layout-group-node__label" style={{ color: d.color }}>
        {d.label}
      </span>
    </div>
  );
}
