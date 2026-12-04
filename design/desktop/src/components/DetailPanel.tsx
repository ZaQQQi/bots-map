import { Lock, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNotes } from '../lib/confirmations';
import {
  data,
  getCategory,
  getNode,
  incomingEdges,
  outgoingEdges,
  routinesForBot,
} from '../lib/data';
import { useApp } from '../context/AppContext';
import { NodeAvatar } from './NodeAvatar';
import {
  NOTE_SEVERITY_LABELS,
  NOTE_TYPE_LABELS,
  isOpenNote,
  notesForBot,
} from '../lib/journal';

function formatField(
  value: string,
  sensitive: boolean,
  showSensitive: boolean,
) {
  if (sensitive && !showSensitive) {
    return (
      <span className="masked">
        <Lock size={12} /> ••••••••
      </span>
    );
  }
  return value;
}

function BotNotes({ botId }: { botId: string }) {
  const { notes } = useNotes();
  const all = notesForBot(notes, botId);
  const open = all.filter(isOpenNote);
  return (
    <div className="detail-section">
      <h4>Замечания{open.length > 0 ? ` (${open.length})` : ''}</h4>
      {open.length === 0 ? (
        <p className="muted">Открытых замечаний нет.</p>
      ) : (
        <ul className="edge-list detail-notes">
          {open.map((n) => (
            <li key={n.id}>
              <Link to={`/notes?id=${n.id}`}>{n.title}</Link>
              <div className="detail-notes__meta">
                <span className={`tag tag--type-${n.type}`}>
                  {NOTE_TYPE_LABELS[n.type]}
                </span>
                <span className={`tag tag--sev-${n.severity}`}>
                  {NOTE_SEVERITY_LABELS[n.severity].toLowerCase()}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {all.length > 0 && (
        <Link
          className="detail-notes__all"
          to={`/notes?bot=${botId}&status=all`}
        >
          Все замечания бота ({all.length}) →
        </Link>
      )}
    </div>
  );
}

export function DetailPanel() {
  const { selectedNodeId, setSelectedNodeId, showSensitive } = useApp();
  if (!selectedNodeId) return null;
  const node = getNode(selectedNodeId);
  if (!node) return null;

  const cat = getCategory(node.category);
  const routines = routinesForBot(node.id);
  const inE = incomingEdges(node.id);
  const outE = outgoingEdges(node.id);

  return (
    <aside className="detail-panel">
      <button
        type="button"
        aria-label="Закрыть"
        onClick={() => setSelectedNodeId(null)}
        style={{
          float: 'right',
          background: 'none',
          border: 'none',
          color: 'var(--text-muted)',
          cursor: 'pointer',
        }}
      >
        <X size={18} />
      </button>
      <div className="detail-panel__head">
        <NodeAvatar node={node} size={52} />
        <div>
          <h3>{node.title}</h3>
          <div className="subtitle">{node.subtitle}</div>
        </div>
      </div>
      <div className="detail-section">
        <h4>Роль</h4>
        <p>{node.role}</p>
      </div>
      {node.does && node.does.length > 0 && (
        <div className="detail-section">
          <h4>Чем занят</h4>
          <ul>
            {node.does.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="detail-section">
        <h4>Состояние</h4>
        <p>
          {data.stateLabels[node.state]}
          {node.lastActivity && (
            <>
              {' '}
              · {node.lastActivity}
              {node.lastActivityNote && ` — ${node.lastActivityNote}`}
            </>
          )}
        </p>
      </div>
      {node.type === 'bot' && routines.length > 0 && (
        <div className="detail-section">
          <h4>Рутины</h4>
          <ul className="edge-list">
            {routines.map((r) => (
              <li key={r.id}>
                <strong>{r.title}</strong>
                <br />
                {r.schedule}{' '}
                <span className={`badge ${r.status}`}>
                  {data.routineStatusLabels[r.status]}
                </span>
                {r.note && <div>{r.note}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {node.type === 'bot' && <BotNotes botId={node.id} />}
      {node.fields.length > 0 && (
        <div className="detail-section">
          <h4>Поля</h4>
          {node.fields.map((f, i) => (
            <div key={i} className="field-row">
              <span>{f.label}</span>
              <span>{formatField(f.value, f.sensitive, showSensitive)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="detail-section">
        <h4>Входящие связи</h4>
        <ul className="edge-list">
          {inE.map((e) => (
            <li key={e.id}>{e.label}</li>
          ))}
          {inE.length === 0 && <li>—</li>}
        </ul>
      </div>
      <div className="detail-section">
        <h4>Исходящие связи</h4>
        <ul className="edge-list">
          {outE.map((e) => (
            <li key={e.id}>{e.label}</li>
          ))}
          {outE.length === 0 && <li>—</li>}
        </ul>
      </div>
      {cat && (
        <div className="detail-section">
          <h4>Категория</h4>
          <p>{cat.label}</p>
        </div>
      )}
    </aside>
  );
}