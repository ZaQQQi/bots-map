import type { NodeProps } from '@xyflow/react';

export interface GroupLabelData {
  label: string;
  width: number;
  height: number;
  color: string;
}

export function GroupLabelNode({ data }: NodeProps) {
  const d = data as unknown as GroupLabelData;
  return (
    <div
      className="layout-group-node"
      style={{
        width: d.width,
        height: d.height,
        borderColor: d.color,
      }}
    >
      <span className="layout-group-node__label">{d.label}</span>
    </div>
  );
}