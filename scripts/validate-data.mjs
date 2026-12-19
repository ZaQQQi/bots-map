import { existsSync, readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import {
  GENERAL_NOTE_RECIPIENT,
  ACTION_ID_RE,
  NOTE_SEVERITIES,
  NOTE_STATUSES,
  NOTE_TYPES,
  OPEN_STATUSES,
  parseConfirmations,
} from '../src/lib/noteRules.mjs';
import { scanSecrets } from './secret-scan.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dataPath = join(root, 'src', 'data', 'bots.json');

function fail(msg) {
  console.error(`Ошибка валидации данных: ${msg}`);
  process.exit(1);
}

let data;
try {
  data = JSON.parse(readFileSync(dataPath, 'utf8'));
} catch (e) {
  fail(`не удалось прочитать ${dataPath}: ${e.message}`);
}

function checkDuplicates(items, what, getId) {
  const seen = new Set();
  for (const item of items ?? []) {
    const id = getId(item);
    if (seen.has(id)) fail(`повторяющийся id «${id}» (${what})`);
    seen.add(id);
  }
}

checkDuplicates(data.nodes, 'узел', (n) => n.id);
checkDuplicates(data.edges, 'ребро', (e) => e.id);
checkDuplicates(data.routines, 'рутина', (r) => r.id);
checkDuplicates(data.tours, 'тур', (t) => t.id);
checkDuplicates(data.sections, 'раздел', (s) => s.id);

const nodeIds = new Set((data.nodes ?? []).map((n) => n.id));
const edgeIds = new Set((data.edges ?? []).map((e) => e.id));
const routineIds = new Set((data.routines ?? []).map((r) => r.id));
const tourIds = new Set((data.tours ?? []).map((t) => t.id));
const categoryIds = new Set((data.categories ?? []).map((c) => c.id));

for (const e of data.edges ?? []) {
  if (!nodeIds.has(e.source)) fail(`ребро «${e.id}»: source «${e.source}» не найден среди nodes`);
  if (!nodeIds.has(e.target)) fail(`ребро «${e.id}»: target «${e.target}» не найден среди nodes`);
}

const optionalDateRe =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/;

function validateOptionalRoutineDate(routine, fieldName) {
  if (!(fieldName in routine)) return;
  const v = routine[fieldName];
  if (v === null || v === undefined) return;
  if (typeof v !== 'string' || v.trim() === '') {
    fail(
      `рутина «${routine.id}»: поле «${fieldName}» должно быть null или непустой строкой`,
    );
  }
  if (!optionalDateRe.test(v.trim())) {
    fail(
      `рутина «${routine.id}»: поле «${fieldName}» должно быть датой YYYY-MM-DD или ISO-датой/временем`,
    );
  }
}

for (const r of data.routines ?? []) {
  if (!nodeIds.has(r.botId)) fail(`рутина «${r.id}»: botId «${r.botId}» не найден среди nodes`);
  validateOptionalRoutineDate(r, 'since');
  validateOptionalRoutineDate(r, 'nextRun');
}

for (const n of data.nodes ?? []) {
  for (const rid of n.routines ?? []) {
    if (!routineIds.has(rid)) fail(`у узла «${n.id}» в routines указан неизвестный id «${rid}»`);
  }
}

for (const r of data.routines ?? []) {
  const bot = data.nodes.find((n) => n.id === r.botId);
  if (bot && !(bot.routines ?? []).includes(r.id)) {
    fail(`рутина «${r.id}» не перечислена в routines бота «${r.botId}»`);
  }
}

for (const t of data.tours ?? []) {
  for (const step of t.steps ?? []) {
    for (const nid of step.nodeIds ?? []) {
      if (!nodeIds.has(nid)) fail(`тур «${t.id}»: неизвестный nodeId «${nid}» в шаге`);
    }
    for (const eid of step.edgeIds ?? []) {
      if (!edgeIds.has(eid)) fail(`тур «${t.id}»: неизвестный edgeId «${eid}» в шаге`);
    }
  }
}

function validateSchemeArray(arr, path, requireColor = true) {
  if (!arr) return;
  if (!Array.isArray(arr)) fail(`${path} должен быть массивом`);
  const seen = new Set();
  for (const item of arr) {
    if (!item.id || typeof item.id !== 'string' || !item.id.trim()) {
      fail(`${path}: у элемента нужен непустой id`);
    }
    if (seen.has(item.id)) fail(`${path}: повторяющийся id «${item.id}»`);
    seen.add(item.id);
    if (!item.label || typeof item.label !== 'string' || !item.label.trim()) {
      fail(`${path}: у «${item.id}» нужен непустой label`);
    }
    if (requireColor && item.colorCategory && !categoryIds.has(item.colorCategory)) {
      fail(
        `${path}: у «${item.id}» colorCategory «${item.colorCategory}» не найден в categories`,
      );
    }
    for (const nid of item.nodeIds ?? []) {
      if (!nodeIds.has(nid)) {
        fail(`${path}: у «${item.id}» неизвестный nodeId «${nid}»`);
      }
    }
    for (const eid of item.edgeIds ?? []) {
      if (!edgeIds.has(eid)) {
        fail(`${path}: у «${item.id}» неизвестный edgeId «${eid}»`);
      }
    }
  }
  return seen;
}

const ls = data.layoutSchemes;
if (ls !== undefined && ls !== null && typeof ls !== 'object') {
  fail('layoutSchemes должен быть объектом');
}
const laneSchemeIds = validateSchemeArray(ls?.lanes, 'layoutSchemes.lanes');
const metroLineIds = validateSchemeArray(ls?.metroLines, 'layoutSchemes.metroLines');
const clusterSchemeIds = validateSchemeArray(ls?.clusters, 'layoutSchemes.clusters');

for (const n of data.nodes ?? []) {
  if (n.lane !== undefined) {
    if (typeof n.lane !== 'string' || !n.lane.trim()) {
      fail(`узел «${n.id}»: lane должен быть непустой строкой`);
    }
    if (laneSchemeIds && !laneSchemeIds.has(n.lane)) {
      fail(
        `узел «${n.id}»: lane «${n.lane}» не найден в layoutSchemes.lanes`,
      );
    }
  }
}

for (const e of data.edges ?? []) {
  if (e.line !== undefined) {
    if (typeof e.line !== 'string' || !e.line.trim()) {
      fail(`ребро «${e.id}»: line должен быть непустой строкой`);
    }
    if (metroLineIds && !metroLineIds.has(e.line)) {
      fail(
        `ребро «${e.id}»: line «${e.line}» не найден в layoutSchemes.metroLines`,
      );
    }
  }
}

for (const s of data.sections ?? []) {
  for (const nid of s.nodeIds ?? []) {
    if (!nodeIds.has(nid)) fail(`раздел «${s.id}»: неизвестный nodeId «${nid}»`);
  }
  if (s.kind === 'graph') {
    const layout = s.layout ?? {};
    for (const nid of s.nodeIds ?? []) {
      if (!layout[nid]) fail(`раздел «${s.id}»: нет layout для узла «${nid}»`);
    }
  }
  if (s.tour && !tourIds.has(s.tour)) {
    fail(`раздел «${s.id}»: tour «${s.tour}» не найден в tours`);
  }
}

const isoDateTimeRe = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
/** Дата и время ISO с часовым поясом: 2026-12-04T21:47:05+03:00 */
function checkIsoDateTime(value, what) {
  if (typeof value !== 'string' || !isoDateTimeRe.test(value) || Number.isNaN(Date.parse(value))) {
    fail(`${what}: нужны дата и время ISO с часовым поясом (например 2026-12-04T21:47:05+03:00), получено «${value}»`);
  }
  return value;
}

const agentIdRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const avatarsDir = join(root, 'src', 'assets', 'avatars');
for (const n of data.nodes ?? []) {
  if (n.avatar === undefined) continue;
  if (typeof n.avatar !== 'string' || !n.avatar.trim()) {
    fail(`узел «${n.id}»: avatar должен быть непустой строкой`);
  }
  if (n.avatar.includes('/') || n.avatar.includes('\\') || n.avatar.includes('..')) {
    fail(`узел «${n.id}»: avatar должен быть именем файла без пути`);
  }
  try {
    readFileSync(join(avatarsDir, n.avatar));
  } catch {
    fail(
      `узел «${n.id}»: файл аватарки src/assets/avatars/${n.avatar} не найден`,
    );
  }
}

// agentId: у каждого бота должен быть id агента — по нему рутина отправки на исправление пишет боту
{
  const seenAgent = new Map();
  for (const n of data.nodes ?? []) {
    if (n.type === 'bot') {
      if (typeof n.agentId !== 'string' || !agentIdRe.test(n.agentId)) {
        fail(`бот «${n.id}»: нужен agentId (id агента, UUID)`);
        continue;
      }
      if (seenAgent.has(n.agentId)) fail(`бот «${n.id}»: agentId совпадает с ботом «${seenAgent.get(n.agentId)}»`);
      seenAgent.set(n.agentId, n.id);
    } else if (n.agentId !== undefined) {
      fail(`узел «${n.id}»: agentId допустим только у ботов (type bot)`);
    }
  }
  const general = (data.nodes ?? []).find((n) => n.id === GENERAL_NOTE_RECIPIENT);
  if (!general || general.type !== 'bot') {
    fail(`адресат общих замечаний «${GENERAL_NOTE_RECIPIENT}» не найден среди ботов`);
  }
}


/* ===================== Журнал обновлений: updatedAt, отчёты, замечания ===================== */

const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;

function checkIsoDate(value, what) {
  if (typeof value !== 'string' || !isoDateRe.test(value)) {
    fail(`${what}: нужна дата YYYY-MM-DD, получено «${value}»`);
  }
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
    fail(`${what}: «${value}» — не существующая дата`);
  }
  return value;
}

function checkNonEmptyString(value, what, maxLen = 2000) {
  if (typeof value !== 'string' || !value.trim()) fail(`${what}: нужна непустая строка`);
  if (value.length > maxLen) fail(`${what}: длиннее ${maxLen} символов`);
}

function readJson(relPath) {
  const full = join(root, 'src', 'data', relPath);
  try {
    return { text: readFileSync(full, 'utf8'), json: JSON.parse(readFileSync(full, 'utf8')) };
  } catch (e) {
    fail(`не удалось прочитать ${full}: ${e.message}`);
  }
}

// Запрет секретов: ключи, адреса кошельков, вебхуки, почты, chat id
const botsText = readFileSync(dataPath, 'utf8');
const reportsFile = readJson('reports.json');
const notesFile = readJson('notes.json');
const usageFile = readJson('usage.json');
const skillsFile = readJson('skills.json');
const backupConfigFile = readJson('backup-config.json');
for (const [text, name] of [
  [botsText, 'bots.json'],
  [reportsFile.text, 'reports.json'],
  [notesFile.text, 'notes.json'],
  [usageFile.text, 'usage.json'],
  [skillsFile.text, 'skills.json'],
  [backupConfigFile.text, 'backup-config.json'],
]) {
  try {
    scanSecrets(text, name);
  } catch (error) {
    fail(error.message);
  }
}

// --- meta.updatedAt
const updatedAt = checkIsoDate(data.meta?.updatedAt, 'meta.updatedAt');
const generatedAtOk = data.meta?.generatedAt;
if (typeof generatedAtOk === 'string' && isoDateRe.test(generatedAtOk) && updatedAt < generatedAtOk) {
  fail(`meta.updatedAt (${updatedAt}) раньше meta.generatedAt (${generatedAtOk})`);
}

// --- замечания

if (!Array.isArray(notesFile.json?.notes)) fail('notes.json: нужен массив notes');
const notes = notesFile.json.notes;
checkDuplicates(notes, 'замечание', (n) => n.id);
const noteIds = new Set();
const usedActionIds = new Set();
const routineById = new Map((data.routines ?? []).map((r) => [r.id, r]));

for (const n of notes) {
  const w = `замечание «${n.id}»`;
  if (typeof n.id !== 'string' || !/^n-\d{3,}$/.test(n.id)) {
    fail(`${w}: id должен быть вида n-001`);
  }
  noteIds.add(n.id);
  checkIsoDate(n.date, `${w}: date`);
  if (n.date > updatedAt) fail(`${w}: date (${n.date}) позже meta.updatedAt (${updatedAt})`);
  if (!NOTE_TYPES.includes(n.type)) fail(`${w}: type «${n.type}» не из ${NOTE_TYPES.join('|')}`);
  if (!NOTE_SEVERITIES.includes(n.severity)) fail(`${w}: severity «${n.severity}» не из ${NOTE_SEVERITIES.join('|')}`);
  if (!NOTE_STATUSES.includes(n.status)) fail(`${w}: status «${n.status}» не из ${NOTE_STATUSES.join('|')}`);
  checkNonEmptyString(n.title, `${w}: title`, 140);
  checkNonEmptyString(n.text, `${w}: text`, 1500);
  if (n.botId !== null && n.botId !== undefined) {
    if (!nodeIds.has(n.botId)) fail(`${w}: botId «${n.botId}» не найден среди nodes`);
    if (data.nodes.find((x) => x.id === n.botId)?.type !== 'bot') {
      fail(`${w}: botId «${n.botId}» — это не бот (type не bot)`);
    }
  }
  if (n.routineId !== null && n.routineId !== undefined) {
    const r = routineById.get(n.routineId);
    if (!r) fail(`${w}: routineId «${n.routineId}» не найден среди routines`);
    if (n.botId !== r.botId) {
      fail(`${w}: у рутины «${n.routineId}» бот «${r.botId}», а в замечании botId «${n.botId}»`);
    }
  }
  // даты по статусам
  const confirmedAt = n.confirmedAt ?? null;
  if (n.status === 'new' || n.status === 'sent' || n.status === 'in_progress' || n.status === 'dismissed') {
    if (n.resolvedAt !== null && n.resolvedAt !== undefined) {
      fail(`${w}: у замечания в статусе «${n.status}» resolvedAt должен быть null`);
    }
    if (confirmedAt !== null) fail(`${w}: у замечания в статусе «${n.status}» confirmedAt должен быть null`);
  } else {
    // fixed, confirmed, rejected: дата исправления или отклонения обязательна
    if (n.resolvedAt === null || n.resolvedAt === undefined) {
      fail(`${w}: статус «${n.status}» требует resolvedAt (дата исправления или отклонения)`);
    }
    checkIsoDate(n.resolvedAt, `${w}: resolvedAt`);
    if (n.resolvedAt < n.date) fail(`${w}: resolvedAt раньше date`);
    if (n.resolvedAt > updatedAt) fail(`${w}: resolvedAt позже meta.updatedAt`);
    if (n.status === 'confirmed') {
      if (confirmedAt === null) fail(`${w}: статус «confirmed» требует confirmedAt (дата подтверждения)`);
      checkIsoDate(confirmedAt, `${w}: confirmedAt`);
      if (confirmedAt < n.resolvedAt) fail(`${w}: confirmedAt раньше resolvedAt`);
      // confirmedAt и даты возвратов ставит десктоп-приложение в любой день, поэтому они могут быть позже
      // meta.updatedAt (дата последнего еженедельного обновления). Это не ошибка.
    } else if (confirmedAt !== null) {
      fail(`${w}: confirmedAt допустим только у статуса «confirmed»`);
    }
  }
  if (n.fixNote !== undefined) checkNonEmptyString(n.fixNote, `${w}: fixNote`, 600);
  if (n.proposals !== undefined) {
    if (!Array.isArray(n.proposals) || n.proposals.length < 1 || n.proposals.length > 6) {
      fail(`${w}: proposals должен быть массивом из 1–6 вариантов (или поле нужно убрать)`);
    }
    const proposalTexts = new Set();
    let recommendedCount = 0;
    for (const [i, proposal] of n.proposals.entries()) {
      const pw = `${w}: proposals[${i}]`;
      if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) {
        fail(`${pw}: нужен объект варианта`);
      }
      const keys = Object.keys(proposal);
      if (keys.some((key) => key !== 'text' && key !== 'recommended')) {
        fail(`${pw}: допустимы только ключи text и recommended`);
      }
      checkNonEmptyString(proposal.text, `${pw}: text`, 400);
      if (proposal.recommended !== undefined && typeof proposal.recommended !== 'boolean') {
        fail(`${pw}: recommended должен быть boolean`);
      }
      if (proposal.recommended === true) recommendedCount += 1;
      const normalizedText = proposal.text.trim().toLocaleLowerCase('ru');
      if (proposalTexts.has(normalizedText)) fail(`${pw}: текст варианта повторяется`);
      proposalTexts.add(normalizedText);
    }
    if (recommendedCount > 1) fail(`${w}: recommended: true допустим только у одного варианта`);
  }
  if (n.chosenProposals !== undefined) {
    if (!Array.isArray(n.chosenProposals) || n.chosenProposals.length === 0) {
      fail(`${w}: chosenProposals должен быть непустым массивом`);
    }
    if (!Array.isArray(n.proposals)) {
      fail(`${w}: chosenProposals требует массив proposals`);
    }
    if (n.status === 'new') fail(`${w}: chosenProposals недопустим у замечания со статусом new`);
    let previousChoice = 0;
    for (const choice of n.chosenProposals) {
      if (!Number.isInteger(choice) || choice < 1 || choice > n.proposals.length) {
        fail(`${w}: chosenProposals содержит номер вне диапазона 1–${n.proposals.length}`);
      }
      if (choice <= previousChoice) {
        fail(`${w}: chosenProposals должен содержать уникальные номера по возрастанию`);
      }
      previousChoice = choice;
    }
  }
  // отправка на исправление (десктоп): sent / sentAt / dispatchedAt / fixRequest
  const sentAt = n.sentAt ?? null;
  const dispatchedAt = n.dispatchedAt ?? null;
  if (n.status === 'sent' && sentAt === null) {
    fail(`${w}: статус «sent» требует sentAt (время отправки на исправление)`);
  }
  if (sentAt !== null) checkIsoDateTime(sentAt, `${w}: sentAt`);
  if (dispatchedAt !== null) {
    checkIsoDateTime(dispatchedAt, `${w}: dispatchedAt`);
    if (sentAt === null) fail(`${w}: dispatchedAt без sentAt`);
    else if (Date.parse(dispatchedAt) < Date.parse(sentAt)) fail(`${w}: dispatchedAt раньше sentAt`);
    if (n.status === 'sent') {
      fail(`${w}: есть dispatchedAt, значит замечание уже передано боту — статус должен быть «in_progress», а не «sent»`);
    }
  }
  if (n.status === 'new' && sentAt !== null) {
    fail(`${w}: у замечания в статусе «new» не должно быть sentAt (после отмены отправки поле снимается)`);
  }
  if (n.fixRequest !== undefined) checkNonEmptyString(n.fixRequest, `${w}: fixRequest`, 600);
  const dismissedAt = n.dismissedAt ?? null;
  if (n.status === 'dismissed') {
    if (dismissedAt === null) fail(`${w}: статус «dismissed» требует dismissedAt (время нажатия «Не исправлять»)`);
    else checkIsoDateTime(dismissedAt, `${w}: dismissedAt`);
  } else if (dismissedAt !== null) {
    fail(`${w}: dismissedAt допустим только у статуса «dismissed»`);
  }
  if (n.dismissReason !== undefined) {
    checkNonEmptyString(n.dismissReason, `${w}: dismissReason`, 600);
    if (n.status !== 'dismissed') fail(`${w}: dismissReason допустим только у статуса «dismissed»`);
  }
  if (n.returns !== undefined) {
    if (!Array.isArray(n.returns)) fail(`${w}: returns должен быть массивом`);
    n.returns.forEach((rt, i) => {
      const rw = `${w}: returns[${i}]`;
      checkIsoDate(rt.date, `${rw}: date`);
      checkNonEmptyString(rt.comment, `${rw}: comment`, 600);
      if (rt.actionId !== undefined && !ACTION_ID_RE.test(rt.actionId)) fail(`${rw}: actionId вида a-xxxxxxxx`);
    });
  }
  if (n.appliedActions !== undefined) {
    if (!Array.isArray(n.appliedActions)) fail(`${w}: appliedActions должен быть массивом`);
    for (const id of n.appliedActions) {
      if (typeof id !== 'string' || !ACTION_ID_RE.test(id)) fail(`${w}: appliedActions содержит неверный id «${id}»`);
      if (usedActionIds.has(id)) fail(`${w}: действие «${id}» применено дважды (повтор в appliedActions)`);
      usedActionIds.add(id);
    }
  }
}

// --- отчёты
const REPORT_KINDS = ['initial', 'weekly'];
const CHANGE_TYPES = [
  'bot_added', 'bot_removed', 'bot_state', 'routine_added', 'routine_removed',
  'routine_paused', 'routine_resumed', 'schedule_changed', 'link_changed', 'other',
];
const REMOVED_TYPES = ['bot_removed', 'routine_removed'];
const TOTAL_KEYS = [
  'bots', 'botsActive', 'botsIdle', 'botsDormant',
  'routinesActive', 'routinesPaused', 'routinesUnknown', 'notesOpen',
];

if (!Array.isArray(reportsFile.json?.reports)) fail('reports.json: нужен массив reports');
const reports = reportsFile.json.reports;
checkDuplicates(reports, 'отчёт', (r) => r.id);

for (const r of reports) {
  const w = `отчёт «${r.id}»`;
  checkIsoDate(r.date, `${w}: date`);
  if (r.id !== r.date) fail(`${w}: id должен совпадать с date (${r.date})`);
  if (r.date > updatedAt) fail(`${w}: date позже meta.updatedAt (${updatedAt})`);
  if (!REPORT_KINDS.includes(r.kind)) fail(`${w}: kind «${r.kind}» не из ${REPORT_KINDS.join('|')}`);
  checkIsoDate(r.periodFrom, `${w}: periodFrom`);
  checkIsoDate(r.periodTo, `${w}: periodTo`);
  if (r.periodFrom > r.periodTo) fail(`${w}: periodFrom позже periodTo`);
  if (r.periodTo > r.date) fail(`${w}: periodTo позже date`);
  checkNonEmptyString(r.title, `${w}: title`, 140);
  checkNonEmptyString(r.summary, `${w}: summary`, 1500);

  if (!r.totals || typeof r.totals !== 'object') fail(`${w}: нужен объект totals`);
  for (const k of TOTAL_KEYS) {
    if (!Number.isInteger(r.totals[k]) || r.totals[k] < 0) {
      fail(`${w}: totals.${k} должно быть целым числом ≥ 0`);
    }
  }

  if (!Array.isArray(r.highlights) || r.highlights.length === 0) {
    fail(`${w}: highlights — непустой массив строк`);
  }
  r.highlights.forEach((h, i) => checkNonEmptyString(h, `${w}: highlights[${i}]`, 1200));

  if (!Array.isArray(r.changes)) fail(`${w}: changes должен быть массивом (может быть пустым)`);
  r.changes.forEach((c, i) => {
    const cw = `${w}: changes[${i}]`;
    if (!CHANGE_TYPES.includes(c.type)) fail(`${cw}: type «${c.type}» не из ${CHANGE_TYPES.join('|')}`);
    checkNonEmptyString(c.title, `${cw}: title`, 140);
    checkNonEmptyString(c.text, `${cw}: text`, 1000);
    const removed = REMOVED_TYPES.includes(c.type);
    if (c.botId !== null && c.botId !== undefined && !removed && !nodeIds.has(c.botId)) {
      fail(`${cw}: botId «${c.botId}» не найден среди nodes`);
    }
    if (c.routineId !== null && c.routineId !== undefined && !removed) {
      const rt = routineById.get(c.routineId);
      if (!rt) fail(`${cw}: routineId «${c.routineId}» не найден среди routines`);
      if (c.botId && c.botId !== rt.botId) {
        fail(`${cw}: у рутины «${c.routineId}» бот «${rt.botId}», а указан botId «${c.botId}»`);
      }
    }
    if (c.type.startsWith('routine_') && !removed && !c.routineId) {
      fail(`${cw}: для «${c.type}» нужен routineId`);
    }
    if (c.type.startsWith('bot_') && !removed && !c.botId) {
      fail(`${cw}: для «${c.type}» нужен botId`);
    }
  });

  if (r.spend !== null && r.spend !== undefined) {
    checkNonEmptyString(r.spend.periodLabel, `${w}: spend.periodLabel`, 140);
    if (!Array.isArray(r.spend.items) || r.spend.items.length === 0) {
      fail(`${w}: spend.items — непустой массив (или поставьте spend: null)`);
    }
    r.spend.items.forEach((it, i) => {
      const sw = `${w}: spend.items[${i}]`;
      checkNonEmptyString(it.label, `${sw}: label`, 140);
      if (typeof it.percent !== 'number' || it.percent < 0 || it.percent > 100) {
        fail(`${sw}: percent должен быть числом 0–100`);
      }
      if (it.botId !== null && it.botId !== undefined && !nodeIds.has(it.botId)) {
        fail(`${sw}: botId «${it.botId}» не найден среди nodes`);
      }
    });
    if (typeof r.spend.note !== 'string') fail(`${w}: spend.note должна быть строкой (можно пустой)`);
  }

  for (const key of ['notesOpened', 'notesResolved', 'notesConfirmed']) {
    if (key === 'notesConfirmed' && r[key] === undefined) continue;
    if (!Array.isArray(r[key])) fail(`${w}: ${key} должен быть массивом id замечаний`);
    for (const id of r[key]) {
      if (!noteIds.has(id)) fail(`${w}: ${key} ссылается на неизвестное замечание «${id}»`);
    }
  }
}

// --- расход лимита
if (!Array.isArray(usageFile.json?.weeks)) fail('usage.json: нужен массив weeks');
const usageWeeks = usageFile.json.weeks;
const usageWeekRe = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/;
let previousUsageWeekStart;
const usageWeekIds = new Set();

function checkUsagePct(value, what) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100) {
    return;
  }
  if (typeof value === 'string' && value.trim() && value.startsWith('<')) return;
  fail(`${what}: нужна доля 0–100 или непустая строка с начальным «<»`);
}

for (const [index, week] of usageWeeks.entries()) {
  const w = `usage.json: weeks[${index}]`;
  if (!week || typeof week !== 'object' || Array.isArray(week)) {
    fail(`${w}: нужен объект снимка`);
  }
  if (typeof week.week !== 'string' || !usageWeekRe.test(week.week)) {
    fail(`${w}: week должен быть вида YYYY-MM-DD..YYYY-MM-DD`);
  }
  const [, weekStart, weekEnd] = usageWeekRe.exec(week.week);
  checkIsoDate(weekStart, `${w}: начало week`);
  checkIsoDate(weekEnd, `${w}: конец week`);
  if (weekStart > weekEnd) fail(`${w}: начало week позже конца`);
  if (usageWeekIds.has(week.week)) fail(`${w}: повторяется week «${week.week}»`);
  usageWeekIds.add(week.week);
  if (previousUsageWeekStart !== undefined && weekStart > previousUsageWeekStart) {
    fail(`${w}: недели должны быть отсортированы от новых к старым`);
  }
  previousUsageWeekStart = weekStart;

  checkIsoDateTime(week.takenAt, `${w}: takenAt`);
  checkIsoDateTime(week.resetAt, `${w}: resetAt`);
  for (const key of ['limitUsedPct', 'grokBotUsedPct']) {
    // null — процент в снимке недоступен (например, снимок сделан уже после сброса лимита)
    if (week[key] === null) continue;
    if (
      typeof week[key] !== 'number' ||
      !Number.isFinite(week[key]) ||
      week[key] < 0 ||
      week[key] > 100
    ) {
      fail(`${w}: ${key} должен быть числом 0–100 или null`);
    }
  }
  if (typeof week.sharedWithCursor !== 'boolean') {
    fail(`${w}: sharedWithCursor должен быть boolean`);
  }
  if (
    typeof week.creditsLeftUsd !== 'number' ||
    !Number.isFinite(week.creditsLeftUsd) ||
    week.creditsLeftUsd < 0
  ) {
    fail(`${w}: creditsLeftUsd должен быть числом ≥ 0`);
  }

  if (!week.byDayUtc || typeof week.byDayUtc !== 'object' || Array.isArray(week.byDayUtc)) {
    fail(`${w}: byDayUtc должен быть объектом дат и долей`);
  }
  for (const [date, pct] of Object.entries(week.byDayUtc)) {
    checkIsoDate(date, `${w}: byDayUtc.${date}`);
    if (date < weekStart || date > weekEnd) {
      fail(`${w}: byDayUtc.${date} вне периода week`);
    }
    checkUsagePct(pct, `${w}: byDayUtc.${date}`);
  }

  if (!Array.isArray(week.byBot)) fail(`${w}: byBot должен быть массивом`);
  const usageBotNames = new Set();
  for (const [botIndex, bot] of week.byBot.entries()) {
    const bw = `${w}: byBot[${botIndex}]`;
    if (!bot || typeof bot !== 'object' || Array.isArray(bot)) {
      fail(`${bw}: нужен объект бота`);
    }
    checkNonEmptyString(bot.bot, `${bw}: bot`, 140);
    if (usageBotNames.has(bot.bot)) fail(`${bw}: повторяется бот «${bot.bot}»`);
    usageBotNames.add(bot.bot);
    checkUsagePct(bot.pct, `${bw}: pct`);
    for (const key of ['chats', 'bot2bot', 'routines']) {
      if (bot[key] !== undefined) checkUsagePct(bot[key], `${bw}: ${key}`);
    }
  }

  if (!Array.isArray(week.byRoutine)) fail(`${w}: byRoutine должен быть массивом`);
  for (const [routineIndex, routine] of week.byRoutine.entries()) {
    const rw = `${w}: byRoutine[${routineIndex}]`;
    if (!routine || typeof routine !== 'object' || Array.isArray(routine)) {
      fail(`${rw}: нужен объект рутины`);
    }
    checkNonEmptyString(routine.routine, `${rw}: routine`, 200);
    checkUsagePct(routine.pct, `${rw}: pct`);
  }
  checkUsagePct(week.notFromRoutinePct, `${w}: notFromRoutinePct`);
  if (typeof week.note !== 'string') fail(`${w}: note должен быть строкой`);
}

if (reports.length > 0) {
  const latest = [...reports].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (latest.date > updatedAt) fail(`последний отчёт (${latest.date}) новее meta.updatedAt (${updatedAt})`);
  if (latest.date === updatedAt) {
    // Последний отчёт за сегодняшнюю дату обновления обязан совпадать с данными карты
    const botNodes = data.nodes.filter((n) => n.type === 'bot');
    const expected = {
      bots: botNodes.length,
      botsActive: botNodes.filter((n) => n.state === 'active').length,
      botsIdle: botNodes.filter((n) => n.state === 'idle').length,
      botsDormant: botNodes.filter((n) => n.state === 'dormant').length,
      routinesActive: data.routines.filter((x) => x.status === 'active').length,
      routinesPaused: data.routines.filter((x) => x.status === 'paused').length,
      routinesUnknown: data.routines.filter((x) => x.status === 'unknown').length,
      notesOpen: notes.filter((n) => OPEN_STATUSES.includes(n.status)).length,
    };
    for (const k of TOTAL_KEYS) {
      if (latest.totals[k] !== expected[k]) {
        if (k === 'notesOpen') {
          // totals.notesOpen в отчёте — снимок на пятницу. После этого Di в десктопе подтверждает
          // исправления и нажимает «Не исправлять»: живой счётчик меняется, отчёт не переписываем.
          continue;
        }
        fail(
          `отчёт «${latest.id}»: totals.${k} = ${latest.totals[k]}, а по данным сейчас ${expected[k]}. Обновите отчёт или данные`,
        );
      }
    }
  }
}

// Файл подтверждений из приложения (inbox/confirmations.json): только предупреждение, сборку не блокирует
const inboxPath = join(root, 'inbox', 'confirmations.json');
if (existsSync(inboxPath)) {
  try {
    const parsed = parseConfirmations(JSON.parse(readFileSync(inboxPath, 'utf8')));
    if (parsed.errors.length) console.warn(`Предупреждение: inbox/confirmations.json: ${parsed.errors.join('; ')}`);
    const pending = parsed.actions.filter((a) => !usedActionIds.has(a.id));
    if (pending.length) console.log(`В inbox/confirmations.json ждут применения подтверждений: ${pending.length}.`);
  } catch (e) {
    console.warn(`Предупреждение: inbox/confirmations.json не читается: ${e.message}`);
  }
}

// --- резерв навыков, рутин и скриптов
const skills = skillsFile.json;
if (!skills || typeof skills !== 'object' || Array.isArray(skills)) {
  fail('skills.json: нужен объект');
}
if (typeof skills.meta?.generatedAt !== 'string' || !skills.meta.generatedAt.trim()) {
  fail('skills.json: meta.generatedAt должен быть непустым');
}
if (typeof skills.meta?.updatedAt !== 'string' || !skills.meta.updatedAt.trim()) {
  fail('skills.json: meta.updatedAt должен быть непустым');
}
if (!Array.isArray(skills.meta?.notes) || !skills.meta.notes.every((item) => typeof item === 'string')) {
  fail('skills.json: meta.notes должен быть массивом строк');
}
if (!Array.isArray(skills.bots)) fail('skills.json: нужен массив bots');
if (!Array.isArray(skills.skillsLibrary)) fail('skills.json: нужен массив skillsLibrary');

const routineStatuses = new Set(Object.keys(skills.labels?.routineStatus ?? {}));
const scriptStatuses = new Set(Object.keys(skills.labels?.scriptStatus ?? {}));
const scriptWhere = new Set(Object.keys(skills.labels?.where ?? {}));

checkDuplicates(skills.bots, 'бот навыков', (bot) => bot.id);
checkDuplicates(skills.skillsLibrary, 'скил в библиотеке', (skill) => skill.id);

const skillsBotIds = new Set();
const skillIds = new Set(skills.skillsLibrary.map((skill) => skill.id));
let realRoutines = 0;
let realScripts = 0;
let realUnverified = 0;

for (const bot of skills.bots) {
  if (typeof bot.id !== 'string' || !bot.id.trim()) fail('skills.json: id бота не должен быть пустым');
  skillsBotIds.add(bot.id);
  if (typeof bot.profile?.name !== 'string' || !bot.profile.name.trim()) {
    fail(`skills.json: у бота «${bot.id}» profile.name не должен быть пустым`);
  }
  const node = data.nodes.find((item) => item.id === bot.id);
  if (node && node.type !== 'bot') {
    fail(`skills.json: узел «${bot.id}» есть в bots.json, но не имеет тип bot`);
  }

  realRoutines += bot.routines?.length ?? 0;
  realScripts += bot.scripts?.length ?? 0;
  realUnverified += bot.unverified?.length ?? 0;

  for (const routine of bot.routines ?? []) {
    if (!routineStatuses.has(routine.status)) {
      fail(`skills.json: рутина «${routine.id}» бота «${bot.id}» имеет неизвестный status «${routine.status}»`);
    }
    if (typeof routine.verified !== 'boolean') {
      fail(`skills.json: рутина «${routine.id}» бота «${bot.id}»: verified должен быть boolean`);
    }
    if (routine.status === 'unknown' && routine.verified !== false) {
      fail(`skills.json: рутина «${routine.id}» со status unknown должна иметь verified false`);
    }
  }

  for (const script of bot.scripts ?? []) {
    if (!scriptWhere.has(script.where)) fail(`skills.json: скрипт «${script.path}» имеет неизвестное where «${script.where}»`);
    if (!scriptStatuses.has(script.status)) fail(`skills.json: скрипт «${script.path}» имеет неизвестный status «${script.status}»`);
    for (const [field, value] of [['path', script.path], ['purpose', script.purpose], ['launch', script.launch]]) {
      if (typeof value !== 'string' || !value.trim()) fail(`skills.json: скрипт бота «${bot.id}»: поле ${field} не должно быть пустым`);
    }
    if (typeof script.verified !== 'boolean') fail(`skills.json: скрипт «${script.path}»: verified должен быть boolean`);
    if (script.purpose?.includes('\n') || script.launch?.includes('\n') || script.purpose?.length > 600 || script.launch?.length > 600) {
      fail(`skills.json: скрипт «${script.path}»: в purpose/launch не должно быть текста кода или длинной строки`);
    }
  }

  for (const item of bot.skills ?? []) {
    if (item.library !== false && !skillIds.has(item.skillId)) {
      fail(`skills.json: у бота «${bot.id}» skillId «${item.skillId}» отсутствует в skillsLibrary`);
    }
  }
}

for (const skill of skills.skillsLibrary) {
  if (typeof skill.id !== 'string' || !skill.id.trim()) fail('skills.json: id скила не должен быть пустым');
  if (typeof skill.fullText !== 'string' || !skill.fullText.trim()) {
    fail(`skills.json: у скила «${skill.id}» fullText не должен быть пустым`);
  }
  if (skill.chars !== skill.fullText.length) {
    fail(`skills.json: у скила «${skill.id}» chars (${skill.chars}) не совпадает с длиной fullText (${skill.fullText.length})`);
  }
  for (const botId of skill.usedBy ?? []) {
    if (!skillsBotIds.has(botId)) fail(`skills.json: у скила «${skill.id}» usedBy содержит неизвестный bot id «${botId}»`);
  }
}

const counts = skills.meta?.counts;
const expectedCounts = {
  bots: skills.bots.length,
  routines: realRoutines,
  skills: skills.skillsLibrary.length,
  scripts: realScripts,
  unverified: realUnverified,
};
for (const [key, expected] of Object.entries(expectedCounts)) {
  if (counts?.[key] !== expected) {
    fail(`skills.json: meta.counts.${key} (${counts?.[key]}) не совпадает с реальным числом (${expected})`);
  }
}

// --- настройки резервирования и сохранённые копии
const backupConfig = backupConfigFile.json;
const backupDays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
if (!backupConfig || typeof backupConfig !== 'object' || Array.isArray(backupConfig)) {
  fail('backup-config.json: нужен объект');
}
if (typeof backupConfig.enabled !== 'boolean') fail('backup-config.json: enabled должен быть boolean');
if (!Array.isArray(backupConfig.days) || backupConfig.days.some((day) => !backupDays.includes(day))) {
  fail('backup-config.json: days должен содержать дни недели mon..sun');
}
if (new Set(backupConfig.days).size !== backupConfig.days.length) fail('backup-config.json: дни не должны повторяться');
if (typeof backupConfig.time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(backupConfig.time)) {
  fail('backup-config.json: time должен быть в формате ЧЧ:ММ');
}
if (!Number.isInteger(backupConfig.keep) || backupConfig.keep < 1 || backupConfig.keep > 100) {
  fail('backup-config.json: keep должен быть целым числом от 1 до 100');
}
const hasLegacyBackupRunAt = Object.prototype.hasOwnProperty.call(backupConfig, 'lastRunAt');
const hasScheduledBackupRunAt = Object.prototype.hasOwnProperty.call(backupConfig, 'lastScheduledRunAt');
const hasManualBackupRunAt = Object.prototype.hasOwnProperty.call(backupConfig, 'lastManualRunAt');
if (hasLegacyBackupRunAt && hasScheduledBackupRunAt) {
  fail('backup-config.json: нельзя одновременно задавать lastRunAt и lastScheduledRunAt');
}
if (!hasLegacyBackupRunAt && (!hasScheduledBackupRunAt || !hasManualBackupRunAt)) {
  fail('backup-config.json: нужны lastScheduledRunAt и lastManualRunAt');
}
const scheduledRunAt = backupConfig.lastScheduledRunAt ?? backupConfig.lastRunAt ?? null;
for (const [field, value] of [
  ['lastScheduledRunAt', scheduledRunAt],
  ['lastManualRunAt', backupConfig.lastManualRunAt ?? null],
]) {
  if (value !== null
    && (typeof value !== 'string' || !isoDateTimeRe.test(value) || Number.isNaN(Date.parse(value)))) {
    fail(`backup-config.json: ${field} должен быть null или датой и временем ISO 8601 с часовым поясом`);
  }
}
if (backupConfig.bots !== 'all') {
  if (!Array.isArray(backupConfig.bots)) fail('backup-config.json: bots должен быть all или массивом id');
  if (backupConfig.bots.length === 0) fail('backup-config.json: выбери хотя бы одного бота');
  checkDuplicates(backupConfig.bots, 'id бота в backup-config.json', (id) => id);
  for (const id of backupConfig.bots) {
    if (typeof id !== 'string' || !skillsBotIds.has(id)) {
      fail(`backup-config.json: неизвестный id бота «${id}»`);
    }
  }
}

const backupRoot = join(root, 'backups');
const backupIndexPath = join(backupRoot, 'index.json');
let backupIndex;
if (existsSync(backupIndexPath)) {
  try {
    backupIndex = JSON.parse(readFileSync(backupIndexPath, 'utf8'));
  } catch (e) {
    fail(`не удалось прочитать backups/index.json: ${e.message}`);
  }
  if (!Array.isArray(backupIndex?.backups)) fail('backups/index.json: нужен массив backups');
  checkDuplicates(backupIndex.backups, 'папка резервной копии', (entry) => entry.folder);
  for (const [index, entry] of backupIndex.backups.entries()) {
    const prefix = `backups/index.json: backups[${index}]`;
    if (typeof entry.folder !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])_(?:[01]\d|2[0-3])-[0-5]\d$/.test(entry.folder)) {
      fail(`${prefix}: неверное имя папки`);
    }
    if (!isoDateTimeRe.test(entry.createdAt ?? '') || Number.isNaN(Date.parse(entry.createdAt))) {
      fail(`${prefix}: createdAt должен быть ISO датой/временем с часовым поясом`);
    }
    if (!['manual', 'schedule'].includes(entry.trigger)) fail(`${prefix}: trigger должен быть manual или schedule`);
    if (!Number.isInteger(entry.botCount) || entry.botCount < 1) fail(`${prefix}: botCount должен быть положительным целым`);
    const folder = join(backupRoot, entry.folder);
    const manifestPath = join(folder, 'manifest.json');
    let manifest;
    try {
      manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    } catch (e) {
      fail(`${prefix}: не удалось прочитать manifest.json: ${e.message}`);
    }
    if (manifest.createdAt !== entry.createdAt || manifest.trigger !== entry.trigger) {
      fail(`${prefix}: поля manifest.json не совпадают с индексом`);
    }
    if (typeof manifest.dataUpdatedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(manifest.dataUpdatedAt)) {
      fail(`${prefix}: manifest.dataUpdatedAt должен быть датой YYYY-MM-DD`);
    }
    if (!Array.isArray(manifest.bots) || manifest.bots.length !== entry.botCount) {
      fail(`${prefix}: число ботов в manifest.json не совпадает с индексом`);
    }
    if (!existsSync(join(folder, 'all-bots.md'))) fail(`${prefix}: нет all-bots.md`);
    const manifestBotIds = new Set();
    for (const bot of manifest.bots) {
      if (typeof bot.id !== 'string' || !/^[a-z0-9_-]+$/.test(bot.id) || manifestBotIds.has(bot.id)) {
        fail(`${prefix}: неверный или повторный id бота «${bot.id}»`);
      }
      manifestBotIds.add(bot.id);
      if (typeof bot.name !== 'string' || !bot.name.trim()) fail(`${prefix}: у бота «${bot.id}» пустое имя`);
      if (bot.file !== `bot-${bot.id}.md` || !existsSync(join(folder, bot.file))) {
        fail(`${prefix}: отсутствует или неверно назван пакет бота «${bot.id}»`);
      }
    }
  }
}

function scanBackupMarkdown(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) scanBackupMarkdown(fullPath);
    else if (entry.isFile() && entry.name.endsWith('.md')) {
      try {
        scanSecrets(readFileSync(fullPath, 'utf8'), `backups/${fullPath.slice(backupRoot.length + 1)}`);
      } catch (error) {
        fail(error.message);
      }
    }
  }
}
scanBackupMarkdown(backupRoot);

console.log(
  `Навыки: ботов ${expectedCounts.bots}, рутин ${expectedCounts.routines}, скилов ${expectedCounts.skills}, скриптов ${expectedCounts.scripts}.`,
);

console.log(
  `Журнал обновлений в порядке: отчётов ${reports.length}, замечаний ${notes.length} (открытых ${
    notes.filter((n) => OPEN_STATUSES.includes(n.status)).length
  }), обновлено ${updatedAt}.`,
);

console.log('Данные bots.json прошли валидацию.');