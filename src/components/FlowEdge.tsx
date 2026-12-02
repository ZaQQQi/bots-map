import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import { getCategory, getNode } from '../lib/data';
import type { EdgeData } from '../types';

export interface FlowEdgeData {
  edge: EdgeData;
  dimmed: boolean;
  highlighted: boolean;
  showLabel: boolean;
  hubBoost: boolean;
  fastDots: boolean;
  pathStyle?: 'bezier' | 'smoothstep';
  strokeWidthOverride?: number;
  lineColor?: string;
  route?: import('../lib/layouts/types').EdgeRoute;
}

export function FlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
}: EdgeProps) {
  const d = data as unknown as FlowEdgeData;
  const edge = d.edge;
  const sourceNode = getNode(edge.source);
  const cat = sourceNode ? getCategory(sourceNode.category) : undefined;
  const baseColor = d.lineColor ?? cat?.color ?? '#64748b';

  const pathStyle = d.pathStyle ?? 'bezier';
  const route = d.route;
  const [edgePath, labelX, labelY] = route
    ? [route.d, route.label?.x ?? sourceX, route.label?.y ?? sourceY]
    : pathStyle === 'smoothstep'
      ? getSmoothStepPath({
          sourceX,
          sourceY,
          targetX,
          targetY,
          sourcePosition,
          targetPosition,
          borderRadius: 12,
        })
      : getBezierPath({
          sourceX,
          sourceY,
          targetX,
          targetY,
          sourcePosition,
          targetPosition,
        });

  const isHub = edge.kind === 'hub';
  const opacity = d.dimmed && !d.highlighted ? 0.25 : isHub && !d.hubBoost && !d.highlighted ? 0.35 : 1;

  let stroke = route?.color ?? baseColor;
  let strokeWidth = route?.width ?? d.strokeWidthOverride ?? (d.highlighted ? 2.5 : 1.5);
  if (d.highlighted) strokeWidth = Math.max(strokeWidth, route ? strokeWidth + 1 : 2.5);
  let strokeDasharray: string | undefined;
  let showDots = edge.status === 'active' || edge.status === 'idle';
  let dotCount = edge.status === 'active' ? 3 : 1;
  let dur = edge.status === 'idle' ? '6s' : '3s';

  if (edge.status === 'paused') {
    stroke = '#64748b';
    strokeDasharray = '6 4';
    showDots = false;
  }

  if (isHub) {
    stroke = baseColor;
    strokeWidth = d.hubBoost || d.highlighted ? 1.5 : 1;
    strokeDasharray = '4 6';
    showDots = false;
  }

  if (d.fastDots) dur = '1.5s';

  return (
    <>
      <g style={{ opacity }}>
        <BaseEdge
          id={id}
          path={edgePath}
          markerEnd={markerEnd}
          style={{
            stroke,
            strokeWidth,
            strokeDasharray,
          }}
        />
        {showDots &&
          Array.from({ length: dotCount }).map((_, i) => (
            <circle key={i} r={route?.dotRadius ?? 3} fill={route?.dotColor ?? stroke}>
              <animateMotion
                dur={dur}
                repeatCount="indefinite"
                path={edgePath}
                begin={`${(i * parseFloat(dur)) / dotCount}s`}
              />
            </circle>
          ))}
      </g>
      {(d.showLabel || d.highlighted) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              fontSize: 11,
              padding: '4px 8px',
              background: '#161f3d',
              border: '1px solid rgba(255,255,255,.12)',
              borderRadius: 6,
              color: '#e6e9f2',
              pointerEvents: 'none',
              maxWidth: 200,
            }}
          >
            {edge.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}