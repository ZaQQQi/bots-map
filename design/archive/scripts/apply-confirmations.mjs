// Применение подтверждений Di (кнопки «Подтверждаю» / «Не исправлено, вернуть» в приложении)
// к src/data/notes.json. Запускается на ПК из корня проекта.
//
//   node scripts/apply-confirmations.mjs            — показать, что будет применено (ничего не меняет)
//   node scripts/apply-confirmations.mjs --write    — применить и записать notes.json
//   node scripts/apply-confirmations.mjs --prune    — убрать из файлов подтверждений применённые и неприменимые действия,
//                                                     оставить только новые (запускать после успешного push);
//                                                     пустые файлы из «Загрузки» удаляются
//   --in <файл>   добавить входной файл (можно несколько раз); по умолчанию:
//                 inbox/confirmations.json и ~/Downloads/bots-map-confirmations*.json
//
// Вывод — JSON: applied, skipped, errors, inputs. Код выхода 0, если файл можно разобрать;
// 1 — если не прочитались данные или входной файл повреждён.
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { appliedIds, applyActions, mergeActions, parseConfirmations } from '../src/lib/noteRules.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const notesPath = join(root, 'src', 'data', 'notes.json');
const args = process.argv.slice(2);
const write = args.includes('--write');
const prune = args.includes('--prune');
const extra = [];
for (let i = 0; i < args.length; i++) if (args[i] === '--in' && args[i + 1]) extra.push(resolve(args[++i]));

function fail(msg) {
  console.error(`apply-confirmations: ${msg}`);
  process.exit(1);
}

function defaultInputs() {
  const list = [join(root, 'inbox', 'confirmations.json')];
  const dl = join(homedir(), 'Downloads');
  if (existsSync(dl)) {
    for (const f of readdirSync(dl)) {
      if (/^bots-map-confirmations.*\.json$/i.test(f)) list.push(join(dl, f));
    }
  }
  return list;
}

const inputs = [...new Set(extra.length ? extra : defaultInputs())].filter((p) => existsSync(p));
const readErrors = [];
const fileActions = [];
for (const p of inputs) {
  try {
    const parsed = parseConfirmations(JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, '')));
    for (const e of parsed.errors) readErrors.push(`${p}: ${e}`);
    fileActions.push({ path: p, actions: parsed.actions });
  } catch (e) {
    readErrors.push(`${p}: не читается (${e.message})`);
  }
}

let notesFile;
try {
  notesFile = JSON.parse(readFileSync(notesPath, 'utf8'));
} catch (e) {
  fail(`не удалось прочитать ${notesPath}: ${e.message}`);
}

if (prune) {
  const done = appliedIds(notesFile.notes);
  const result = [];
  for (const f of fileActions) {
    // оставляем только то, что ещё можно применить: применённое и неприменимое (нет такого замечания,
    // не тот статус) убираем, иначе оно будет возвращаться каждую неделю
    const stillApplicable = new Set(applyActions(notesFile.notes, f.actions).applied.map((x) => x.action.id));
    const keep = f.actions.filter((a) => !done.has(a.id) && stillApplicable.has(a.id));
    const dropped = f.actions.filter((a) => !keep.includes(a)).length;
    const isDownload = !f.path.startsWith(join(root, 'inbox'));
    if (keep.length === 0 && isDownload) {
      unlinkSync(f.path);
      result.push({ file: f.path, removed: true, left: 0, dropped });
    } else {
      writeFileSync(f.path, JSON.stringify({ version: 1, actions: keep }, null, 2) + '\n', 'utf8');
      result.push({ file: f.path, removed: false, left: keep.length, dropped });
    }
  }
  console.log(JSON.stringify({ mode: 'prune', files: result, errors: readErrors }, null, 2));
  process.exit(0);
}

const all = mergeActions(...fileActions.map((f) => f.actions));
const res = applyActions(notesFile.notes, all);
if (write && res.applied.length) {
  notesFile.notes = res.notes;
  writeFileSync(notesPath, JSON.stringify(notesFile, null, 2) + '\n', 'utf8');
}

// Валидатор требует, чтобы даты в данных не были позже meta.updatedAt
let updatedAt = null;
try {
  updatedAt = JSON.parse(readFileSync(join(root, 'src', 'data', 'bots.json'), 'utf8')).meta?.updatedAt ?? null;
} catch {
  /* bots.json не прочитался: подсказку пропускаем */
}
const latestDate = res.applied.reduce((m, x) => (x.action.date > m ? x.action.date : m), '');
const hint =
  latestDate && updatedAt && latestDate > updatedAt
    ? `meta.updatedAt (${updatedAt}) раньше даты применённого действия (${latestDate}): поставьте meta.updatedAt не раньше ${latestDate}, иначе validate не пройдёт`
    : null;

const brief = (a) => ({ id: a.id, noteId: a.noteId, action: a.action, date: a.date, comment: a.comment ?? undefined });
console.log(
  JSON.stringify(
    {
      mode: write ? 'write' : 'dry-run',
      inputs,
      found: all.length,
      applied: res.applied.map((x) => brief(x.action)),
      skipped: res.skipped.map((x) => ({ ...brief(x.action), reason: x.reason })),
      errors: readErrors,
      written: write && res.applied.length > 0,
      hint,
    },
    null,
    2,
  ),
);
process.exit(readErrors.some((e) => e.includes('не читается')) ? 1 : 0);
