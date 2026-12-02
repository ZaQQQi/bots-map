import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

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

console.log('Данные bots.json прошли валидацию.');