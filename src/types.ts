export type DayStatus = 'PASS' | 'FAIL' | 'REST' | 'PENDING' | 'IN_PROGRESS';

export interface TargetsSnapshot {
  wakeMax: string;     // "HH:MM", e.g. "07:00"
  napMax: number;      // max nap minutes, e.g. 30
  runMin: number;      // min run minutes, e.g. 25
  studyMin: number;    // base study minutes (before +30 penalty), e.g. 90
}

export interface DayEntry {
  date: string;        // "YYYY-MM-DD"
  wake: string;        // "HH:MM" or ""
  nap: number | null;  // minutes
  run: number | null;  // minutes
  study: number | null;// minutes
  isRest: boolean;
  targetsSnapshot?: TargetsSnapshot;
}

export interface SystemConfig {
  wakeMax: string;
  napMax: number;
  runMin: number;
  studyBaseMin: number;
  restDays: number[];  // 0 (Sun) .. 6 (Sat)
}

export interface KhataDatabase {
  version: 1;
  config: SystemConfig;
  days: Record<string, DayEntry>;
}

export interface DayEvaluation {
  date: string;
  score: number;             // 0..3
  status: DayStatus;
  sleepPassed: boolean;
  wakePassed: boolean;
  napPassed: boolean;
  runPassed: boolean;
  studyPassed: boolean;
  effectiveWakeMax: string;
  effectiveNapMax: number;
  effectiveRunMin: number;
  effectiveStudyTarget: number;
  penaltyApplied: boolean;   // true if previous active day failed (+30m study)
}
