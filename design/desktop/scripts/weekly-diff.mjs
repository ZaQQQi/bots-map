// Помощник еженедельного обновления: сравнивает bots.json в рабочей папке с версией из git
// и печатает JSON: totals для отчёта и черновик changes[].
// Запуск: npm run weekly:diff                    (сравнение с HEAD в git)
//         npm run weekly:diff -- <ref>           (сравнение с любым коммитом, например HEAD~1)
//         npm run weekly:diff -- <путь/к/файлу>  (сравнение с сохранённой прежней копией bots.json, без git)
// Ничего не меняет в файлах. Текст в title/text — заготовка, при необходимости уточните руками.
import { execFileSync } from 'child_process';
import { existsSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { OPEN_STATUSES } from '../src/lib/noteRules.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const ref = process.argv[2] ?? 'HEAD';

function fail(msg) {
  console.error(`weekly-diff: ${msg}`);
  process.exit(1);
}

const now = JSON.parse(readFileSync(join(root, 'src', 'data', 'bots.json'), 'utf8'));
let prev;
try {
  if (existsSync(ref)) {
    prev = JSON.parse(readFileSync(ref, 'utf8'));
  } else {
    const text = execFileSync('git', ['show', `${ref}:src/data/bots.json`], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    prev = JSON.parse(text);
  }
} catch (e) {
  fail(`не удалось прочитать прежние данные «${ref}» (${String(e.message).split('\n')[0]})`);
}

let notes = { notes: [] };
try {
  notes = JSON.parse(readFileSync(join(root, 'src', 'data', 'notes.json'), 'utf8'));
} catch {
  /* нет файла замечаний — notesOpen будет 0 */
}

const map = (arr) => new Map((arr ?? []).map((x) => [x.id, x]));
const bots = (d) => d.nodes.filter((n) => n.type === 'bot');
const STATE = { active: 'работает', idle: 'эпизодически', dormant: 'простаивает' };
const STATUS = { active: 'работает', paused: 'на паузе', unknown: 'не проверено' };

const totals = {
  bots: bots(now).length,
  botsActive: bots(now).filter((n) => n.state === 'active').length,
  botsIdle: bots(now).filter((n) => n.state === 'idle').length,
  botsDormant: bots(now).filter((n) => n.state === 'dormant').length,
  routinesActive: now.routines.filter((r) => r.status === 'active').length,
  routinesPaused: now.routines.filter((r) => r.status === 'paused').length,
  routinesUnknown: now.routines.filter((r) => r.status === 'unknown').length,
  notesOpen: notes.notes.filter((n) => OPEN_STATUSES.includes(n.status)).length,
};

const changes = [];
const pn = map(prev.nodes);
const nn = map(now.nodes);
for (const n of bots(now)) {
  const o = pn.get(n.id);
  if (!o || o.type !== 'bot') {
    changes.push({ type: 'bot_added', botId: n.id, title: `Новый бот: ${n.title}`, text: n.subtitle || n.role });
  } else if (o.state !== n.state) {
    changes.push({
      type: 'bot_state',
      botId: n.id,
      title: `${n.title}: ${STATE[o.state]} → ${STATE[n.state]}`,
      text: n.lastActivityNote || 'Состояние бота изменилось.',
    });
  }
}
for (const o of bots(prev)) {
  if (!nn.has(o.id)) {
    changes.push({ type: 'bot_removed', botId: o.id, title: `Бот убран: ${o.title}`, text: 'Больше нет на карте.' });
  }
}

const pr = map(prev.routines);
const nr = map(now.routines);
const botTitle = (id) => nn.get(id)?.title ?? pn.get(id)?.title ?? id;
for (const r of now.routines) {
  const o = pr.get(r.id);
  if (!o) {
    changes.push({
      type: 'routine_added', botId: r.botId, routineId: r.id,
      title: `Новая рутина: ${r.title}`, text: `${botTitle(r.botId)}. ${r.schedule}`,
    });
    continue;
  }
  if (o.status !== r.status) {
    const type = r.status === 'paused' ? 'routine_paused' : o.status === 'paused' && r.status === 'active' ? 'routine_resumed' : 'other';
    changes.push({
      type, botId: r.botId, routineId: r.id,
      title: `${r.title}: ${STATUS[o.status]} → ${STATUS[r.status]}`,
      text: r.note || botTitle(r.botId),
    });
  }
  if (o.schedule !== r.schedule || o.cron !== r.cron || JSON.stringify(o.times) !== JSON.stringify(r.times)) {
    changes.push({
      type: 'schedule_changed', botId: r.botId, routineId: r.id,
      title: `Расписание изменено: ${r.title}`, text: `Было: ${o.schedule}. Стало: ${r.schedule}`,
    });
  }
}
for (const o of prev.routines) {
  if (!nr.has(o.id)) {
    changes.push({
      type: 'routine_removed', botId: o.botId, routineId: o.id,
      title: `Рутина удалена: ${o.title}`, text: `${botTitle(o.botId)}. Раньше: ${o.schedule}`,
    });
  }
}

const pe = map(prev.edges);
const ne = map(now.edges);
const addedEdges = [...ne.values()].filter((e) => !pe.has(e.id));
const removedEdges = [...pe.values()].filter((e) => !ne.has(e.id));
if (addedEdges.length || removedEdges.length) {
  changes.push({
    type: 'link_changed',
    title: `Связи: +${addedEdges.length}, −${removedEdges.length}`,
    text: [
      addedEdges.length ? `Добавлены: ${addedEdges.map((e) => e.label).join('; ')}.` : '',
      removedEdges.length ? `Убраны: ${removedEdges.map((e) => e.label).join('; ')}.` : '',
    ].filter(Boolean).join(' '),
  });
}

console.log(
  JSON.stringify(
    { comparedWith: ref, previousUpdatedAt: prev.meta?.updatedAt ?? null, totals, changes },
    null,
    2,
  ),
);
