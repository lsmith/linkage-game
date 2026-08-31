/* Persistence. localStorage as in v1; the export/import save-string the v2
   brief asks for lands with the economy in Stage 5. */

import * as Skills from './skills';
import type { SkillRec } from './skills';

const KEY = 'linkages.v1';

export interface Save {
  xp: number; streak: number; best: number; stage: number; quests: number;
  mastery: Record<string, number>;
  seen: Record<string, number>;
  stars: Record<string, number>;
  pb: Record<string, number>;
  done: Record<string, number>;
  tp: Record<string, number>;
  skills: Record<string, SkillRec>;
  /** part types already introduced, and handbook entries already opened */
  met: Record<string, number>;
  book: Record<string, number>;
  theme: string;
}

function blank(): Save {
  return { xp: 0, streak: 0, best: 0, stage: 0, quests: 0, mastery: {}, seen: {},
           stars: {}, pb: {}, done: {}, tp: {}, skills: {}, met: {}, book: {},
           theme: 'workshop' };
}

export function load(): Save {
  let S = blank();
  try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch { S = blank(); }
  (['mastery', 'seen', 'stars', 'pb', 'done', 'tp', 'skills', 'met', 'book'] as const)
    .forEach((k) => { if (!S[k]) (S as any)[k] = {}; });
  Skills.attach(S);
  return S;
}
export function save(S: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode; play on */ }
}
export function wipe(): void {
  try { localStorage.removeItem(KEY); } catch { /* nothing to wipe */ }
}
