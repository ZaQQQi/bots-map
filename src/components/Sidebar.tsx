import { NavLink, useLocation } from 'react-router-dom';
import { Archive, BookMarked, ClipboardList, FileText, Gauge, Lock, Search } from 'lucide-react';
import { data, sectionMenuCount } from '../lib/data';
import { resolveIcon } from '../lib/icons';
import { useApp } from '../context/AppContext';
import { useState } from 'react';
import { formatDateRu } from '../lib/dates';
import { useNotes } from '../lib/confirmations';
import { notesCountByStatus } from '../lib/journal';
import { skillsData } from '../lib/skills';

const routes: Record<string, string> = {
  all: '/all',
  trading: '/trading',
  x: '/x',
  code: '/code',
  services: '/services',
  routines: '/routines',
};

export function Sidebar() {
  const { showSensitive, setShowSensitive, setPaletteOpen } = useApp();
  const location = useLocation();
  const layoutParam = new URLSearchParams(location.search).get('layout');
  const graphSearch = layoutParam ? `?layout=${layoutParam}` : '';
  const [notesOpen, setNotesOpen] = useState(false);
  const { notes } = useNotes();
  const counts = notesCountByStatus(notes);
  const open = counts.new + counts.sent + counts.in_progress + counts.fixed;

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <h1>{data.meta.title}</h1>
        <p>{data.meta.subtitle}</p>
      </div>
      <button
        type="button"
        className="search-trigger"
        onClick={() => setPaletteOpen(true)}
      >
        <Search size={16} />
        Поиск…
        <kbd>Ctrl K</kbd>
      </button>
      <label className="toggle-sensitive">
        <input
          type="checkbox"
          checked={showSensitive}
          onChange={(e) => setShowSensitive(e.target.checked)}
        />
        <span>
          Показывать чувствительные данные —{' '}
          {showSensitive ? 'показаны' : 'скрыты'}
          {!showSensitive && <Lock size={12} style={{ marginLeft: 4 }} />}
        </span>
      </label>
      <ul className="nav-list">
        {data.sections.map((s) => (
          <li key={s.id} className="nav-item">
            <NavLink
              to={{ pathname: routes[s.id], search: graphSearch }}
              className={({ isActive }) =>
                `nav-link${isActive ? ' active' : ''}`
              }
            >
              {resolveIcon(s.icon, 18)}
              <span>{s.title}</span>
              <span className="nav-link__count">{sectionMenuCount(s)}</span>
            </NavLink>
          </li>
        ))}
        <li className="nav-divider" aria-hidden />
        <li className="nav-item">
          <NavLink
            to="/reports"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            <FileText size={18} />
            <span>Отчёты</span>
          </NavLink>
        </li>
        <li className="nav-item">
          <NavLink
            to="/usage"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            <Gauge size={18} />
            <span>Расход лимита</span>
          </NavLink>
        </li>
        <li className="nav-item">
          <NavLink
            to="/skills"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            <BookMarked size={18} />
            <span>Навыки</span>
            <span className="nav-link__count">{skillsData.bots?.length ?? 0}</span>
          </NavLink>
        </li>
        <li className="nav-item">
          <NavLink
            to="/notes"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            <ClipboardList size={18} />
            <span>Замечания</span>
            <span className="nav-link__count">{open}</span>
          </NavLink>
        </li>
        <li className="nav-item">
          <NavLink
            to="/archive"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            <Archive size={18} />
            <span>Архив замечаний</span>
            <span className="nav-link__count">{counts.confirmed + counts.dismissed}</span>
          </NavLink>
        </li>
      </ul>
      <div className="sidebar__footer">
        <button type="button" onClick={() => setNotesOpen(true)}>
          Обновлено: {formatDateRu(data.meta.updatedAt)}
        </button>
      </div>
      {notesOpen && (
        <div
          className="meta-notes-dialog"
          role="dialog"
          aria-modal
          onClick={() => setNotesOpen(false)}
        >
          <div
            className="inner"
            onClick={(e) => e.stopPropagation()}
          >
            <strong>О данных</strong>
            <p className="meta-notes">{data.meta.howToUpdate}</p>
            <ul className="meta-notes">
              {data.meta.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
            <button type="button" onClick={() => setNotesOpen(false)}>
              Закрыть
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}