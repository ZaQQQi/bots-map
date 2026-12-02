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
import {
  edgesForSection,
  getCategory,
  getNode,
  getSection,
  getTour,
} from '../lib/data';
import { useApp } from '../context/AppContext';
import type { Section } from '../types';

const nodeTypes = { botNode: BotNode };
const edgeTypes = { flowEdge: FlowEdge };

function FitOnSection({
  sectionId,
  tourActive,
  stepNodeIds,
}: {
  sectionId: string;
  tourActive: boolean;
  stepNodeIds: string[];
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
  }, [sectionId, fitView, tourActive, stepNodeIds.join(',')]);

  return null;
}

export function GraphView({ sectionId }: { sectionId: string }) {
  const section = getSection(sectionId) as Section;
  const {
    selectedNodeId,
    setSelectedNodeId,
    tour,
    graphKey,
  } = useApp();
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);

  const tourDef = tour ? getTour(tour.tourId) : undefined;
  const step = tourDef?.steps[tour?.stepIndex ?? 0];
  const stepNodeSet = useMemo(
    () => new Set(step?.nodeIds ?? []),
    [step],
  );
  const stepEdgeSet = useMemo(
    () => new Set(step?.edgeIds ?? []),
    [step],
  );
  const tourActive = !!tour;

  const nodes: Node[] = useMemo(() => {
    return section.nodeIds.map((id) => {
      const node = getNode(id)!;
      const pos = section.layout[id] ?? { x: 0, y: 0 };
      const cat = getCategory(node.category);
      const highlighted =
        tourActive && stepNodeSet.has(id);
      const dimmed =
        tourActive && !stepNodeSet.has(id);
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
        },
        selectable: true,
        draggable: false,
        connectable: false,
      };
    });
  }, [
    section,
    selectedNodeId,
    tourActive,
    stepNodeSet,
  ]);

  const edges: Edge[] = useMemo(() => {
    return edgesForSection(section).map((e) => {
      const highlighted = tourActive && stepEdgeSet.has(e.id);
      const dimmed = tourActive && !stepEdgeSet.has(e.id);
      const hubBoost =
        selectedNodeId === 'nachalnika' || stepNodeSet.has('nachalnika');
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'flowEdge',
        data: {
          edge: e,
          dimmed,
          highlighted,
          showLabel: hoverEdge === e.id,
          hubBoost,
          fastDots: highlighted,
        },
      };
    });
  }, [section, tourActive, stepEdgeSet, hoverEdge, selectedNodeId]);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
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

  return (
    <div className="graph-wrap">
      <ReactFlow
        key={`${sectionId}-${graphKey}`}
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
        minZoom={0.2}
        maxZoom={1.5}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#2a3355" gap={20} size={1} />
        <Controls showInteractive={false} />
        <MiniMap
          nodeColor={(n) => {
            const node = getNode(n.id);
            const cat = node ? getCategory(node.category) : undefined;
            return cat?.color ?? '#64748b';
          }}
          maskColor="rgba(11,16,32,0.85)"
        />
        <FitOnSection
          sectionId={sectionId}
          tourActive={tourActive}
          stepNodeIds={step?.nodeIds ?? []}
        />
      </ReactFlow>
    </div>
  );
}