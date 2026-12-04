import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { groupResults, searchAll } from '../lib/search';
import {
  findSectionsForNode,
  getNode,
  routeToSection,
  sectionRoute,
} from '../lib/data';
import { NodeAvatar } from './NodeAvatar';
import { routineById } from '../lib/search';
import { useApp } from '../context/AppContext';

export function CommandPalette() {
  const {
    paletteOpen,
    setPaletteOpen,
    showSensitive,
    setSelectedNodeId,
    setHighlightRoutineId,
    bumpGraphKey,
  } = useApp();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const results = useMemo(
    () => searchAll(query, showSensitive),
    [query, showSensitive],
  );
  const flat = useMemo(() => results, [results]);
  const grouped = useMemo(() => groupResults(results), [results]);

  useEffect(() => {
    if (paletteOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [paletteOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPaletteOpen]);

  useEffect(() => {
    if (!paletteOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPaletteOpen(false);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, flat.length - 1));
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
      }
      if (e.key === 'Enter' && flat[activeIndex]) {
        select(flat[activeIndex]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteOpen, flat, activeIndex]);

  function select(item: (typeof flat)[0]) {
    setPaletteOpen(false);
    if (item.kind === 'routine') {
      setHighlightRoutineId(item.id);
      navigate({ pathname: '/routines', search: location.search });
      return;
    }
    const currentSection = routeToSection(location.pathname.replace(/^\//, ''));
    const sections = findSectionsForNode(item.id);
    const pick =
      sections.find((s) => s.id === currentSection) ?? sections[0];
    if (pick) {
      navigate({
        pathname: sectionRoute(pick.id),
        search: location.search,
      });
      setSelectedNodeId(item.id);
      bumpGraphKey();
    }
  }

  if (!paletteOpen) return null;

  let idx = 0;

  return (
    <div
      className="command-palette-overlay"
      onClick={() => setPaletteOpen(false)}
    >
      <div className="command-palette" onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          placeholder="Искать ботов, сервисы, рутины…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
        />
        <div className="command-results">
          {grouped.length === 0 && query && (
            <div style={{ padding: 12, color: 'var(--text-muted)' }}>
              Ничего не найдено
            </div>
          )}
          {grouped.map((g) => (
            <div key={g.label}>
              <div className="command-group-title">{g.label}</div>
              {g.items.map((item) => {
                const thisIdx = idx++;
                const active = thisIdx === activeIndex;
                return (
                  <button
                    key={`${item.kind}-${item.id}`}
                    type="button"
                    className={`command-item${active ? ' active' : ''}`}
                    onMouseEnter={() => setActiveIndex(thisIdx)}
                    onClick={() => select(item)}
                  >
                    {(() => {
                      const node =
                        item.kind === 'routine'
                          ? getNode(routineById(item.id)?.botId ?? '')
                          : getNode(item.id);
                      return node ? <NodeAvatar node={node} size={28} /> : null;
                    })()}
                    <span className="command-item__text">
                      {item.title}
                      <small>{item.subtitle}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}