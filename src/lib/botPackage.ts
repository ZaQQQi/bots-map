import type { SkillLib, SkillsBot, SkillsLabels } from '../types';

const INSTRUCTIONS =
  'Это пакет переноса бота из Карты ботов. Восстанови бота по этим данным: создай бота с этим именем, титулом и описанием; сохрани скилы из раздела «Скилы» (полный текст как есть), если такого скила ещё нет; заново создай рутины по их расписанию и описанию; подключения к сервисам и секреты попроси у владельца — в пакете их нет; скрипты не создавай сам, а запиши, где они лежат и для чего, и спроси владельца, куда их перенести.';

function fenceFor(text: string): string {
  const runs = text.match(/`{3,}/g) ?? [];
  const longest = runs.reduce((max, run) => Math.max(max, run.length), 2);
  return '`'.repeat(longest + 1);
}

function verifiedLabel(verified: boolean | undefined): string {
  return verified === false ? ' — НЕ ПРОВЕРЕНО' : '';
}

function scriptStatus(status: string, labels?: SkillsLabels): string {
  const fallback: Record<string, string> = {
    running: 'запущен',
    stopped: 'остановлен',
    manual: 'вручную',
    scheduled: 'по расписанию',
    oneoff: 'разовый',
    tool: 'библиотека/помощник',
    unknown: 'не проверено',
  };
  return labels?.scriptStatus?.[status as keyof SkillsLabels['scriptStatus']] ?? fallback[status] ?? status;
}

function renderSkill(skill: SkillLib): string {
  const fence = fenceFor(skill.fullText ?? '');
  const helpers = (skill.helperFiles ?? []).map((file) =>
    `- ${file.path} — ${file.exists ? 'есть' : 'не найден на боксе'}${file.note ? `: ${file.note}` : ''}`,
  );
  return [
    `### ${skill.name} (\`${skill.id}\`)`,
    skill.description ?? '',
    skill.versionNote ? `Версия: ${skill.versionNote}` : '',
    'Вспомогательные файлы:',
    helpers.length ? helpers.join('\n') : '- Нет',
    'Полный текст:',
    fence,
    skill.fullText ?? '',
    fence,
  ].filter(Boolean).join('\n\n');
}

export function createBotPackage(
  bot: SkillsBot,
  library: SkillLib[],
  packageDate: string,
  dataUpdatedAt: string,
  labels?: SkillsLabels,
): string {
  const bySkillId = new Map(library.map((skill) => [skill.id, skill]));
  const routines = (bot.routines ?? []).map((routine) => [
    `### ${routine.title}`,
    `- Расписание: ${routine.schedule || 'не указано'}`,
    `- Триггер: ${(labels?.trigger?.[routine.trigger] ?? routine.trigger) || 'не указан'}${routine.cron ? ` (${routine.cron})` : ''}`,
    `- Что делает: ${routine.does || 'не указано'}`,
    `- Статус: ${routine.status === 'active' ? 'включена' : routine.status === 'paused' ? 'на паузе' : 'неизвестен'}${verifiedLabel(routine.verified)}`,
  ].join('\n')).join('\n\n');

  const skills = (bot.skills ?? []).map((item) => {
    const lib = item.library === false ? undefined : bySkillId.get(item.skillId);
    if (!lib) {
      return `### ${item.skillId}\nТекст скила в резерве отсутствует.${item.note ? `\nПримечание: ${item.note}` : ''}`;
    }
    return `${renderSkill(lib)}${item.note ? `\n\nПримечание бота: ${item.note}` : ''}`;
  }).join('\n\n');

  const scripts = (bot.scripts ?? []).map((script) => [
    `### ${script.path}`,
    `- Язык: ${script.language}`,
    `- Для чего: ${script.purpose}`,
    `- Запуск: ${script.launch}`,
    `- Статус: ${scriptStatus(script.status, labels)}${verifiedLabel(script.verified)}`,
  ].join('\n')).join('\n\n');

  return [
    `# Перенос бота: ${bot.profile?.name ?? bot.id}`,
    `> ${INSTRUCTIONS}`,
    '## Профиль',
    `- Имя: ${bot.profile?.name ?? bot.id}`,
    `- Титул: ${bot.profile?.title ?? ''}`,
    `- Описание: ${bot.profile?.description ?? ''}`,
    '## Чем занимается',
    bot.summary ?? '',
    ...((bot.duties ?? []).length ? [`### Обязанности\n${bot.duties.map((duty) => `- ${duty}`).join('\n')}`] : []),
    '## Рутины',
    routines || 'Нет данных.',
    '## Сервисы',
    (bot.services ?? []).map((service) => `- ${service.name} — ${service.kind}`).join('\n') || 'Нет данных.',
    '## Скилы',
    skills || 'Нет данных.',
    '## Скрипты',
    scripts || 'Нет данных.',
    '## Непроверенные сведения',
    (bot.unverified ?? []).map((item) => `- ${item}`).join('\n') || 'Нет.',
    '---',
    `Дата пакета: ${packageDate}`,
    `Дата данных skills.json: ${dataUpdatedAt || 'не указана'}`,
  ].join('\n\n').trim() + '\n';
}

export function createAllBotsPackage(
  bots: SkillsBot[],
  library: SkillLib[],
  packageDate: string,
  dataUpdatedAt: string,
  labels?: SkillsLabels,
): string {
  return bots.map((bot) => createBotPackage(bot, library, packageDate, dataUpdatedAt, labels)).join('\n---\n\n');
}
