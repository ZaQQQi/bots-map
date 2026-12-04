import { data } from './data';
import type { BotNodeData, Routine } from '../types';

export type SearchResultKind = 'bot' | 'service' | 'routine';

export interface SearchResult {
  kind: SearchResultKind;
  id: string;
  title: string;
  subtitle: string;
  sectionHint?: string;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .trim();
}

function matches(haystack: string, needle: string): boolean {
  return normalize(haystack).includes(normalize(needle));
}

function collectSearchable(
  fields: { label: string; value: string; sensitive: boolean }[],
  showSensitive: boolean,
): string[] {
  const parts: string[] = [];
  for (const f of fields) {
    if (f.sensitive && !showSensitive) continue;
    parts.push(f.label, f.value);
  }
  return parts;
}

export function searchAll(
  query: string,
  showSensitive: boolean,
): SearchResult[] {
  if (!query.trim()) return [];
  const results: SearchResult[] = [];

  for (const n of data.nodes) {
    const chunks = [
      n.title,
      n.subtitle,
      n.role,
      ...(n.does ?? []),
      ...collectSearchable(n.fields, showSensitive),
    ];
    if (chunks.some((c) => matches(c, query))) {
      results.push({
        kind: n.type === 'bot' ? 'bot' : 'service',
        id: n.id,
        title: n.title,
        subtitle: n.subtitle,
      });
    }
  }

  for (const r of data.routines) {
    const bot = data.nodes.find((n) => n.id === r.botId);
    const chunks = [
      r.title,
      r.schedule,
      r.note,
      bot?.title ?? '',
      ...collectSearchable(r.fields, showSensitive),
    ];
    if (chunks.some((c) => matches(c, query))) {
      results.push({
        kind: 'routine',
        id: r.id,
        title: r.title,
        subtitle: bot?.title ?? r.botId,
      });
    }
  }

  return results;
}

export function groupResults(results: SearchResult[]): {
  label: string;
  items: SearchResult[];
}[] {
  const groups: { label: string; kind: SearchResultKind }[] = [
    { label: 'Боты', kind: 'bot' },
    { label: 'Сервисы', kind: 'service' },
    { label: 'Рутины', kind: 'routine' },
  ];
  return groups
    .map((g) => ({
      label: g.label,
      items: results.filter((r) => r.kind === g.kind),
    }))
    .filter((g) => g.items.length > 0);
}

export function nodeById(id: string): BotNodeData | undefined {
  return data.nodes.find((n) => n.id === id);
}

export function routineById(id: string): Routine | undefined {
  return data.routines.find((r) => r.id === id);
}