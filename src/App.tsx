import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/Sidebar';
import { SectionHeader } from './components/SectionHeader';
import { GraphView } from './components/GraphView';
import { DetailPanel } from './components/DetailPanel';
import { TourBar } from './components/TourBar';
import { CommandPalette } from './components/CommandPalette';
import { RoutinesView } from './components/RoutinesView';
import { ReportsView } from './components/ReportsView';
import { UsageView } from './components/UsageView';
import { NotesView } from './components/NotesView';
import { ArchiveView } from './components/ArchiveView';
import { UndoToast } from './components/UndoToast';
import { getSection, routeToSection } from './lib/data';
import type { BootResult } from './lib/boot';
import { refreshPinStatus, useSession } from './lib/desktopSession';
import { PinScreen } from './components/PinScreen';
import { DesktopBar } from './components/DesktopBar';
import { DesktopGate } from './components/DesktopGate';
import { GraphLayoutProvider } from './context/GraphLayoutContext';
import { SkillsView } from './components/SkillsView';
import { BackupScheduler } from './components/BackupManager';
import { CloseDialog } from './components/CloseDialog';

function SectionPage() {
  const { sectionId = 'all' } = useParams();
  const sid = routeToSection(sectionId);
  const section = getSection(sid);
  const {
    bumpGraphKey,
    setSelectedNodeId,
    pendingSelectNodeId,
    setPendingSelectNodeId,
  } = useApp();

  useEffect(() => {
    bumpGraphKey();
    if (pendingSelectNodeId) {
      setSelectedNodeId(pendingSelectNodeId);
      setPendingSelectNodeId(null);
    } else {
      setSelectedNodeId(null);
    }
    // pendingSelectNodeId читаем только при смене раздела (см. промпт: выделение после навигации)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- намеренно только sid
  }, [sid, bumpGraphKey, setSelectedNodeId, setPendingSelectNodeId]);

  if (!section) return null;

  return (
    <>
      <SectionHeader sectionId={sid} />
      <div className="content-row">
        <div className={`graph-column fresh`} key={sid}>
          {section.kind === 'graph' ? (
            <GraphView sectionId={sid} />
          ) : (
            <RoutinesView />
          )}
        </div>
        <DetailPanel />
      </div>
    </>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/all" replace />} />
      <Route path="/reports" element={<ReportsView />} />
      <Route path="/reports/:reportId" element={<ReportsView />} />
      <Route path="/usage" element={<UsageView />} />
      <Route path="/skills" element={<SkillsView />} />
      <Route path="/skills/:botId" element={<SkillsView />} />
      <Route path="/notes" element={<NotesView />} />
      <Route path="/archive" element={<ArchiveView />} />
      <Route path="/:sectionId" element={<SectionPage />} />
    </Routes>
  );
}

export default function App({ boot }: { boot: BootResult }) {
  const session = useSession();
  useEffect(() => {
    if (boot.desktop) void refreshPinStatus();
  }, [boot.desktop]);

  if (boot.desktop && (!session.pin || !session.pin.unlocked)) {
    return (
      <>
        <PinScreen />
        <CloseDialog />
      </>
    );
  }

  const shell = (
    <AppProvider>
      <HashRouter>
        <GraphLayoutProvider>
          <div className="app-shell">
            <Sidebar />
            <main className="main-area">
              <DesktopBar />
              <BackupScheduler />
              <AppRoutes />
            </main>
          </div>
          <TourBar />
          <CommandPalette />
          <UndoToast />
        </GraphLayoutProvider>
      </HashRouter>
    </AppProvider>
  );

  return (
    <>
      {boot.desktop ? <DesktopGate>{shell}</DesktopGate> : shell}
      {boot.desktop && <CloseDialog />}
    </>
  );
}