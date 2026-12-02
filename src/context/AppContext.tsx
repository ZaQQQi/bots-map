import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

interface TourState {
  tourId: string;
  stepIndex: number;
  autoPlay: boolean;
}

interface AppContextValue {
  showSensitive: boolean;
  setShowSensitive: (v: boolean) => void;
  selectedNodeId: string | null;
  setSelectedNodeId: (id: string | null) => void;
  highlightRoutineId: string | null;
  setHighlightRoutineId: (id: string | null) => void;
  tour: TourState | null;
  startTour: (tourId: string) => void;
  closeTour: () => void;
  setTourStep: (index: number) => void;
  setTourAuto: (v: boolean) => void;
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;
  graphKey: number;
  bumpGraphKey: () => void;
  pendingSelectNodeId: string | null;
  setPendingSelectNodeId: (id: string | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [showSensitive, setShowSensitive] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [highlightRoutineId, setHighlightRoutineId] = useState<string | null>(
    null,
  );
  const [tour, setTour] = useState<TourState | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [graphKey, setGraphKey] = useState(0);
  const [pendingSelectNodeId, setPendingSelectNodeId] = useState<
    string | null
  >(null);

  const startTour = useCallback((tourId: string) => {
    setTour({ tourId, stepIndex: 0, autoPlay: false });
  }, []);

  const closeTour = useCallback(() => setTour(null), []);

  const setTourStep = useCallback((index: number) => {
    setTour((t) => (t ? { ...t, stepIndex: index } : null));
  }, []);

  const setTourAuto = useCallback((v: boolean) => {
    setTour((t) => (t ? { ...t, autoPlay: v } : null));
  }, []);

  const bumpGraphKey = useCallback(() => setGraphKey((k) => k + 1), []);

  const value = useMemo(
    () => ({
      showSensitive,
      setShowSensitive,
      selectedNodeId,
      setSelectedNodeId,
      highlightRoutineId,
      setHighlightRoutineId,
      tour,
      startTour,
      closeTour,
      setTourStep,
      setTourAuto,
      paletteOpen,
      setPaletteOpen,
      graphKey,
      bumpGraphKey,
      pendingSelectNodeId,
      setPendingSelectNodeId,
    }),
    [
      showSensitive,
      selectedNodeId,
      highlightRoutineId,
      tour,
      startTour,
      closeTour,
      setTourStep,
      setTourAuto,
      paletteOpen,
      graphKey,
      bumpGraphKey,
      pendingSelectNodeId,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp вне AppProvider');
  return ctx;
}