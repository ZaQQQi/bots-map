import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { getNode } from '../lib/data';
import { getSkillLib, skillsData } from '../lib/skills';
import { useSession } from '../lib/desktopSession';
import type { SkillLib, SkillsBot, SkillsBotSkill, SkillsScript } from '../types';
import { JournalHeader } from './JournalHeader';
import { NodeAvatar } from './NodeAvatar';
import { AllBotsPackageButton, BackupManager, BotPackageActions } from './BackupManager';

type TabId = 'description' | 'routines' | 'services' | 'skills' | 'scripts';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // file:// and some Tauri webviews reject Clipboard API
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

function CopyButton({ text, label = 'Копировать' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'error'>('idle');
  return (
    <button
      type="button"
      className={`skills-copy${state === 'ok' ? ' is-ok' : ''}`}
      onClick={async () => {
        const ok = await copyText(text);
        setState(ok ? 'ok' : 'error');
        window.setTimeout(() => setState('idle'), 2000);
      }}
    >
      {state === 'ok' ? <Check size={14} /> : <Copy size={14} />}
      {state === 'ok' ? 'Скопировано' : state === 'error' ? 'Не удалось скопировать' : label}
    </button>
  );
}

function markText(text: string, query: string): ReactNode {
  if (!query.trim()) return text;
  const haystack = text.toLocaleLowerCase();
  const needle = query.trim().toLocaleLowerCase();
  const parts: ReactNode[] = [];
  let start = 0;
  let index = haystack.indexOf(needle, start);
  while (index >= 0) {
    if (index > start) parts.push(text.slice(start, index));
    parts.push(<mark key={`${index}-${start}`}>{text.slice(index, index + needle.length)}</mark>);
    start = index + needle.length;
    index = haystack.indexOf(needle, start);
  }
  if (start < text.length) parts.push(text.slice(start));
  return parts;
}

function botMatchesQuery(bot: SkillsBot, query: string): boolean {
  if (!query.trim()) return true;
  const q = query.trim().toLocaleLowerCase();
  const skillText = (bot.skills ?? []).flatMap((item) => {
    const lib = getSkillLib(item.skillId);
    return [item.skillId, item.note, lib?.name, lib?.description, lib?.fullText].filter(Boolean);
  });
  const values = [
    bot.profile?.name,
    bot.profile?.title,
    bot.profile?.description,
    bot.summary,
    ...(bot.duties ?? []),
    ...(bot.routines ?? []).flatMap((r) => [r.title, r.schedule, r.does]),
    ...(bot.services ?? []).flatMap((s) => [s.name, s.kind]),
    ...skillText,
    ...(bot.scripts ?? []).flatMap((s) => [s.path, s.language, s.purpose, s.launch]),
  ];
  return values.some((value) => String(value ?? '').toLocaleLowerCase().includes(q));
}

function tabMatchCount(bot: SkillsBot, tab: TabId, query: string): number {
  if (!query.trim()) return 0;
  const q = query.trim().toLocaleLowerCase();
  const includes = (values: unknown[]) =>
    values.filter((value) => String(value ?? '').toLocaleLowerCase().includes(q)).length;
  if (tab === 'description') {
    return includes([bot.profile?.description, bot.summary, ...(bot.duties ?? [])]);
  }
  if (tab === 'routines') {
    return (bot.routines ?? []).filter((r) =>
      [r.title, r.schedule, r.does, r.note].some((v) => String(v ?? '').toLocaleLowerCase().includes(q)),
    ).length;
  }
  if (tab === 'services') {
    return (bot.services ?? []).filter((s) =>
      [s.name, s.kind].some((v) => v.toLocaleLowerCase().includes(q)),
    ).length;
  }
  if (tab === 'skills') {
    return (bot.skills ?? []).filter((item) => {
      const lib = getSkillLib(item.skillId);
      return [item.skillId, item.note, lib?.name, lib?.description, lib?.fullText]
        .some((v) => String(v ?? '').toLocaleLowerCase().includes(q));
    }).length;
  }
  return (bot.scripts ?? []).filter((s) =>
    [s.path, s.language, s.purpose, s.launch].some((v) => v.toLocaleLowerCase().includes(q)),
  ).length;
}

function ScriptSummary({ scripts }: { scripts: SkillsScript[] }) {
  const count = (status: string) => scripts.filter((s) => s.status === status).length;
  return (
    <div className="skills-script-summary">
      <span>Запущено {count('running')}</span>
      <span>остановлено {count('stopped')}</span>
      <span>по расписанию {count('scheduled')}</span>
      <span>ручные {count('manual')}</span>
    </div>
  );
}

function SkillDetails({ item, botNote }: { item: SkillsBotSkill; botNote: string }) {
  const lib = getSkillLib(item.skillId);
  if (!lib) return <div className="skills-empty-inline">Сведения о скилле не найдены.</div>;
  return (
    <details className="skills-skill-details">
      <summary>
        <span>
          <strong>{lib.name}</strong>
          <code>{lib.id}</code>
        </span>
      </summary>
      <div className="skills-skill-body">
        <p>{lib.description}</p>
        {lib.versionNote && <p className="skills-muted">{lib.versionNote}</p>}
        {botNote && <p><strong>Примечание бота:</strong> {botNote}</p>}
        {lib.usageVerified === false && (
          <div className="skills-badge skills-badge--unknown">Привязка к боту не проверена</div>
        )}
        {(lib.helperFiles ?? []).length > 0 && (
          <ul className="skills-helper-files">
            {lib.helperFiles.map((file) => (
              <li key={file.path}>
                <code>{file.path}</code> — {file.exists ? 'есть' : 'не найден на боксе'}
                {file.note && ` · ${file.note}`}
              </li>
            ))}
          </ul>
        )}
        <div className="skills-code-head">
          <span>Полный текст</span>
          <CopyButton text={lib.fullText} />
        </div>
        <pre>{lib.fullText}</pre>
      </div>
    </details>
  );
}

function LibraryBlock({ skill }: { skill: SkillLib }) {
  const navigate = useNavigate();
  return (
    <details className="skills-library-item">
      <summary>
        <span>
          <strong>{skill.name}</strong>
          <code>{skill.id}</code>
        </span>
        <span className="skills-library-chars">{skill.chars} символов</span>
      </summary>
      <div className="skills-skill-body">
        {skill.description && <p>{skill.description}</p>}
        {skill.versionNote && <p className="skills-muted">{skill.versionNote}</p>}
        {(skill.usedBy ?? []).length > 0 && (
          <div className="skills-used-by">
            <span>Используют:</span>
            {skill.usedBy.map((id) => (
              <button key={id} type="button" onClick={() => navigate(`/skills/${id}`)}>
                {skillsData.bots?.find((bot) => bot.id === id)?.profile?.name ?? id}
              </button>
            ))}
          </div>
        )}
        {skill.helperFiles?.length > 0 && (
          <ul className="skills-helper-files">
            {skill.helperFiles.map((file) => (
              <li key={file.path}><code>{file.path}</code> — {file.exists ? 'есть' : 'не найден на боксе'}{file.note ? ` · ${file.note}` : ''}</li>
            ))}
          </ul>
        )}
        <div className="skills-code-head">
          <span>Полный текст</span>
          <CopyButton text={skill.fullText} />
        </div>
        <pre>{skill.fullText}</pre>
      </div>
    </details>
  );
}

export function SkillsView() {
  useSession();
  const { botId } = useParams();
  const [query, setQuery] = useState('');
  const [botFilter, setBotFilter] = useState('');
  const [whereFilter, setWhereFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [botStateFilter, setBotStateFilter] = useState('');
  const [onlyUnverified, setOnlyUnverified] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>(
    botId ? { [botId]: true } : {},
  );
  const [selectedTabs, setSelectedTabs] = useState<Record<string, TabId>>(
    botId ? { [botId]: 'description' } : {},
  );

  useEffect(() => {
    if (botId) {
      setExpanded((old) => ({ ...old, [botId]: true }));
      window.setTimeout(() => {
        document.getElementById(`skills-bot-${botId}`)?.scrollIntoView({ block: 'start' });
      }, 0);
    }
  }, [botId]);

  const bots = skillsData.bots ?? [];
  if (botId && !bots.some((bot) => bot.id === botId)) return <Navigate to="/skills" replace />;

  const realCounts = {
    bots: bots.length,
    routines: bots.reduce((sum, bot) => sum + (bot.routines?.length ?? 0), 0),
    skills: (skillsData.skillsLibrary ?? []).length,
    scripts: bots.reduce((sum, bot) => sum + (bot.scripts?.length ?? 0), 0),
    unverified: bots.reduce((sum, bot) => sum + (bot.unverified?.length ?? 0), 0),
  };

  const visibleBots = useMemo(() => bots.filter((bot) => {
    if (botFilter && bot.id !== botFilter) return false;
    if (onlyUnverified && (bot.unverified?.length ?? 0) === 0) return false;
    if (whereFilter && !(bot.scripts ?? []).some((script) => script.where === whereFilter)) return false;
    if (botStateFilter && (bot.profile?.state ?? 'unknown') !== botStateFilter) return false;
    if (statusFilter && !(bot.scripts ?? []).some((script) => script.status === statusFilter)) return false;
    return botMatchesQuery(bot, query);
  }), [bots, botFilter, botStateFilter, whereFilter, statusFilter, onlyUnverified, query]);

  const tabs: { id: TabId; label: string }[] = [
    { id: 'description', label: skillsData.labels?.tabs?.description ?? 'Описание' },
    { id: 'routines', label: skillsData.labels?.tabs?.routines ?? 'Рутины' },
    { id: 'services', label: skillsData.labels?.tabs?.services ?? 'Сервисы' },
    { id: 'skills', label: skillsData.labels?.tabs?.skills ?? 'Скилы' },
    { id: 'scripts', label: skillsData.labels?.tabs?.scripts ?? 'Скрипты' },
  ];

  const allText = (skillsData.skillsLibrary ?? [])
    .map((skill) => `=== ${skill.id} — ${skill.name} ===\n${skill.fullText}`)
    .join('\n\n');

  return (
    <>
      <JournalHeader
        title="Навыки"
        desc={skillsData.meta?.subtitle ?? 'Резерв навыков, рутин, сервисов и скриптов ботов.'}
      >
        <AllBotsPackageButton />
      </JournalHeader>
      <div className="page-scroll skills-page">
        {skillsData.meta?.updatedAt && (
          <div className="skills-updated">Обновлено: {skillsData.meta.updatedAt}</div>
        )}
        <section className="skills-summary" aria-label="Сводка">
          <div><span>Боты</span><strong>{realCounts.bots}</strong></div>
          <div><span>Рутины</span><strong>{realCounts.routines}</strong></div>
          <div><span>Скилы</span><strong>{realCounts.skills}</strong></div>
          <div><span>Скрипты</span><strong>{realCounts.scripts}</strong></div>
          <div><span>Не проверено</span><strong>{realCounts.unverified}</strong></div>
        </section>

        <section className="skills-controls" aria-label="Фильтры">
          <input
            className="skills-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по ботам, рутинам, сервисам, скилам и скриптам…"
          />
          <div className="skills-filter-row">
            <select className="filter-select" value={botFilter} onChange={(e) => setBotFilter(e.target.value)}>
              <option value="">Все боты</option>
              {bots.map((bot) => <option key={bot.id} value={bot.id}>{bot.profile?.name ?? bot.id}</option>)}
            </select>
            <select className="filter-select" value={botStateFilter} onChange={(e) => setBotStateFilter(e.target.value)}>
              <option value="">Статус бота: все</option>
              {Object.entries(skillsData.labels?.botState ?? {})
                .filter(([value]) => value !== 'unknown' || bots.some((bot) => (bot.profile?.state ?? 'unknown') === 'unknown'))
                .map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
            </select>
            <select className="filter-select" value={whereFilter} onChange={(e) => setWhereFilter(e.target.value)}>
              <option value="">Где скрипты: все</option>
              <option value="box">Бокс</option>
              <option value="pc">ПК</option>
            </select>
            <select className="filter-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">Статус скрипта: все</option>
              {Object.entries(skillsData.labels?.scriptStatus ?? {}).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <label className="skills-only-unverified">
              <input type="checkbox" checked={onlyUnverified} onChange={(e) => setOnlyUnverified(e.target.checked)} />
              Только не проверенное
            </label>
          </div>
        </section>

        {visibleBots.length === 0 ? (
          <div className="empty-state">Ничего не найдено</div>
        ) : (
          <section className="skills-bots" aria-label="Боты">
            {visibleBots.map((bot) => {
              const open = !!expanded[bot.id];
              const tab = selectedTabs[bot.id] ?? 'description';
              const node = getNode(bot.id);
              const avatarNode = node ?? {
                icon: 'Bot',
                avatar: undefined,
                category: 'trading',
                title: bot.profile?.name ?? bot.id,
              };
              return (
                <article className="skills-bot-card" id={`skills-bot-${bot.id}`} key={bot.id}>
                  <button
                    type="button"
                    className="skills-bot-head"
                    aria-expanded={open}
                    onClick={() => setExpanded((old) => ({ ...old, [bot.id]: !open }))}
                  >
                    <NodeAvatar node={avatarNode} size={44} />
                    <span className="skills-bot-title">
                      <strong>{markText(bot.profile?.name ?? bot.id, query)}</strong>
                      <span>{markText(bot.profile?.title ?? '', query)}</span>
                    </span>
                    <span className={`skills-badge skills-badge--${bot.profile?.state ?? 'unknown'}`}>
                      {skillsData.labels?.botState?.[bot.profile?.state ?? 'unknown'] ?? bot.profile?.state}
                    </span>
                    <span className="skills-bot-counts">
                      рутины {(bot.routines ?? []).length} · сервисы {(bot.services ?? []).length} ·
                      скилы {(bot.skills ?? []).length} · скрипты {(bot.scripts ?? []).length}
                    </span>
                    {(bot.unverified?.length ?? 0) > 0 && (
                      <span className="skills-badge skills-badge--unknown">
                        Не проверено: {bot.unverified.length}
                      </span>
                    )}
                  </button>
                  <div className="skills-bot-package-row">
                    <BotPackageActions bot={bot} />
                  </div>
                  {open && (
                    <div className="skills-bot-body">
                      <div className="skills-tabs" role="tablist">
                        {tabs.map((item) => {
                          const matchCount = tabMatchCount(bot, item.id, query);
                          return (
                            <button
                              type="button"
                              role="tab"
                              aria-selected={tab === item.id}
                              className={tab === item.id ? 'active' : ''}
                              key={item.id}
                              onClick={() => setSelectedTabs((old) => ({ ...old, [bot.id]: item.id }))}
                            >
                              {item.label}
                              {query.trim() && matchCount > 0 && <span>{matchCount}</span>}
                            </button>
                          );
                        })}
                      </div>

                      {tab === 'description' && (
                        <div className="skills-description">
                          {bot.profile?.description && <p>{markText(bot.profile.description, query)}</p>}
                          {bot.summary && <><h4>Чем занимается</h4><p>{markText(bot.summary, query)}</p></>}
                          {(bot.duties ?? []).length > 0 && (
                            <ul>{bot.duties.map((duty, i) => <li key={i}>{markText(duty, query)}</li>)}</ul>
                          )}
                          {(bot.unverified?.length ?? 0) > 0 && (
                            <div className="skills-unverified">
                              <h4>Не проверено</h4>
                              <ul>{bot.unverified.map((item, i) => <li key={i}>{item}</li>)}</ul>
                            </div>
                          )}
                        </div>
                      )}

                      {tab === 'routines' && (
                        (bot.routines ?? []).length ? (
                          <div className="skills-routines">
                            {bot.routines.map((routine) => (
                              <article className="skills-routine" key={routine.id}>
                                <div className="skills-card-head">
                                  <strong>{markText(routine.title, query)}</strong>
                                  <span className={`badge ${routine.status}`}>
                                    {skillsData.labels?.routineStatus?.[routine.status] ?? routine.status}
                                  </span>
                                </div>
                                <p><span>Триггер:</span> {skillsData.labels?.trigger?.[routine.trigger] ?? routine.trigger}</p>
                                <p><span>Расписание:</span> {markText(routine.schedule, query)}</p>
                                {routine.does && <p><span>Что делает:</span> {markText(routine.does, query)}</p>}
                                {routine.pausedSince && <p><span>На паузе с:</span> {routine.pausedSince}</p>}
                                {routine.lastRun && <p><span>Последний запуск:</span> {routine.lastRun}</p>}
                                {routine.note && <p className="skills-muted">{routine.note}</p>}
                                {routine.externalId && (
                                  <div className="skills-copy-row">
                                    <code>{routine.externalId}</code>
                                    <CopyButton text={routine.externalId} label="Копировать" />
                                  </div>
                                )}
                                {routine.verified === false && (
                                  <div className="skills-badge skills-badge--unknown" title={routine.verifiedNote}>Не проверено</div>
                                )}
                              </article>
                            ))}
                          </div>
                        ) : <div className="skills-empty-inline">У бота нет рутин.</div>
                      )}

                      {tab === 'services' && (
                        (bot.services ?? []).length ? (
                          <div className="skills-services">
                            {bot.services.map((service, i) => (
                              <span key={`${service.name}-${i}`}>
                                <strong>{markText(service.name, query)}</strong> — {markText(service.kind, query)}
                              </span>
                            ))}
                          </div>
                        ) : <div className="skills-empty-inline">Сервисов нет.</div>
                      )}

                      {tab === 'skills' && (
                        (bot.skills ?? []).length ? (
                          <div className="skills-list">
                            {bot.skills.map((item) => item.library === false ? (
                              <div className="skills-system-skill" key={item.skillId}>
                                <strong>{item.skillId}</strong>
                                <span>Текст в резерв не входит</span>
                                {item.note && <p>{item.note}</p>}
                              </div>
                            ) : (
                              <SkillDetails key={item.skillId} item={item} botNote={item.note ?? ''} />
                            ))}
                          </div>
                        ) : <div className="skills-empty-inline">Скилов нет.</div>
                      )}

                      {tab === 'scripts' && (
                        (bot.scripts ?? []).length ? (
                          <>
                            <ScriptSummary scripts={bot.scripts} />
                            <div className="skills-scripts">
                              {bot.scripts.map((script, i) => (
                                <article className="skills-script" key={`${script.path}-${i}`}>
                                  <div className="skills-script-head">
                                    <code>{script.path}</code>
                                    <CopyButton text={script.path} label="Копировать путь" />
                                  </div>
                                  <div className="skills-script-meta">
                                    <span className="skills-badge">{skillsData.labels?.where?.[script.where] ?? script.where}</span>
                                    <span>{script.language}</span>
                                    <span className={`skills-script-status skills-script-status--${script.status}`}>
                                      {skillsData.labels?.scriptStatus?.[script.status] ?? script.status}
                                    </span>
                                  </div>
                                  {script.purpose && <p><span>Для чего:</span> {script.purpose}</p>}
                                  {script.launch && <p><span>Как запускается:</span> {script.launch}</p>}
                                  {script.statusNote && <p className="skills-muted">{script.statusNote}</p>}
                                  {script.verified === false && <div className="skills-badge skills-badge--unknown">Не проверено</div>}
                                </article>
                              ))}
                            </div>
                          </>
                        ) : <div className="skills-empty-inline">Скриптов нет.</div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}

        <section className="skills-library" aria-label="Библиотека скилов">
          <div className="skills-library-head">
            <h3>Библиотека скилов (резервная копия)</h3>
            <CopyButton text={allText} label="Копировать всё" />
          </div>
          {(skillsData.skillsLibrary ?? []).length ? (
            <div className="skills-library-list">
              {skillsData.skillsLibrary.map((skill) => <LibraryBlock key={skill.id} skill={skill} />)}
            </div>
          ) : <div className="skills-empty-inline">Библиотека скилов пуста.</div>}
        </section>
        <BackupManager />
      </div>
    </>
  );
}
