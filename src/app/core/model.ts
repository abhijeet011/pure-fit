// Shapes of the data the app works with.

export type ProgramId = 'fb' | 'ul' | 'ppl';

export interface Link {
  name: string;
  url?: string;
}

export interface Exercise {
  name: string;
  url?: string;
  technique: string;      // last-set intensity technique ('' when N/A)
  warmupSets: string;     // e.g. "1", "2-3"
  sets: number;           // working sets
  reps: string;           // e.g. "10-12", "4, 6, 8"
  rpeEarly: string;
  rpeLast: string;
  rest: string;           // as written, e.g. "~2-3 min"
  restSeconds: number;    // used for the rest timer
  subs: Link[];
  note: string;
  weakPoint: boolean;     // a "Weak Point Exercise" placeholder row
}

export interface Day {
  name: string;           // "Full Body #1", "Mandatory Rest Day"
  rest: boolean;
  optionalRest: boolean;
  exercises: Exercise[];
}

export interface Week {
  week: number;           // 1-10 inside the program
  block: string;          // "Block 1: 5-week build phase"
  deload: boolean;
  days: Day[];
}

export interface WeakPoint {
  name: string;
  options1: Link[];
  options2: Link[];
  advice: string;
}

export interface WarmupItem {
  amount: string;
  name: string;
  url?: string;
}

export interface ProgramInfo {
  title: string;
  notes: string[];
  intro: { general: string; generalItems: WarmupItem[]; specific: string; specificItems: WarmupItem[] };
  weakPoints: WeakPoint[];
}

export interface Program {
  id: ProgramId;
  info: ProgramInfo;
  weeks: Week[];
}

// ---- What you log ----

export interface SetLog {
  kg: string;
  reps: string;
  done: boolean;
}

export interface ExerciseLog {
  name: string;           // exercise as listed in the plan
  performed: string;      // what you actually did (plan or a substitute)
  sets: SetLog[];
  skipped: boolean;
}

export type SessionStatus = 'in-progress' | 'done' | 'skipped';

export interface SessionLog {
  id: string;             // e.g. "fb-w01-d00"
  program: ProgramId;
  week: number;
  day: number;
  status: SessionStatus;
  date: string;           // local date YYYY-MM-DD the session was done
  updatedAt: number;
  warmupDone: boolean;
  exercises: ExerciseLog[];
  notes: string;
  /** Marked done in bulk ("mark all earlier days done"), not trained today. */
  catchUp?: boolean;
}

export interface Settings {
  weakPoint: string;      // name from the weak point table
  weakPointUl: string;
  weakPointPpl: string;
  bodyweight: { date: string; kg: number }[];
  /** Equipment you have (ids from equipment.ts). Missing = full gym. */
  equipment?: string[];
}

// ---- The 30-week path ----

export interface Phase {
  program: ProgramId;
  level: string;
  title: string;
  firstWeek: number;      // journey week 1, 11, 21
}

export const PHASES: Phase[] = [
  { program: 'fb', level: 'Beginner', title: 'Full Body', firstWeek: 1 },
  { program: 'ul', level: 'Intermediate', title: 'Upper / Lower', firstWeek: 11 },
  { program: 'ppl', level: 'Advanced', title: 'Push / Pull / Legs', firstWeek: 21 },
];

export function sessionId(p: ProgramId, week: number, day: number): string {
  return `${p}-w${String(week).padStart(2, '0')}-d${String(day).padStart(2, '0')}`;
}

export function todayLocal(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
