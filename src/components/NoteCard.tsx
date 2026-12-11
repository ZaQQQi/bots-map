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
import type { Note, NoteProposal } from '../types';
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
  const [selectedProposalNumbers, setSelectedProposalNumbers] = useState<number[]>([]);
  const [dismissing, setDismissing] = useState(false);
  const [dismissComment, setDismissComment] = useState('');
  const bot = n.botId ? getNode(n.botId) : undefined;
  const routine = n.routineId ? getRoutine(n.routineId) : undefined;
  const rep = reportForNote(n.id);
  const lastReturn = n.returns && n.returns.length > 0 ? n.returns[n.returns.length - 1] : undefined;
  const proposals = n.proposals ?? [];
  const closed = n.status === 'confirmed' || n.status === 'dismissed' || n.status === 'rejected';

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
    addAction('send', n.id, sendComment, selectedProposalNumbers);
    setSending(false);
    setSendComment('');
    setSelectedProposalNumbers([]);
  }

  function beginSend() {
    setSelectedProposalNumbers(
      proposals.flatMap((proposal, index) => (proposal.recommended ? [index + 1] : [])),
    );
    setSending(true);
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

      {proposals.length > 0 && (
        closed ? (
          <details className="note-card__proposals note-card__proposals--closed">
            <summary>Предлагаемые решения ({proposals.length})</summary>
            <ProposalList proposals={proposals} chosenProposals={n.chosenProposals} />
          </details>
        ) : (
          <section className="note-card__proposals" aria-label="Предлагаемые решения">
            <h4>Предлагаемые решения</h4>
            <ProposalList proposals={proposals} chosenProposals={n.chosenProposals} />
          </section>
        )
      )}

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
          {proposals.length > 0 && (
            <div className="note-card__sent-comment">
              {n.chosenProposals?.length ? (
                <>
                  <strong>Выбрано:</strong>{' '}
                  {n.chosenProposals
                    .map((number) => `вариант ${number} — ${proposals[number - 1]?.text ?? ''}`)
                    .join('; ')}
                </>
              ) : (
                <strong>Вариант не выбран: бот решает сам</strong>
              )}
            </div>
          )}
        </div>
      )}

      {(canSend || canCancelSend || canDismissNote) && !sending && !dismissing && (
        <div className="note-card__actions">
          {canSend && (
            <button type="button" className="btn-send" onClick={beginSend}>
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
          {proposals.length > 0 && (
            <fieldset className="note-card__proposal-choices">
              <legend>Какой вариант отправить боту</legend>
              {proposals.map((proposal, index) => {
                const number = index + 1;
                return (
                  <label key={number} className="note-card__proposal-choice">
                    <input
                      type="checkbox"
                      checked={selectedProposalNumbers.includes(number)}
                      onChange={(event) => {
                        setSelectedProposalNumbers((selected) => (
                          event.target.checked
                            ? [...selected, number].sort((a, b) => a - b)
                            : selected.filter((item) => item !== number)
                        ));
                      }}
                    />
                    <span>{`№${number}. ${proposal.text}`}</span>
                    {proposal.recommended && <span className="note-card__proposal-recommended">Рекомендует бот</span>}
                  </label>
                );
              })}
              <p className="note-card__hint">
                {selectedProposalNumbers.length > 0
                  ? 'Выбранные варианты будут переданы боту как выбор Di.'
                  : 'Ничего не отмечено — бот получит все варианты и решит сам.'}
              </p>
            </fieldset>
          )}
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
                setSelectedProposalNumbers([]);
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

function ProposalList({
  proposals,
  chosenProposals = [],
}: {
  proposals: NoteProposal[];
  chosenProposals?: number[];
}) {
  const List = proposals.length === 1 ? 'ul' : 'ol';
  return (
    <List className="note-card__proposal-list">
      {proposals.map((proposal, index) => (
        <li
          key={index}
          className={chosenProposals.includes(index + 1) ? 'note-card__proposal--chosen' : undefined}
        >
          <span>{proposal.text}</span>
          {proposal.recommended && <span className="note-card__proposal-recommended">Рекомендует бот</span>}
          {chosenProposals.includes(index + 1) && <span className="note-card__proposal-selected">Выбрано Di</span>}
        </li>
      ))}
    </List>
  );
}
