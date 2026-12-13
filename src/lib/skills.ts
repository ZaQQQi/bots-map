import skillsRaw from '../data/skills.json';
import type { SkillLib, SkillsBot, SkillsFile } from '../types';

export let skillsData = skillsRaw as SkillsFile;

let botMap = new Map<string, SkillsBot>();
let skillMap = new Map<string, SkillLib>();

function rebuildMaps() {
  botMap = new Map((skillsData.bots ?? []).map((bot) => [bot.id, bot]));
  skillMap = new Map((skillsData.skillsLibrary ?? []).map((skill) => [skill.id, skill]));
}

rebuildMaps();

export function setSkillsData(next: SkillsFile) {
  skillsData = next;
  rebuildMaps();
}

export function getSkillsBot(id: string): SkillsBot | undefined {
  return botMap.get(id);
}

export function getSkillLib(id: string): SkillLib | undefined {
  return skillMap.get(id);
}
