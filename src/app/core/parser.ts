// Reads one Pure Bodybuilding spreadsheet (as parsed by SheetJS) into a Program.
// Columns in the sheet: A day, B exercise, C technique, D warm-up sets, E working sets,
// F reps, G-J tracking, K early RPE, L last RPE, M rest, N sub 1, O sub 2, P notes.

import { Day, Exercise, Link, Program, ProgramId, WarmupItem, WeakPoint, Week } from './model';

// Minimal SheetJS types so this file has no hard dependency on the library.
interface Cell { v?: unknown; w?: string; l?: { Target?: string } }
type Sheet = Record<string, Cell | unknown>;
interface Utils { decode_range(r: string): { s: { r: number; c: number }; e: { r: number; c: number } }; encode_cell(a: { r: number; c: number }): string }

const COL = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5, G: 6, K: 10, L: 11, M: 12, N: 13, O: 14, P: 15 };

export function detectProgram(title: string): ProgramId | null {
  const t = title.toUpperCase();
  if (t.includes('FULL BODY')) return 'fb';
  if (t.includes('UPPER')) return 'ul';
  if (t.includes('PUSH') || t.includes('PPL')) return 'ppl';
  return null;
}

export function restToSeconds(rest: string): number {
  const nums = (rest.match(/[\d.]+/g) || []).map(Number).filter((n) => !isNaN(n));
  if (!nums.length) return 0;
  const hi = Math.max(...nums);
  return Math.round((/sec/i.test(rest) ? hi : hi * 60));
}

function safeUrl(u?: string): string | undefined {
  // SheetJS gives "&" in links as "&amp;" (e.g. ...?si=abc&amp;t=19); turn it back into "&".
  const clean = u?.replace(/&amp;/g, '&');
  return clean && /^https:\/\//i.test(clean) ? clean : undefined;
}

export function parseSheet(ws: Sheet, utils: Utils): Program {
  const ref = (ws['!ref'] as string) || 'A1:P1';
  const range = utils.decode_range(ref);
  const cell = (r: number, c: number): Cell | undefined => ws[utils.encode_cell({ r, c })] as Cell | undefined;
  const txt = (r: number, c: number): string => {
    const x = cell(r, c);
    if (!x) return '';
    const s = x.w ?? (x.v == null ? '' : String(x.v));
    return String(s).replace(/\r/g, '').trim();
  };
  const link = (r: number, c: number): string | undefined => safeUrl(cell(r, c)?.l?.Target);
  const na = (s: string) => (/^n\/?a$/i.test(s) ? '' : s);

  const title = txt(0, 0);
  const id = detectProgram(title);
  if (!id) throw new Error('This does not look like a Pure Bodybuilding program sheet.');

  // ---------- Intro: notes, warm-up, weak points ----------
  let firstBlock = range.e.r;
  for (let r = 0; r <= range.e.r; r++) {
    if (txt(r, COL.A).toUpperCase().startsWith('BLOCK')) { firstBlock = r; break; }
  }

  const notes: string[] = [];
  const general: WarmupItem[] = [];
  const specific: WarmupItem[] = [];
  const weakPoints: WeakPoint[] = [];
  let generalText = '';
  let specificText = '';
  let mode: 'none' | 'general' | 'specific' | 'weak' = 'none';
  let wp: WeakPoint | null = null;

  for (let r = 0; r < firstBlock; r++) {
    const a = txt(r, COL.A);
    const e = txt(r, COL.E);
    const f = txt(r, COL.F);
    const g = txt(r, COL.G);
    const l = txt(r, COL.L);
    if (a.toUpperCase().startsWith('IMPORTANT PROGRAM NOTES')) {
      a.split('\n').slice(1).map((s) => s.replace(/^[•\-\s]+/, '').trim()).filter(Boolean).forEach((s) => notes.push(s));
      continue;
    }
    if (a.toUpperCase().startsWith('WEAK POINTS')) { mode = 'weak'; continue; }
    if (/^General Warm-Up/i.test(e)) { mode = 'general'; continue; }
    if (/^Exercise-Specific Warm-Up/i.test(e)) { mode = 'specific'; continue; }
    if (mode === 'general' || mode === 'specific') {
      if (e && g) (mode === 'general' ? general : specific).push({ amount: e, name: g, url: link(r, COL.G) });
      else if (e && !g) { if (mode === 'general') generalText = e; else specificText = e; }
      continue;
    }
    if (mode === 'weak') {
      if (e === 'Weak Point') continue;
      if (e) {
        wp = { name: e, options1: [], options2: [], advice: '' };
        weakPoints.push(wp);
      }
      if (!wp) continue;
      const addOpt = (list: Link[], s: string, url?: string) => {
        if (!s || /^Pick one/i.test(s)) return;
        if (/^\d+\.\s*/.test(s)) list.push({ name: s.replace(/^\d+\.\s*/, ''), url });
        else wp!.advice = s;
      };
      addOpt(wp.options1, f, link(r, COL.F));
      addOpt(wp.options2, l, link(r, COL.L));
    }
  }

  // ---------- Weeks ----------
  const weeks = new Map<number, Week>();
  let block = '';
  let deloadNext = false;
  let week: Week | null = null;
  let day: Day | null = null;

  for (let r = firstBlock; r <= range.e.r; r++) {
    const a = txt(r, COL.A);
    const b = txt(r, COL.B);
    const au = a.toUpperCase();

    if (au.startsWith('BLOCK')) { block = a; deloadNext = false; continue; }
    if (au.includes('DELOAD')) { deloadNext = true; continue; }
    const wm = a.match(/^Week\s+(\d+)/i);
    if (wm) {
      const n = Number(wm[1]);
      week = weeks.get(n) || { week: n, block: tidyBlock(block), deload: deloadNext, days: [] };
      if (deloadNext) week.deload = true;
      weeks.set(n, week);
      day = null;
      r++; // skip the "Set 1 / Set 2" sub-header
      continue;
    }
    if (!week) continue;

    if (a) {
      const name = a.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
      const rest = /rest day/i.test(name);
      day = { name, rest, optionalRest: rest && /optional/i.test(name), exercises: [] };
      week.days.push(day);
    }
    if (b && b !== 'Exercise' && day && !day.rest) {
      const rest = na(txt(r, COL.M));
      const sub = (c: number): Link | null => {
        const s = txt(r, c);
        if (!s || /weak point table/i.test(s) || /^n\/?a$/i.test(s)) return null;
        return { name: s, url: link(r, c) };
      };
      const ex: Exercise = {
        name: b,
        url: link(r, COL.B),
        technique: na(txt(r, COL.C)),
        warmupSets: txt(r, COL.D) || '0',
        sets: parseInt(txt(r, COL.E), 10) || 1,
        reps: txt(r, COL.F),
        rpeEarly: txt(r, COL.K),
        rpeLast: txt(r, COL.L),
        rest: rest || 'Go straight to the next exercise',
        restSeconds: restToSeconds(rest),
        subs: [sub(COL.N), sub(COL.O)].filter((x): x is Link => !!x),
        note: txt(r, COL.P),
        weakPoint: /^Weak Point Exercise/i.test(b),
      };
      day.exercises.push(ex);
    }
  }

  return {
    id,
    info: {
      title: tidyTitle(title),
      notes,
      intro: { general: generalText, generalItems: general, specific: specificText, specificItems: specific },
      weakPoints,
    },
    weeks: [...weeks.values()].sort((x, y) => x.week - y.week),
  };
}

function tidyBlock(s: string): string {
  // "BLOCK 1: 5-WEEK BUILD PHASE" -> "Block 1: 5-week build phase"
  const t = s.toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function tidyTitle(s: string): string {
  const t = s.replace(/THE PURE BODYBUILDING PROGRAM\s*-\s*/i, '').toLowerCase();
  return t.replace(/\b\w/g, (m) => m.toUpperCase());
}
