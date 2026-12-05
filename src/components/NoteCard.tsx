import { Ban, Check, RotateCcw, Send, Undo2 } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { addAction, cancelSend } from '../lib/confirmations';
import { canDismiss } from '../lib/noteRules.mjs';
import { isDesktop } from '../lib/desktop';
import { getNode, getRoutine } from '../lib/data';
import { formatDateRu, formatDateTimeRu } from '../lib/dates';
import {
  NOTE_SEVERITY_LABELS,
  NOTE_STATUS_LABELS,
  NOTE_TYPE_LABELS,
  isOpenNote,
  noteRecipientId,
  reportForNote,
} from '../lib/journal';
import type { Note } from '../types';
import { NodeAvatar } from './NodeAvatar';

/** Карточка замечания: общая для списка «Замечания» и «Архива замечаний» */
export const NoteCard = forwardRef<
  HTMLElement,
  { note: Note; pending: boolean; highlight?: boolean; inArchive?: boolean }
>(function NoteCard({ note: n, pending, highlight, inArchive }, ref) {
  const navigate = useNavigate();
  const { setPendingSelectNodeId, setHighlightRoutineId } = useApp();
  const [returning, setReturning] = useState(false);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [sendComment, setSendComment] = useState('');
  const [dismissing, setDismissing] = useState(false);
  const [dismissComment, setDismissComment] = useState('');
  const bot = n.botId ? getNode(n.botId) : undefined;
  const routine = n.routineId ? getRoutine(n.routineId) : undefined;
  const rep = reportForNote(n.id);
  const lastReturn = n.returns && n.returns.length > 0 ? n.returns[n.returns.length - 1] : undefined;

  function openBot(botId: string) {
    setPendingSelectNodeId(botId);
    navigate('/all');
  }

  function openRoutine(routineId: string) {
    setHighlightRoutineId(routineId);
    navigate('/routines');
  }

  function submitReturn() {
    if (!comment.trim()) return;
    addAction('return', n.id, comment);
    setReturning(false);
    setComment('');
  }

  const desktop = isDesktop();
  const canConfirm = desktop && n.status === 'fixed';
  const canReturn = desktop && (n.status === 'fixed' || n.status === 'confirmed');
  const canSend = desktop && (n.status === 'new' || n.status === 'in_progress');
  const canCancelSend = desktop && n.status === 'sent' && !n.dispatchedAt;
  const canDismissNote = desktop && canDismiss(n);
  const canRestore = desktop && n.status === 'dismissed';
  const recipient = getNode(noteRecipientId(n));

  function submitSend() {
    addAction('send', n.id, sendComment);
    setSending(false);
    setSendComment('');
  }

  function submitDismiss() {
    addAction('dismiss', n.id, dismissComment);
    setDismissing(false);
    setDismissComment('');
  }

  return (
    <article
      ref={ref}
      id={`note-${n.id}`}
      className={`note-card note-card--${n.severity}${highlight ? ' highlight' : ''}${
        isOpenNote(n) ? '' : ' note-card--closed'
      }${n.status === 'fixed' ? ' note-card--fixed' : ''}${n.status === 'dismissed' ? ' note-card--closed' : ''}`}
    >
      <div className="note-card__badges">
        <span className={`tag tag--type-${n.type}`}>{NOTE_TYPE_LABELS[n.type]}</span>
        <span className={`tag tag--sev-${n.severity}`}>
          Важность: {NOTE_SEVERITY_LABELS[n.severity].toLowerCase()}
        </span>
        <span className={`tag tag--status-${n.status}`}>{NOTE_STATUS_LABELS[n.status]}</span>
        {pending && (
          <span
            className="tag tag--pending"
            title="Нажатие ещё не сохранено в git. Нажми «Сохранить в git» в панели сверху."
          >
            не сохранено в git
          </span>
        )}
        <span className="note-card__id">{n.id}</span>
      </div>
      <h3 className="note-card__title">{n.title}</h3>
      <p className="note-card__text">{n.text}</p>

      {n.fixNote && (
        <div className="note-card__fix">
          <strong>Что сделано:</strong> {n.fixNote}
        </div>
      )}
      {n.status === 'in_progress' && lastReturn && (
        <div className="note-card__return">
          <strong>Возвращено {formatDateRu(lastReturn.date)}:</strong> {lastReturn.comment}
        </div>
      )}
      {n.returns && n.returns.length > 1 && (
        <details className="note-card__history">
          <summary>История возвратов ({n.returns.length})</summary>
          <ul>
            {n.returns.map((r, i) => (
              <li key={i}>
                {formatDateRu(r.date)}: {r.comment}
              </li>
            ))}
          </ul>
        </details>
      )}

      {n.status === 'dismissed' && (
        <div className="note-card__dismissed">
          <strong>Не исправлять{n.dismissedAt ? ` · ${formatDateTimeRu(n.dismissedAt)}` : ''}</strong>
          {n.dismissReason && (
            <div className="note-card__sent-comment">
              <strong>Причина:</strong> {n.dismissReason}
            </div>
          )}
        </div>
      )}

      {n.status === 'sent' && (
        <div className="note-card__sent">
          <strong>Отправлено на исправление{n.sentAt ? ` ${formatDateTimeRu(n.sentAt)}` : ''}</strong>
          {recipient && <> · адресат: {recipient.title}{n.botId ? '' : ' (общее замечание)'}</>}
          {n.dispatchedAt ? (
            <> · передано боту {formatDateTimeRu(n.dispatchedAt)}</>
          ) : (
            <> · ждёт передачи боту</>
          )}
          {n.fixRequest && (
            <div className="note-card__sent-comment">
              <strong>Комментарий Di:</strong> {n.fixRequest}
            </div>
          )}
        </div>
      )}

      {(canSend || canCancelSend || canDismissNote) && !sending && !dismissing && (
        <div className="note-card__actions">
          {canSend && (
            <button type="button" className="btn-send" onClick={() => setSending(true)}>
              <Send size={14} />
              Отправить на исправление
              {recipient && !n.botId && <span className="btn-send__to">→ {recipient.title}</span>}
            </button>
          )}
          {canCancelSend && (
            <button
              type="button"
              className="btn-return"
              title="Вернуть статус «Новое». Можно, пока замечание не передано боту."
              onClick={() => cancelSend(n.id)}
            >
              <Undo2 size={14} />
              Отменить отправку
            </button>
          )}
          {canDismissNote && (
            <button
              type="button"
              className="btn-dismiss"
              title="Замечание уйдёт в архив со статусом «Отклонено». Исправлять его не нужно."
              onClick={() => setDismissing(true)}
            >
              <Ban size={14} />
              Не исправлять
            </button>
          )}
        </div>
      )}
      {sending && (
        <div className="note-card__return-form note-card__send-form">
          <label htmlFor={`send-${n.id}`}>
            Комментарий для бота{recipient ? ` «${recipient.title}»` : ''} (необязательно)
          </label>
          <textarea
            id={`send-${n.id}`}
            rows={3}
            value={sendComment}
            maxLength={600}
            autoFocus
            onChange={(e) => setSendComment(e.target.value)}
            placeholder="Например: начни с проверки расписания рутины"
          />
          <p className="note-card__hint">
            Статус станет «Отправлено ботам». В git это попадёт по кнопке «Сохранить в git» в панели сверху.
          </p>
          <div className="note-card__actions">
            <button type="button" className="btn-send btn-send--primary" onClick={submitSend}>
              <Send size={14} />
              Отправить
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setSending(false);
                setSendComment('');
              }}
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {dismissing && (
        <div className="note-card__return-form note-card__send-form">
          <label htmlFor={`dis-${n.id}`}>Почему исправлять не надо (необязательно)</label>
          <textarea
            id={`dis-${n.id}`}
            rows={3}
            value={dismissComment}
            maxLength={600}
            autoFocus
            onChange={(e) => setDismissComment(e.target.value)}
            placeholder="Например: это уже неактуально, рутину убрали"
          />
          <p className="note-card__hint">
            Статус станет «Отклонено», замечание уйдёт в архив. В git это попадёт по кнопке «Сохранить в git».
          </p>
          <div className="note-card__actions">
            <button type="button" className="btn-dismiss btn-dismiss--primary" onClick={submitDismiss}>
              <Ban size={14} />
              Не исправлять
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setDismissing(false);
                setDismissComment('');
              }}
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {(canConfirm || (inArchive && canReturn) || (inArchive && canRestore)) && !returning && !dismissing && (
        <div className="note-card__actions">
          {canConfirm && (
            <button
              type="button"
              className="btn-confirm"
              onClick={() => addAction('confirm', n.id)}
            >
              <Check size={15} />
              Подтверждаю
            </button>
          )}
          {canReturn && (
            <button
              type="button"
              className="btn-return"
              onClick={() => setReturning(true)}
            >
              <RotateCcw size={14} />
              {inArchive ? 'Вернуть в работу' : 'Не исправлено, вернуть'}
            </button>
          )}
          {canRestore && (
            <button
              type="button"
              className="btn-send"
              title="Вернуть статус «Новое». Поля отклонения и отправки снимутся."
              onClick={() => addAction('restore', n.id)}
            >
              <Undo2 size={14} />
              Вернуть
            </button>
          )}
        </div>
      )}
      {returning && (
        <div className="note-card__return-form">
          <label htmlFor={`ret-${n.id}`}>Что не исправлено (комментарий обязателен)</label>
          <textarea
            id={`ret-${n.id}`}
            rows={3}
            value={comment}
            maxLength={600}
            autoFocus
            onChange={(e) => setComment(e.target.value)}
            placeholder="Например: после обновления рутина всё равно показывает старое расписание"
          />
          <div className="note-card__actions">
            <button
              type="button"
              className="btn-return btn-return--primary"
              disabled={!comment.trim()}
              onClick={submitReturn}
            >
              Вернуть в работу
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setReturning(false);
                setComment('');
              }}
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      <div className="note-card__foot">
        <div className="note-card__target">
          {bot ? (
            <button type="button" className="link-btn" onClick={() => openBot(bot.id)}>
              <NodeAvatar node={bot} size={20} />
              {bot.title}
            </button>
          ) : (
            <span className="muted">Общее замечание</span>
          )}
          {routine && (
            <button type="button" className="link-btn" onClick={() => openRoutine(routine.id)}>
              Рутина: {routine.title}
            </button>
          )}
        </div>
        <div className="note-card__dates">
          Записано {formatDateRu(n.date)}
          {n.resolvedAt && n.status !== 'rejected' && (
            <> · исправлено {formatDateRu(n.resolvedAt)}</>
          )}
          {n.resolvedAt && n.status === 'rejected' && (
            <> · отклонено {formatDateRu(n.resolvedAt)}</>
          )}
          {n.confirmedAt && <> · подтверждено {formatDateRu(n.confirmedAt)}</>}
          {n.dismissedAt && n.status === 'dismissed' && (
            <> · отклонено {formatDateTimeRu(n.dismissedAt)}</>
          )}
          {rep && (
            <>
              {' · '}
              <Link to={`/reports/${rep.id}`}>отчёт от {formatDateRu(rep.date)}</Link>
            </>
          )}
        </div>
      </div>
    </article>
  );
});
