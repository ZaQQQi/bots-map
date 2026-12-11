// Правила статусов замечаний и применение подтверждений.
// Единый источник правды: его импортируют и приложение (src/lib/confirmations.ts),
// и скрипты (scripts/validate-data.mjs, scripts/apply-confirmations.mjs).
// Чистые функции, без обращения к файлам и браузеру.

export const NOTE_TYPES = ['error', 'suggestion', 'improvement', 'risk'];
export const NOTE_SEVERITIES = ['low', 'medium', 'high'];
/** Порядок работы: new (новое) → sent (отправлено ботам на исправление) → in_progress (в работе,
 *  рутина передачи поставила dispatchedAt) → fixed (исправлено, ждёт подтверждения Di) →
 *  confirmed (подтверждено Di, архив). dismissed — Di решил не исправлять (архив).
 *  rejected — старый статус «отклонено» (в списке замечаний, не в архиве); новые отклонения — dismissed.
 *  sent и dismissed ставит только десктоп-приложение. confirmed ставит только Di в десктопе. */
export const NOTE_STATUSES = ['new', 'sent', 'in_progress', 'fixed', 'confirmed', 'dismissed', 'rejected'];
/** «Открытые» = всё, что ещё не подтверждено, не отклонено Di и не rejected. Исправленное открыто до подтверждения. */
export const OPEN_STATUSES = ['new', 'sent', 'in_progress', 'fixed'];
/** В «Архиве замечаний»: подтверждённые и «не исправлять». */
export const ARCHIVE_STATUSES = ['confirmed', 'dismissed'];

export const ACTION_KINDS = ['confirm', 'return', 'send', 'unsend', 'dismiss', 'restore'];
/** Бот-адресат для общего замечания (botId = null) при отправке на исправление */
export const GENERAL_NOTE_RECIPIENT = 'nachalnika';
/** Статусы, из которых можно отправить на исправление */
export const SENDABLE_STATUSES = ['new', 'in_progress'];
/** Статусы, из которых можно нажать «Не исправлять» (для sent — только пока нет dispatchedAt) */
export const DISMISSABLE_STATUSES = ['new', 'sent', 'in_progress'];
export const ACTION_ID_RE = /^a-[A-Za-z0-9_-]{6,60}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const AT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;

export function isOpenStatus(status) {
  return OPEN_STATUSES.includes(status);
}

export function isArchiveStatus(status) {
  return ARCHIVE_STATUSES.includes(status);
}

/** Можно ли нажать «Не исправлять»: new / in_progress / sent без dispatchedAt. */
export function canDismiss(note) {
  if (!note || !DISMISSABLE_STATUSES.includes(note.status)) return false;
  if (note.status === 'sent' && note.dispatchedAt) return false;
  return true;
}

/** Проверка одного действия из файла подтверждений. Возвращает текст ошибки или null. */
export function actionShapeError(a) {
  if (!a || typeof a !== 'object') return 'действие должно быть объектом';
  if (typeof a.id !== 'string' || !ACTION_ID_RE.test(a.id)) return 'id вида a-xxxxxxxx';
  if (typeof a.noteId !== 'string' || !/^n-\d{3,}$/.test(a.noteId)) return 'noteId вида n-001';
  if (!ACTION_KINDS.includes(a.action)) return `action должен быть ${ACTION_KINDS.join(' или ')}`;
  if (typeof a.at !== 'string' || !AT_RE.test(a.at)) return 'at — дата и время ISO';
  if (typeof a.date !== 'string' || !DATE_RE.test(a.date)) return 'date — дата YYYY-MM-DD';
  if (Object.prototype.hasOwnProperty.call(a, 'chosen')) {
    if (a.action !== 'send') return 'chosen допускается только для действия send';
    if (!Array.isArray(a.chosen) || a.chosen.length > 6) {
      return 'chosen должен быть массивом не более чем из 6 номеров';
    }
    const chosen = new Set();
    for (const number of a.chosen) {
      if (!Number.isInteger(number) || number < 1 || number > 20) {
        return 'chosen должен содержать целые номера от 1 до 20';
      }
      if (chosen.has(number)) return 'chosen не должен содержать повторяющиеся номера';
      chosen.add(number);
    }
  }
  if (a.action === 'return') {
    if (typeof a.comment !== 'string' || !a.comment.trim()) return 'для return нужен непустой comment';
    if (a.comment.length > 600) return 'comment длиннее 600 символов';
  } else if (a.action === 'send' || a.action === 'dismiss') {
    // комментарий (fixRequest / dismissReason) необязателен
    if (a.comment !== undefined && a.comment !== null) {
      if (typeof a.comment !== 'string') return 'comment должен быть строкой';
      if (a.comment.length > 600) return 'comment длиннее 600 символов';
    }
  } else if (a.comment !== undefined && a.comment !== null && typeof a.comment !== 'string') {
    return 'comment должен быть строкой';
  }
  return null;
}

/** Файл подтверждений: { version: 1, actions: [...] } → массив корректных действий + список ошибок. */
export function parseConfirmations(json) {
  const errors = [];
  const actions = [];
  if (!json || typeof json !== 'object' || !Array.isArray(json.actions)) {
    return { actions, errors: ['нужен объект { "version": 1, "actions": [...] }'] };
  }
  for (const [i, a] of json.actions.entries()) {
    const err = actionShapeError(a);
    if (err) errors.push(`actions[${i}]: ${err}`);
    else actions.push(a);
  }
  return { actions, errors };
}

/** Объединить списки действий по id (первое вхождение побеждает), порядок по времени. */
export function mergeActions(...lists) {
  const seen = new Map();
  for (const list of lists) {
    for (const a of list ?? []) if (!seen.has(a.id)) seen.set(a.id, a);
  }
  return [...seen.values()].sort(
    (x, y) => x.at.localeCompare(y.at) || x.id.localeCompare(y.id),
  );
}

/** Все id действий, уже внесённых в данные (notes[].appliedActions). */
export function appliedIds(notes) {
  const s = new Set();
  for (const n of notes) for (const id of n.appliedActions ?? []) s.add(id);
  return s;
}

/**
 * Применить одно действие к замечанию. Возвращает { ok, note } или { ok: false, reason }.
 * confirm: только из «Исправлено» → «Подтверждено» (confirmedAt = дата действия).
 * return:  из «Исправлено» или «Подтверждено» → «В работе», с комментарием в returns[].
 * send:    из «Новое» или «В работе» → «Отправлено ботам» (sentAt = время нажатия,
 *          fixRequest = комментарий Di, если есть). Прошлая отметка передачи dispatchedAt снимается.
 * unsend:  из «Отправлено ботам», пока нет dispatchedAt → «Новое», поля отправки снимаются.
 * dismiss: из «Новое», «Отправлено ботам» (без dispatchedAt) или «В работе» → «Отклонено»
 *          (dismissedAt = время нажатия, dismissReason = комментарий, если есть).
 * restore: из «Отклонено» → «Новое»; снимает dismissedAt, dismissReason, sentAt, dispatchedAt, fixRequest.
 */
export function applyAction(note, action) {
  if (action.action === 'send') {
    if (!SENDABLE_STATUSES.includes(note.status)) {
      return {
        ok: false,
        reason: `отправить на исправление можно только «Новое» или «В работе», сейчас «${note.status}»`,
      };
    }
    if (action.chosen !== undefined && !Array.isArray(action.chosen)) {
      return { ok: false, reason: 'выбранные варианты должны быть массивом номеров' };
    }
    const chosen = action.chosen ?? [];
    if (chosen.length > 0) {
      if (!Array.isArray(note.proposals) || chosen.some(
        (number) => !Number.isInteger(number) || number < 1 || number > note.proposals.length,
      )) {
        return { ok: false, reason: 'номер выбранного варианта не найден среди предложений замечания' };
      }
    }
    const next = {
      ...note,
      status: 'sent',
      sentAt: action.at,
      appliedActions: [...(note.appliedActions ?? []), action.id],
    };
    if (chosen.length > 0) next.chosenProposals = [...new Set(chosen)].sort((a, b) => a - b);
    else delete next.chosenProposals;
    const comment = (action.comment ?? '').trim();
    if (comment) next.fixRequest = comment;
    else delete next.fixRequest;
    delete next.dispatchedAt;
    return { ok: true, note: next };
  }
  if (action.action === 'unsend') {
    if (note.status !== 'sent') {
      return { ok: false, reason: `отменить отправку можно только у «Отправлено ботам», сейчас «${note.status}»` };
    }
    if (note.dispatchedAt) {
      return { ok: false, reason: 'замечание уже передано боту (есть dispatchedAt), отменить отправку нельзя' };
    }
    const next = {
      ...note,
      status: 'new',
      appliedActions: [...(note.appliedActions ?? []), action.id],
    };
    delete next.sentAt;
    delete next.fixRequest;
    delete next.chosenProposals;
    return { ok: true, note: next };
  }
  if (action.action === 'dismiss') {
    if (!canDismiss(note)) {
      const why = note.status === 'sent' && note.dispatchedAt
        ? 'замечание уже передано боту (есть dispatchedAt), отклонить нельзя'
        : `«Не исправлять» можно только для «Новое», «Отправлено ботам» (пока не передано) или «В работе», сейчас «${note.status}»`;
      return { ok: false, reason: why };
    }
    const next = {
      ...note,
      status: 'dismissed',
      dismissedAt: action.at,
      appliedActions: [...(note.appliedActions ?? []), action.id],
    };
    const comment = (action.comment ?? '').trim();
    if (comment) next.dismissReason = comment;
    else delete next.dismissReason;
    return { ok: true, note: next };
  }
  if (action.action === 'restore') {
    if (note.status !== 'dismissed') {
      return { ok: false, reason: `вернуть из архива можно только «Отклонено», сейчас «${note.status}»` };
    }
    const next = {
      ...note,
      status: 'new',
      appliedActions: [...(note.appliedActions ?? []), action.id],
    };
    delete next.dismissedAt;
    delete next.dismissReason;
    delete next.sentAt;
    delete next.dispatchedAt;
    delete next.fixRequest;
    delete next.chosenProposals;
    return { ok: true, note: next };
  }
  if (action.action === 'confirm') {
    if (note.status === 'confirmed') return { ok: false, reason: 'уже подтверждено' };
    if (note.status !== 'fixed') {
      return { ok: false, reason: `подтверждать можно только «Исправлено», сейчас «${note.status}»` };
    }
    const date = action.date < (note.resolvedAt ?? '') ? note.resolvedAt : action.date;
    return {
      ok: true,
      note: {
        ...note,
        status: 'confirmed',
        confirmedAt: date,
        appliedActions: [...(note.appliedActions ?? []), action.id],
      },
    };
  }
  if (action.action !== 'return') {
    return { ok: false, reason: `неизвестное действие «${action.action}»` };
  }
  if (note.status !== 'fixed' && note.status !== 'confirmed') {
    return { ok: false, reason: `вернуть можно только «Исправлено» или «Подтверждено», сейчас «${note.status}»` };
  }
  return {
    ok: true,
    note: {
      ...note,
      status: 'in_progress',
      resolvedAt: null,
      confirmedAt: null,
      returns: [
        ...(note.returns ?? []),
        { date: action.date, comment: action.comment.trim(), actionId: action.id },
      ],
      appliedActions: [...(note.appliedActions ?? []), action.id],
    },
  };
}

/**
 * Применить список действий к списку замечаний (исходный не меняется).
 * Уже применённые (id есть в appliedActions) пропускаются.
 * Возвращает { notes, applied: [{action, noteId}], skipped: [{action, reason}] }.
 */
export function applyActions(notes, actions) {
  const done = appliedIds(notes);
  const byId = new Map(notes.map((n) => [n.id, n]));
  const applied = [];
  const skipped = [];
  for (const action of mergeActions(actions)) {
    if (done.has(action.id)) {
      skipped.push({ action, reason: 'уже применено', already: true });
      continue;
    }
    const note = byId.get(action.noteId);
    if (!note) {
      skipped.push({ action, reason: `замечание ${action.noteId} не найдено` });
      continue;
    }
    const r = applyAction(note, action);
    if (!r.ok) {
      skipped.push({ action, reason: r.reason });
      continue;
    }
    byId.set(note.id, r.note);
    done.add(action.id);
    applied.push({ action, noteId: note.id });
  }
  return { notes: notes.map((n) => byId.get(n.id)), applied, skipped };
}
