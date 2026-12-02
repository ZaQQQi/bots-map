import { Play } from 'lucide-react';
import { useRef, useState } from 'react';
import { computeSectionCounters, data, getSection } from '../lib/data';
import { useApp } from '../context/AppContext';
import {
  CounterListDialog,
  type CounterDialogMode,
} from './CounterListDialog';
import { LayoutSwitcher, layoutLegendHint } from './LayoutSwitcher';
import { useGraphLayout } from '../context/GraphLayoutContext';
import { OpenNotesCounter } from './OpenNotesCounter';
import { UpdatedAt } from './UpdatedAt';

export function SectionHeader({ sectionId }: { sectionId: string }) {
  const section = getSection(sectionId);
  const { startTour } = useApp();
  const { graphLayout } = useGraphLayout();
  const [dialogMode, setDialogMode] = useState<CounterDialogMode | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const dialogPanelId = 'counter-list-dialog-panel';

  if (!section) return null;

  const c = computeSectionCounters(section);

  function openDialog(
    mode: CounterDialogMode,
    el: HTMLButtonElement | null,
  ) {
    returnFocusRef.current = el;
    setDialogMode(mode);
  }

  function onCounterKey(
    e: React.KeyboardEvent,
    mode: CounterDialogMode,
    el: HTMLButtonElement | null,
  ) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openDialog(mode, el);
    }
  }

  return (
    <header className="section-header">
      <div className="section-header__top">
        <h2>{section.title}</h2>
        <UpdatedAt />
      </div>
      <p className="desc">{section.description}</p>
      <div className="counters">
        <button
          type="button"
          className="counter-card counter-card--btn"
          aria-label={`${c.bots} ботов, открыть список`}
          aria-expanded={dialogMode === 'bots'}
          aria-controls={dialogPanelId}
          onClick={(e) => openDialog('bots', e.currentTarget)}
          onKeyDown={(e) => onCounterKey(e, 'bots', e.currentTarget)}
        >
          <div className="value">{c.bots}</div>
          <div className="label">Ботов</div>
          <div className="sub">
            работают {c.botsActive} · простаивают{' '}
            {c.botsIdle + c.botsDormant}
          </div>
          <span className="counter-hint">Нажми, чтобы открыть список</span>
        </button>
        <button
          type="button"
          className="counter-card counter-card--btn"
          aria-label={`${c.routinesActive} рутин работает, открыть список`}
          aria-expanded={dialogMode === 'routines-active'}
          aria-controls={dialogPanelId}
          onClick={(e) => openDialog('routines-active', e.currentTarget)}
          onKeyDown={(e) =>
            onCounterKey(e, 'routines-active', e.currentTarget)
          }
        >
          <div className="value">{c.routinesActive}</div>
          <div className="label">Рутин работает</div>
          <span className="counter-hint">Нажми, чтобы открыть список</span>
        </button>
        <div className="counter-card counter-card--stack">
          <button
            type="button"
            className="counter-card counter-card--btn counter-card--inner"
            aria-label={`${c.routinesPaused} рутин на паузе, открыть список`}
            aria-expanded={dialogMode === 'routines-paused'}
            aria-controls={dialogPanelId}
            onClick={(e) => openDialog('routines-paused', e.currentTarget)}
            onKeyDown={(e) =>
              onCounterKey(e, 'routines-paused', e.currentTarget)
            }
          >
            <div className="value">{c.routinesPaused}</div>
            <div className="label">Рутин на паузе</div>
            <span className="counter-hint">Нажми, чтобы открыть список</span>
          </button>
          {c.routinesUnknown > 0 && (
            <button
              type="button"
              className="counter-unknown-btn"
              aria-label={`${c.routinesUnknown} рутин не проверено, открыть список`}
              aria-expanded={dialogMode === 'routines-unknown'}
              aria-controls={dialogPanelId}
              onClick={(e) => openDialog('routines-unknown', e.currentTarget)}
              onKeyDown={(e) =>
                onCounterKey(e, 'routines-unknown', e.currentTarget)
              }
            >
              ещё {c.routinesUnknown} не проверено
            </button>
          )}
        </div>
        <OpenNotesCounter />
      </div>
      {section.tour && (
        <button
          type="button"
          className="btn-tour"
          onClick={() => startTour(section.tour!)}
        >
          <Play size={16} />
          Объяснить схему по шагам
        </button>
      )}
      {section.kind === 'graph' && <LayoutSwitcher />}
      {section.kind === 'graph' && (
        <div className="legend-row">
          <div className="legend-cats">
            {data.categories.map((cat) => (
              <span key={cat.id} className="legend-item">
                <span
                  className="legend-dot"
                  style={{ background: cat.color }}
                />
                {cat.label}
              </span>
            ))}
          </div>
          <div className="legend-edges">
            {layoutLegendHint(graphLayout).map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
        </div>
      )}
      {dialogMode && (
        <CounterListDialog
          sectionId={sectionId}
          mode={dialogMode}
          onClose={() => setDialogMode(null)}
          returnFocusRef={returnFocusRef}
        />
      )}
    </header>
  );
}