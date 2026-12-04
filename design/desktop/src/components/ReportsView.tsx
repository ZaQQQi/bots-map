import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { getNode, getRoutine } from '../lib/data';
import { formatDateRu, formatPeriodRu } from '../lib/dates';
import {
  CHANGE_TYPE_LABELS,
  NOTE_STATUS_LABELS,
  NOTE_TYPE_LABELS,
  getReport,
  reports,
} from '../lib/journal';
import type { Report, ReportTotals } from '../types';
import { useNotes } from '../lib/confirmations';
import { JournalHeader } from './JournalHeader';

const TOTAL_CARDS: { key: keyof ReportTotals; label: string }[] = [
  { key: 'bots', label: 'Ботов' },
  { key: 'botsActive', label: 'Ботов работает' },
  { key: 'routinesActive', label: 'Рутин работает' },
  { key: 'routinesPaused', label: 'Рутин на паузе' },
  { key: 'routinesUnknown', label: 'Не проверено' },
  { key: 'notesOpen', label: 'Замечаний открыто' },
];

function Delta({ now, before }: { now: number; before: number | undefined }) {
  if (before === undefined) return null;
  const d = now - before;
  if (d === 0) return <span className="delta delta--zero">без изменений</span>;
  return (
    <span className={`delta ${d > 0 ? 'delta--up' : 'delta--down'}`}>
      {d > 0 ? '+' : '−'}
      {Math.abs(d)} к прошлому
    </span>
  );
}

function ReportBody({ report, prev }: { report: Report; prev?: Report }) {
  const { notes } = useNotes();
  const getNote = (id: string) => notes.find((n) => n.id === id);
  return (
    <div className="report">
      <div className="report__head">
        <span className={`tag tag--kind-${report.kind}`}>
          {report.kind === 'initial' ? 'Исходное состояние' : 'Еженедельный отчёт'}
        </span>
        <h3>{report.title}</h3>
        <div className="report__meta">
          Отчёт от {formatDateRu(report.date)} · период:{' '}
          {formatPeriodRu(report.periodFrom, report.periodTo)}
        </div>
        <p className="report__summary">{report.summary}</p>
      </div>

      <div className="report-totals">
        {TOTAL_CARDS.map(({ key, label }) => (
          <div key={key} className="report-total">
            <div className="value">{report.totals[key]}</div>
            <div className="label">{label}</div>
            <Delta now={report.totals[key]} before={prev?.totals[key]} />
          </div>
        ))}
      </div>

      <section className="report-block">
        <h4>Итоги</h4>
        <ul className="report-list">
          {report.highlights.map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ul>
      </section>

      <section className="report-block">
        <h4>Что изменилось</h4>
        {report.changes.length === 0 ? (
          <p className="muted">
            {report.kind === 'initial'
              ? 'Изменений нет: это первый снимок.'
              : 'За период изменений нет.'}
          </p>
        ) : (
          <ul className="change-list">
            {report.changes.map((c, i) => {
              const bot = c.botId ? getNode(c.botId) : undefined;
              const routine = c.routineId ? getRoutine(c.routineId) : undefined;
              return (
                <li key={i} className="change-item">
                  <span className={`tag tag--change-${c.type}`}>
                    {CHANGE_TYPE_LABELS[c.type]}
                  </span>
                  <div>
                    <strong>{c.title}</strong>
                    {(bot || routine) && (
                      <span className="muted">
                        {' '}
                        · {bot?.title}
                        {routine ? ` · ${routine.title}` : ''}
                      </span>
                    )}
                    <div className="change-item__text">{c.text}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {report.spend && (
        <section className="report-block">
          <h4>Расход · {report.spend.periodLabel}</h4>
          <div className="spend-list">
            {report.spend.items.map((s, i) => {
              const bot = s.botId ? getNode(s.botId) : undefined;
              return (
                <div key={i} className="spend-row">
                  <span className="spend-row__label">
                    {bot?.title ?? s.label}
                  </span>
                  <span className="spend-row__bar">
                    <span style={{ width: `${Math.min(100, s.percent)}%` }} />
                  </span>
                  <span className="spend-row__pct">{s.percent}%</span>
                </div>
              );
            })}
          </div>
          {report.spend.note && (
            <p className="muted">{report.spend.note}</p>
          )}
        </section>
      )}

      {(report.notesOpened.length > 0 ||
        report.notesResolved.length > 0 ||
        (report.notesConfirmed?.length ?? 0) > 0) && (
        <section className="report-block">
          <h4>Замечания в этом отчёте</h4>
          {report.notesOpened.length > 0 && (
            <>
              <div className="report-block__sub">
                Записано ({report.notesOpened.length})
              </div>
              <ul className="report-notes">
                {report.notesOpened.map((id) => {
                  const n = getNote(id);
                  if (!n) return null;
                  return (
                    <li key={id}>
                      <Link to={`/notes?id=${id}`}>{n.title}</Link>
                      <span className="muted">
                        {' '}
                        · {NOTE_TYPE_LABELS[n.type]} ·{' '}
                        {NOTE_STATUS_LABELS[n.status].toLowerCase()}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {report.notesResolved.length > 0 && (
            <>
              <div className="report-block__sub">
                Исправлено ({report.notesResolved.length})
              </div>
              <ul className="report-notes">
                {report.notesResolved.map((id) => {
                  const n = getNote(id);
                  if (!n) return null;
                  return (
                    <li key={id}>
                      <Link to={`/notes?id=${id}`}>{n.title}</Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {(report.notesConfirmed?.length ?? 0) > 0 && (
            <>
              <div className="report-block__sub">
                Подтверждено Di ({report.notesConfirmed!.length})
              </div>
              <ul className="report-notes">
                {report.notesConfirmed!.map((id) => {
                  const n = getNote(id);
                  if (!n) return null;
                  return (
                    <li key={id}>
                      <Link to={`/notes?id=${id}`}>{n.title}</Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}

export function ReportsView() {
  const { reportId } = useParams();
  const navigate = useNavigate();

  if (reports.length === 0) {
    return (
      <>
        <JournalHeader
          title="Отчёты"
          desc="Еженедельные отчёты по ботам и рутинам."
        />
        <div className="page-scroll">
          <div className="empty-state">Отчётов пока нет.</div>
        </div>
      </>
    );
  }

  const report = reportId ? getReport(reportId) : reports[0];
  if (!report) return <Navigate to="/reports" replace />;

  const idx = reports.findIndex((r) => r.id === report.id);
  const newer = idx > 0 ? reports[idx - 1] : undefined;
  const older = idx < reports.length - 1 ? reports[idx + 1] : undefined;
  const isLatest = idx === 0;

  return (
    <>
      <JournalHeader
        title="Отчёты"
        desc="Что изменилось у ботов и рутин за неделю: новые и удалённые, паузы, расписания, расход. Последний отчёт сверху, прошлые справа."
      >
        <div className="report-nav">
          <button
            type="button"
            className="btn-ghost"
            disabled={!older}
            onClick={() => older && navigate(`/reports/${older.id}`)}
          >
            <ChevronLeft size={16} />
            Раньше
          </button>
          <select
            className="filter-select report-nav__select"
            aria-label="Дата отчёта"
            value={report.id}
            onChange={(e) =>
              navigate(
                e.target.value === reports[0].id
                  ? '/reports'
                  : `/reports/${e.target.value}`,
              )
            }
          >
            {reports.map((r) => (
              <option key={r.id} value={r.id}>
                {formatDateRu(r.date)}
                {r.id === reports[0].id ? ' (последний)' : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn-ghost"
            disabled={!newer}
            onClick={() =>
              newer &&
              navigate(newer.id === reports[0].id ? '/reports' : `/reports/${newer.id}`)
            }
          >
            Позже
            <ChevronRight size={16} />
          </button>
          {!isLatest && (
            <Link to="/reports" className="report-nav__latest">
              К последнему отчёту
            </Link>
          )}
          <span className="muted report-nav__count">
            Всего отчётов: {reports.length}
          </span>
        </div>
      </JournalHeader>
      <div className="page-scroll">
        <div className="reports-layout">
          <ReportBody report={report} prev={older} />
          <aside className="reports-archive" aria-label="Архив отчётов">
            <h4>Все отчёты</h4>
            <ul>
              {reports.map((r, i) => (
                <li key={r.id}>
                  <Link
                    to={i === 0 ? '/reports' : `/reports/${r.id}`}
                    className={`reports-archive__item${
                      r.id === report.id ? ' active' : ''
                    }`}
                  >
                    <span className="reports-archive__date">
                      {formatDateRu(r.date)}
                    </span>
                    <span className="reports-archive__title">
                      {i === 0 ? 'Последний · ' : ''}
                      {r.title}
                    </span>
                    <span className="reports-archive__meta">
                      изменений: {r.changes.length} · рутин на паузе:{' '}
                      {r.totals.routinesPaused}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </>
  );
}
