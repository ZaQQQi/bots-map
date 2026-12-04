import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  GRAPH_LAYOUT_STORAGE_KEY,
  parseGraphLayoutId,
  readStoredGraphLayout,
  type GraphLayoutId,
} from '../lib/graphLayoutIds';
import { useApp } from './AppContext';

interface GraphLayoutContextValue {
  graphLayout: GraphLayoutId;
  setGraphLayout: (id: GraphLayoutId) => void;
}

const GraphLayoutContext = createContext<GraphLayoutContextValue | null>(null);

function layoutFromLocation(search: string): GraphLayoutId {
  const fromUrl = new URLSearchParams(search).get('layout');
  if (fromUrl) return parseGraphLayoutId(fromUrl);
  return readStoredGraphLayout();
}

export function GraphLayoutProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { bumpGraphKey } = useApp();
  const [graphLayout, setGraphLayoutState] = useState<GraphLayoutId>(() =>
    layoutFromLocation(location.search),
  );

  useEffect(() => {
    setGraphLayoutState(layoutFromLocation(location.search));
  }, [location.pathname, location.search]);

  const setGraphLayout = useCallback(
    (id: GraphLayoutId) => {
      try {
        localStorage.setItem(GRAPH_LAYOUT_STORAGE_KEY, id);
      } catch {
        /* ignore */
      }
      setGraphLayoutState(id);
      const params = new URLSearchParams(location.search);
      if (id === 'current') params.delete('layout');
      else params.set('layout', id);
      const q = params.toString();
      navigate(
        { pathname: location.pathname, search: q ? `?${q}` : '' },
        { replace: true },
      );
      bumpGraphKey();
    },
    [location.pathname, location.search, navigate, bumpGraphKey],
  );

  const value = useMemo(
    () => ({ graphLayout, setGraphLayout }),
    [graphLayout, setGraphLayout],
  );

  return (
    <GraphLayoutContext.Provider value={value}>
      {children}
    </GraphLayoutContext.Provider>
  );
}

export function useGraphLayout(): GraphLayoutContextValue {
  const ctx = useContext(GraphLayoutContext);
  if (!ctx) throw new Error('useGraphLayout вне GraphLayoutProvider');
  return ctx;
}