#!/usr/bin/env node
// Добавляет поле avatar в src/data/bots.json по карте avatars-map.json.
// Идемпотентно, другие поля и форматирование файла не переписывает целиком.
import { readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const map = JSON.parse(readFileSync(join(here, 'avatars-map.json'), 'utf8'));
const file = join(process.cwd(), 'src/data/bots.json');
let raw = readFileSync(file, 'utf8');

function objectBounds(raw, id) {
  const re = new RegExp('"id"\\s*:\\s*"' + id + '"');
  const m = re.exec(raw);
  if (!m) return null;
  const brace = raw.lastIndexOf('{', m.index);
  let depth = 0;
  for (let i = brace; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return { start: brace, end: i };
    }
  }
  return null;
}

let added = 0;
let skipped = 0;
for (const [id, fileName] of Object.entries(map)) {
  const b = objectBounds(raw, id);
  if (!b) {
    console.error('узел «' + id + '» не найден в bots.json');
    process.exit(1);
  }
  const obj = raw.slice(b.start, b.end + 1);
  if (/"avatar"\s*:/.test(obj)) {
    skipped++;
    continue;
  }
  const icon = obj.match(/"icon"\s*:\s*"[^"]+"\s*,?/);
  if (!icon) {
    console.error('у узла «' + id + '» нет поля icon, некуда вставить avatar');
    process.exit(1);
  }
  const pretty = obj.includes('\n');
  const endsWithComma = /,\s*$/.test(icon[0]);
  let insert;
  if (pretty) {
    insert = endsWithComma
      ? icon[0] + '\n      "avatar": "' + fileName + '",'
      : icon[0] + ',\n      "avatar": "' + fileName + '"';
  } else {
    insert = endsWithComma
      ? icon[0] + '"avatar":"' + fileName + '",'
      : icon[0] + ',"avatar":"' + fileName + '"';
  }
  const newObj = obj.replace(icon[0], insert);
  raw = raw.slice(0, b.start) + newObj + raw.slice(b.end + 1);
  added++;
}

JSON.parse(raw);
writeFileSync(file, raw);
console.log('Добавлено полей avatar: ' + added + '. Уже были: ' + skipped + '.');
