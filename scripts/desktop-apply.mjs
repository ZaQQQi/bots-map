// Десктоп-приложение «Карта ботов»: применить нажатия «Подтверждаю» / «Не исправлено, вернуть»
// к src/data/notes.json. Вызывается только из Rust-кода приложения (без shell), действия передаются
// через stdin в виде JSON { "version": 1, "actions": [...] }.
//
//   node scripts/desktop-apply.mjs           — показать, что применится (ничего не меняет)
//   node scripts/desktop-apply.mjs --write   — применить и записать notes.json
//
// Формат файла сохраняется: отступ 2, окончания строк как в исходном файле (CRLF или LF), UTF-8 без BOM.
// Вывод — JSON: applied, skipped, errors, written.
import { readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { applyActions, parseConfirmations } from '../src/lib/noteRules.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const notesPath = join(root, 'src', 'data', 'notes.json');
const write = process.argv.includes('--write');

function out(obj, code = 0) {
  process.stdout.write(JSON.stringify(obj, null, 2) + '\n');
  process.exit(code);
}

let input = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) input += chunk;

let actions = [];
const errors = [];
try {
  const parsed = parseConfirmations(JSON.parse(input.replace(/^\uFEFF/, '') || '{}'));
  actions = parsed.actions;
  errors.push(...parsed.errors);
} catch (e) {
  out({ applied: [], skipped: [], errors: [`действия не читаются: ${e.message}`], written: false }, 1);
}

let raw;
try {
  raw = readFileSync(notesPath, 'utf8');
} catch (e) {
  out({ applied: [], skipped: [], errors: [`не удалось прочитать notes.json: ${e.message}`], written: false }, 1);
}
const bom = raw.charCodeAt(0) === 0xfeff;
const crlf = raw.includes('\r\n');
const notesFile = JSON.parse(raw.replace(/^\uFEFF/, ''));

const res = applyActions(notesFile.notes, actions);
let written = false;
if (write && res.applied.length > 0 && errors.length === 0) {
  notesFile.notes = res.notes;
  let text = JSON.stringify(notesFile, null, 2) + '\n';
  if (crlf) text = text.replace(/\r?\n/g, '\r\n');
  writeFileSync(notesPath, (bom ? '\uFEFF' : '') + text, 'utf8');
  written = true;
}

const brief = (a) => ({ id: a.id, noteId: a.noteId, action: a.action, date: a.date, comment: a.comment ?? undefined });
out({
  applied: res.applied.map((x) => brief(x.action)),
  skipped: res.skipped.map((x) => ({ ...brief(x.action), reason: x.reason })),
  errors,
  written,
});
