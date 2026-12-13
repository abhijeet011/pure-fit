// Which equipment each exercise needs, worked out from its name,
// and a "similar exercises" map built from the swap columns of the spreadsheets.

import { Exercise, Link, Program } from './model';

export type EquipId = 'machine' | 'cable' | 'smith' | 'barbell' | 'dumbbell' | 'bench' | 'bar' | 'gear';

export interface EquipInfo {
  id: EquipId;
  label: string;
  hint: string;
}

export const EQUIPMENT: EquipInfo[] = [
  { id: 'machine', label: 'Weight machines', hint: 'Leg press, hack squat, pec deck, leg curl and extension, chest and shoulder press, assisted pull-up' },
  { id: 'cable', label: 'Cable machine', hint: 'Pulley station, lat pulldown, cable row, rope and bar attachments' },
  { id: 'smith', label: 'Smith machine', hint: 'Barbell fixed on rails' },
  { id: 'barbell', label: 'Barbell and plates', hint: 'Straight bar, EZ-bar, squat rack, weight plates' },
  { id: 'dumbbell', label: 'Dumbbells', hint: 'Any set of dumbbells or kettlebells' },
  { id: 'bench', label: 'Bench', hint: 'Flat or adjustable bench, preacher pad' },
  { id: 'bar', label: 'Pull-up bar or dip station', hint: 'Bar to hang from, parallel bars for dips' },
  { id: 'gear', label: 'Small gear', hint: 'Resistance bands, ab wheel, Swiss ball, medicine ball' },
];

export const ALL_EQUIPMENT: EquipId[] = EQUIPMENT.map((e) => e.id);

export const EQUIPMENT_PRESETS: { label: string; items: EquipId[] }[] = [
  { label: 'Full gym', items: ALL_EQUIPMENT },
  { label: 'Home: dumbbells and bench', items: ['dumbbell', 'bench', 'gear'] },
  { label: 'Bodyweight only', items: ['bar'] },
];

/** Name without set labels or technique notes, so "Superset A1: Leg Extension" = "Leg Extension". */
export function cleanName(name: string): string {
  return name
    .replace(/^(superset\s+)?[a-z]\d:\s*/i, '')
    .replace(/\s*\(w\/ integrated partials\)/i, '')
    .replace(/\s*\(mechanical dropset\)/i, '')
    .replace(/^slow-eccentric\s+/i, '')
    .trim();
}

/** A key that treats spelling variants as the same exercise. */
export function exerciseKey(name: string): string {
  return cleanName(name)
    .toLowerCase()
    .replace(/\bdumbbell\b/g, 'db')
    .replace(/pull[\s-]?ups?\b/g, 'pullup')
    .replace(/push[\s-]?ups?\b/g, 'pushup')
    .replace(/step[\s-]?ups?\b/g, 'stepup')
    .replace(/\bsquats\b/g, 'squat')
    .replace(/\bnordics\b/g, 'nordic')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Rules are checked against the lower-case clean name. Every matching rule adds its equipment.
const RULES: [RegExp, EquipId[]][] = [
  [/smith/, ['smith']],
  [/machine|hack squat|leg press|pec deck|leg extension|leg curl|belt squat|\bt-bar|calf raise|glute-ham|hyperextension|roman chair|head harness|plate-loaded/, ['machine']],
  [/cable|pulldown|pressdown|face pull|lat pull-in|lat pull-around|lat-focused|lat prayer|pallof|y-raise|crossover|katana|bayesian|behind-the-back lateral|n1-style|dual-handle|constant tension/, ['cable']],
  [/barbell|ez-bar|front squat|back squat|good morning|snatch-grip|close-grip bench|plate-weighted/, ['barbell']],
  [/\bdb\b|dumbbell|goblet|hammer|zottman|spider curl|helms row|kettlebell|fat-grip/, ['dumbbell']],
  [/incline|decline|preacher|scott|bench|chest-supported|seated db|bulgarian|hip thrust|lat pullover|copenhagen|skull crusher|french press|db flye|concentration curl|step[- ]?up|spider curl|helms row/, ['bench']],
  [/pull[- ]?up|pullup|\bdip\b|hanging leg raise/, ['bar']],
  [/band|ab wheel|swiss ball|medicine ball/, ['gear']],
];

// Names the rules would get wrong.
const OVERRIDES: Record<string, EquipId[]> = {
  'assisted pull-up': ['machine'],
  'paused assisted dip': ['machine'],
  'close-grip assisted dip': ['machine'],
  'bench dip': ['bench'],
  'bodyweight dip': ['bar'],
  'floor skull crusher': ['dumbbell'],
  'wide-grip band-assisted pull-up': ['bar', 'gear'],
  'lateral band walk': ['gear'],
  'db calf jumps': ['dumbbell'],
  'leg press calf jumps': ['machine'],
  'leg press calf press': ['machine'],
  'chest-supported machine row': ['machine'],
  'machine chest-supported row + kelso shrug': ['machine'],
  'incline chest-supported db row + kelso shrug': ['dumbbell', 'bench'],
  'chest-supported t-bar row': ['machine'],
  'chest-supported t-bar row + kelso shrug': ['machine'],
  'chest press machine (incline if upper pecs are lagging, flat if entire chest is lagging)': ['machine'],
  'dumbbell chest press (incline if upper pecs are lagging, flat if entire chest is lagging)': ['dumbbell', 'bench'],
  'close-grip bench press': ['barbell', 'bench'],
  'decline barbell press': ['barbell', 'bench'],
  'decline machine chest press': ['machine'],
  'decline smith machine press': ['smith', 'bench'],
  'low incline machine press': ['machine'],
  'low incline smith machine press': ['smith', 'bench'],
  'seated barbell shoulder press': ['barbell', 'bench'],
  'smith machine shoulder press': ['smith', 'bench'],
  'hammer preacher curl': ['dumbbell', 'bench'],
  'fat-grip preacher curl': ['barbell', 'bench'],
  'bottom-2/3 constant tension preacher curl': ['cable', 'bench'],
  'concentration cable curl': ['cable'],
  'barbell hip thrust': ['barbell', 'bench'],
  'single-leg db hip thrust': ['dumbbell', 'bench'],
  'plate-weighted crunch': ['barbell'],
  'donkey calf raise': ['machine'],
  'machine pulldown': ['machine'],
  'lean-back machine pulldown': ['machine'],
  'machine lat pullover': ['machine'],
  'bent-over reverse db flye': ['dumbbell'],
};

/** Equipment an exercise needs. An empty list means bodyweight only. */
export function equipmentFor(name: string): EquipId[] {
  const n = cleanName(name).toLowerCase();
  if (OVERRIDES[n]) return OVERRIDES[n];
  const out = new Set<EquipId>();
  for (const [re, ids] of RULES) if (re.test(n)) ids.forEach((i) => out.add(i));
  // A machine or Smith exercise doesn't also need a loose bench or bar.
  if (out.has('smith')) out.delete('machine'); // "Smith Machine" is its own item
  if (out.has('machine') || out.has('smith')) out.delete('bar');
  return [...out];
}

export function fits(name: string, have: Set<EquipId>): boolean {
  return equipmentFor(name).every((e) => have.has(e));
}

export function equipLabel(id: EquipId): string {
  return EQUIPMENT.find((e) => e.id === id)?.label || id;
}

// ---------- Similar exercises ----------

export interface SimilarMap {
  /** exercise key -> keys of exercises listed as swaps for it (or it for them) */
  links: Map<string, Set<string>>;
  /** exercise key -> a display name and demo link */
  info: Map<string, Link>;
}

/** Build the map from every exercise row: the plan exercise and its swaps are all "similar". */
export function buildSimilarMap(programs: Program[]): SimilarMap {
  const links = new Map<string, Set<string>>();
  const info = new Map<string, Link>();
  const remember = (l: Link) => {
    const k = exerciseKey(l.name);
    const cur = info.get(k);
    if (!cur || (!cur.url && l.url)) info.set(k, { name: cleanName(l.name), url: l.url });
    return k;
  };
  const connect = (group: Link[]) => {
    const keys = group.map(remember);
    for (const a of keys) for (const b of keys) {
      if (a === b) continue;
      if (!links.has(a)) links.set(a, new Set());
      links.get(a)!.add(b);
    }
  };
  for (const p of programs) {
    for (const w of p.weeks) for (const d of w.days) for (const ex of d.exercises) {
      if (!ex.weakPoint) connect([{ name: ex.name, url: ex.url }, ...ex.subs]);
    }
    for (const wp of p.info.weakPoints) {
      if (wp.options1.length) connect(wp.options1);
      if (wp.options2.length) connect(wp.options2);
    }
  }
  return { links, info };
}

// Last resort when none of the sheet's swaps fit: other exercises from the programs
// that train the same movement. Only names that exist in the sheets (with demo videos) are used.
const FAMILIES: [RegExp, string[]][] = [
  [/calf/, ['DB Calf Jumps']],
  [/leg press|hack squat|belt squat|machine squat|smith machine squat|back squat|front squat/, ['Goblet Squat', 'DB Bulgarian Split Squat', 'DB Walking Lunge', 'Sissy Squat']],
  [/crunch|leg raise|ab wheel|rollout/, ['Reverse Crunch', 'Bicycle Crunch', 'LLPT Plank']],
  [/pulldown|pull-?up|pullup|lat pull|lat prayer|pullover|lat-focused/, ['DB Lat Pullover', 'Elbows-In 1-Arm DB Row', 'Arm-Out Single-Arm DB Row']],
  [/\bdip\b/, ['Bench Dip', 'Close-Grip Push Up', 'DB Skull Crusher']],
  [/\brow\b/, ['Helms Row', 'Elbows-In 1-Arm DB Row', 'Arm-Out Single-Arm DB Row']],
  [/chest press|bench press|incline.*press|decline.*press|pec deck|flye|crossover/, ['Low Incline DB Press', 'DB Flye', 'Deficit Pushup']],
  [/shoulder press|arnold/, ['Seated DB Shoulder Press', 'Standing DB Arnold Press']],
  [/lateral raise|y-raise|upright row/, ['DB Lateral Raise', 'Super-ROM DB Lateral Raise']],
  [/reverse.*(flye|pec deck)|rear delt|face pull/, ['Bent-Over Reverse DB Flye', 'DB Rear Delt Swing']],
  [/leg curl|glute-ham|nordic|rdl|good morning|hyperextension/, ['Nordic Ham Curl', 'DB RDL']],
  [/leg extension|sissy|reverse nordic/, ['Sissy Squat', 'Reverse Nordic', 'DB Step-Up']],
  [/triceps|skull|french press|jm press|pressdown|kickback|katana/, ['DB Skull Crusher', 'DB Triceps Kickback', 'Seated DB French Press']],
  [/curl/, ['Hammer Curl', 'DB Incline Curl', 'Slow-Eccentric DB Curl']],
  [/shrug/, ['DB Shrug']],
  [/abduction|band walk/, ['Lateral Band Walk']],
  [/adduction/, ['Copenhagen Hip Adduction']],
  [/hip thrust|lunge|split squat|step/, ['Single-Leg DB Hip Thrust', 'DB Reverse Lunge', 'DB Step-Up']],
];

export interface Alternative extends Link {
  needs: EquipId[];
  fits: boolean;
  source: 'plan' | 'swap' | 'similar';
}

/**
 * Exercises that can replace this one: the spreadsheet's own swaps first,
 * then exercises that are swaps of those swaps. Ones you can do come first.
 */
export function alternativesFor(ex: Exercise, options: Link[], map: SimilarMap, have: Set<EquipId>): Alternative[] {
  const seen = new Set<string>();
  const out: Alternative[] = [];
  const add = (l: Link, source: Alternative['source']) => {
    const k = exerciseKey(l.name);
    if (seen.has(k)) return;
    seen.add(k);
    const needs = equipmentFor(l.name);
    out.push({ name: l.name, url: l.url || map.info.get(k)?.url, needs, fits: needs.every((e) => have.has(e)), source });
  };
  options.forEach((o, i) => add(o, i === 0 && !ex.weakPoint ? 'plan' : 'swap'));
  // Second step: swaps of the swaps.
  for (const o of options) {
    for (const k of map.links.get(exerciseKey(o.name)) || []) {
      const l = map.info.get(k);
      if (l) add(l, 'similar');
    }
  }
  // Still nothing you can do? Add same-movement exercises from the programs.
  if (out.filter((a) => a.fits && a.source !== 'plan').length < 2) {
    const n = cleanName(ex.name).toLowerCase() + ' ' + options.map((o) => cleanName(o.name).toLowerCase()).join(' ');
    for (const [re, names] of FAMILIES) {
      if (!re.test(n)) continue;
      for (const nm of names) {
        const l = map.info.get(exerciseKey(nm));
        if (l) add(l, 'similar');
      }
    }
  }
  const rank = (a: Alternative) => (a.source === 'plan' ? 0 : 1) + (a.fits ? 0 : 10) + (a.source === 'similar' ? 2 : 0);
  return out.sort((a, b) => rank(a) - rank(b)).slice(0, 8);
}
