import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { BotNode } from './BotNode';
import { FlowEdge } from './FlowEdge';
import { GroupLabelNode } from './GroupLabelNode';
import {
  edgesForSection,
  getCategory,
  getNode,
  getSection,
  getTour,
} from '../lib/data';
import { useApp } from '../context/AppContext';
import { useGraphLayout } from '../context/GraphLayoutContext';
import { computeGraphLayout } from '../lib/layouts/compute';
import type { Section } from '../types';
import { data } from '../lib/data';

const nodeTypes = { botNode: BotNode, layoutGroup: GroupLabelNode };
const edgeTypes = { flowEdge: FlowEdge };

function FitOnSection({
  sectionId,
  tourActive,
  stepNodeIds,
  layoutKey,
}: {
  sectionId: string;
  tourActive: boolean;
  stepNodeIds: string[];
  layoutKey: string;
}) {
  const { fitView } = useReactFlow();

  useEffect(() => {
    const t = setTimeout(() => {
      if (tourActive && stepNodeIds.length > 0) {
        fitView({
          nodes: stepNodeIds.map((id) => ({ id })),
          duration: 600,
          padding: 0.4,
        });
      } else {
        fitView({ duration: 400, padding: 0.2 });
      }
    }, 50);
    return () => clearTimeout(t);
  }, [sectionId, layoutKey, fitView, tourActive, stepNodeIds.join(',')]);

  return null;
}

export function GraphView({ sectionId }: { sectionId: string }) {
  const section = getSection(sectionId) as Section;
  const { selectedNodeId, setSelectedNodeId, tour, graphKey } = useApp();
  const { graphLayout } = useGraphLayout();
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);

  const layoutResult = useMemo(
    () => computeGraphLayout(section, graphLayout),
    [section, graphLayout],
  );

  const showHubEdges = graphLayout === 'current';

  const tourDef = tour ? getTour(tour.tourId) : undefined;
  const step = tourDef?.steps[tour?.stepIndex ?? 0];
  const tourActive = !!tour;

  const stepNodeSet = useMemo(() => {
    const nodes = new Set(step?.nodeIds ?? []);
    if (!showHubEdges && step?.edgeIds) {
      for (const eid of step.edgeIds) {
        const edge = data.edges.find((e) => e.id === eid);
        if (edge?.kind === 'hub') {
          nodes.add(edge.source);
          nodes.add(edge.target);
        }
      }
    }
    return nodes;
  }, [step, showHubEdges]);

  const stepEdgeSet = useMemo(
    () => new Set(showHubEdges ? step?.edgeIds ?? [] : []),
    [step, showHubEdges],
  );

  const groupNodes: Node[] = useMemo(
    () =>
      layoutResult.groups.map((g) => ({
        id: g.id,
        type: 'layoutGroup',
        position: { x: g.x, y: g.y },
        data: {
          label: g.label,
          width: g.width,
          height: g.height,
          color: g.color,
        },
        draggable: false,
        selectable: false,
        connectable: false,
        zIndex: -2,
      })),
    [layoutResult.groups],
  );

  const nodes: Node[] = useMemo(() => {
    const content = section.nodeIds.map((id) => {
      const node = getNode(id)!;
      const pos = layoutResult.positions[id] ??
        section.layout[id] ?? { x: 0, y: 0 };
      const cat = getCategory(node.category);
      const highlighted = tourActive && stepNodeSet.has(id);
      const dimmed = tourActive && !stepNodeSet.has(id);
      return {
        id,
        type: 'botNode',
        position: pos,
        data: {
          node,
          selected: selectedNodeId === id,
          dimmed,
          highlighted,
          categoryColor: cat?.color ?? '#64748b',
          isTransfer: layoutResult.transferNodes.has(id),
        },
        selectable: true,
        draggable: false,
        connectable: false,
        zIndex: 1,
      };
    });
    return [...groupNodes, ...content];
  }, [
    section,
    layoutResult,
    selectedNodeId,
    tourActive,
    stepNodeSet,
    groupNodes,
  ]);

  const edges: Edge[] = useMemo(() => {
    const all = edgesForSection(section);
    const visible = showHubEdges
      ? all
      : all.filter((e) => e.kind !== 'hub');
    return visible.map((e) => {
      const meta = layoutResult.edgeMeta[e.id] ?? {};
      const highlighted = tourActive && stepEdgeSet.has(e.id);
      const dimmed = tourActive && !highlighted;
      const hubBoost =
        selectedNodeId === 'nachalnika' || stepNodeSet.has('nachalnika');
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'flowEdge',
        zIndex: meta.strokeWidth && meta.strokeWidth > 2 ? 0 : -1,
        data: {
          edge: e,
          dimmed,
          highlighted,
          showLabel: hoverEdge === e.id,
          hubBoost,
          fastDots: highlighted,
          pathStyle: meta.pathStyle,
          strokeWidthOverride: meta.strokeWidth,
          lineColor: meta.lineColor,
        },
      };
    });
  }, [
    section,
    showHubEdges,
    layoutResult.edgeMeta,
    tourActive,
    stepEdgeSet,
    step,
    hoverEdge,
    selectedNodeId,
    stepNodeSet,
  ]);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.type === 'layoutGroup') return;
      setSelectedNodeId(node.id);
    },
    [setSelectedNodeId],
  );

  const onEdgeMouseEnter = useCallback((_: React.MouseEvent, edge: Edge) => {
    setHoverEdge(edge.id);
  }, []);

  const onEdgeMouseLeave = useCallback(() => {
    setHoverEdge(null);
  }, []);

  const layoutKey = `${graphLayout}-${graphKey}`;

  return (
    <div className="graph-wrap">
      <ReactFlow
        key={`${sectionId}-${layoutKey}`}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        onNodeClick={onNodeClick}
        onEdgeMouseEnter={onEdgeMouseEnter}
        onEdgeMouseLeave={onEdgeMouseLeave}
        fitView
        minZoom={0.15}
        maxZoom={1.5}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#2a3355" gap={20} size={1} />
        <Controls showInteractive={false} />
        <MiniMap
          nodeColor={(n) => {
            if (n.type === 'layoutGroup') return '#1e293b';
            const node = getNode(n.id);
            const cat = node ? getCategory(node.category) : undefined;
            return cat?.color ?? '#64748b';
          }}
          maskColor="rgba(11,16,32,0.85)"
        />
        <FitOnSection
          sectionId={sectionId}
          tourActive={tourActive}
          stepNodeIds={[...stepNodeSet]}
          layoutKey={layoutKey}
        />
      </ReactFlow>
    </div>
  );
}