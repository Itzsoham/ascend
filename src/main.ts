import './styles.css';
import {
  addDays,
  computeProgression,
  createNewDayEntry,
  evaluateAllDays,
  getWeekDateKeys,
  parseLocalDateKey,
  toLocalDateKey,
} from './logic';
import { loadDatabase, saveDatabase } from './storage';
import type { DayEntry, DayEvaluation, KhataDatabase } from './types';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

let db: KhataDatabase = loadDatabase();
let activeDateKey: string = toLocalDateKey();
let calendarMonthDate: Date = parseLocalDateKey(activeDateKey);
let showConfigPanel = false;

function ensureDay(dateKey: string): DayEntry {
  if (!db.days[dateKey]) {
    db.days[dateKey] = createNewDayEntry(dateKey, db.config, true);
    saveDatabase(db);
  }
  return db.days[dateKey];
}

function updateDayField(
  dateKey: string,
  patch: Partial<Pick<DayEntry, 'wake' | 'nap' | 'run' | 'study' | 'isRest'>>
): void {
  const existing = ensureDay(dateKey);
  db.days[dateKey] = {
    ...existing,
    ...patch,
  };
  saveDatabase(db);
  render();
}

function applyNewDayTemplate(dateKey: string): void {
  const existing = db.days[dateKey];
  const fresh = createNewDayEntry(dateKey, db.config, true);
  if (existing) {
    fresh.wake = existing.wake;
    fresh.nap = existing.nap;
    fresh.run = existing.run;
    fresh.study = existing.study;
  }
  db.days[dateKey] = fresh;
  saveDatabase(db);
  render();
}

function formatDateShort(dateKey: string): string {
  const d = parseLocalDateKey(dateKey);
  const dow = WEEKDAY_LABELS[d.getDay()];
  return `${dateKey} (${dow})`;
}

function formatScoreCell(ev: DayEvaluation): string {
  if (ev.status === 'REST') return 'REST';
  if (ev.status === 'PENDING') return '—';
  return `${ev.score}/3`;
}

function renderPips(daysIntoLevel: number): string {
  return Array.from({ length: 7 }, (_, i) => {
    const filled = i < daysIntoLevel ? 'filled' : '';
    return `<span class="rank-pip ${filled}" title="${i + 1}/7"></span>`;
  }).join('');
}

function renderHeader(
  progression: ReturnType<typeof computeProgression>
): string {
  return `
    <header class="sys-window">
      <div class="sys-header">
        <div>
          <div class="sys-kicker">[ SYSTEM // DAILY QUEST ]</div>
          <h1 class="sys-title">ASCEND</h1>
          <p class="sys-rules">Rules: 2 of 3 passes. Fail = +30 study min next day.</p>
        </div>
        <div class="progression-cluster">
          <div class="level-badge-row">
            <span class="level-pill">LVL ${progression.level}</span>
            <span class="passed-counter">PASSED: <strong>${progression.passedCount}</strong> DAYS</span>
          </div>
          <div class="rank-pips" aria-label="${progression.daysIntoLevel} of 7 passed days toward next level">
            ${renderPips(progression.daysIntoLevel)}
            <span class="rank-pip-label">${progression.daysIntoLevel}/7 TO LVL ${progression.level + 1}</span>
          </div>
        </div>
      </div>

      <div class="header-actions">
        <button type="button" class="sys-btn primary" id="btn-new-day">+ New Day Template</button>
        <button type="button" class="sys-btn ${showConfigPanel ? 'active' : ''}" id="btn-toggle-config">
          Targets &amp; Sunday Rest
        </button>
        <button type="button" class="sys-btn" id="btn-export-json">Export JSON</button>
        <label class="sys-btn" style="display:inline-flex;align-items:center;">
          Import JSON
          <input type="file" id="input-import-json" accept="application/json" class="hidden" />
        </label>
      </div>

      ${showConfigPanel ? renderConfigPanel() : ''}
    </header>
  `;
}

function renderConfigPanel(): string {
  const dayButtons = WEEKDAY_LABELS.map((label, idx) => {
    const active = db.config.restDays.includes(idx) ? 'active' : '';
    return `<button type="button" class="sys-btn small ${active}" data-rest-weekday="${idx}">${label}</button>`;
  }).join('');

  return `
    <div class="config-panel" id="config-panel">
      <div class="section-sub">[ SYSTEM TARGETS &amp; SUNDAY REST CONFIG ]</div>
      <div class="config-grid">
        <label class="config-label">
          Wake Target (max HH:MM)
          <input type="time" class="quest-input" id="cfg-wake" value="${db.config.wakeMax}" />
        </label>
        <label class="config-label">
          Nap Limit (max min)
          <input type="number" min="0" max="240" class="quest-input" id="cfg-nap" value="${db.config.napMax}" />
        </label>
        <label class="config-label">
          Run Target (min)
          <input type="number" min="0" max="300" class="quest-input" id="cfg-run" value="${db.config.runMin}" />
        </label>
        <label class="config-label">
          Study Base Target (min)
          <input type="number" min="0" max="720" class="quest-input" id="cfg-study" value="${db.config.studyBaseMin}" />
        </label>
      </div>
      <div>
        <div class="config-label" style="margin-bottom:0.4rem;">Rest Days (auto-marked on new days)</div>
        <div class="weekday-picker">${dayButtons}</div>
      </div>
    </div>
  `;
}

function renderTodaySection(
  todayKey: string,
  evaluations: Record<string, DayEvaluation>
): string {
  const entry = db.days[activeDateKey] ?? createNewDayEntry(activeDateKey, db.config, true);
  const ev = evaluations[activeDateKey];
  const isToday = activeDateKey === todayKey;

  const sleepStateClass = entry.wake === '' && entry.nap === null ? '' : ev.sleepPassed ? 'passed' : 'missed';
  const runStateClass = entry.run === null ? '' : ev.runPassed ? 'passed' : 'missed';
  const studyStateClass = entry.study === null ? '' : ev.studyPassed ? 'passed' : 'missed';

  return `
    <section class="sys-window" aria-labelledby="today-heading">
      <div class="section-head">
        <div>
          <h2 class="section-title" id="today-heading">[Today] ${isToday ? '' : `// ${activeDateKey}`}</h2>
          <div class="section-sub">Morning: enter wake. Night: fill nap, run &amp; study, check score.</div>
        </div>
        <div style="display:flex;gap:0.5rem;align-items:center;">
          <button type="button" class="sys-btn small ${entry.isRest ? 'active' : ''}" id="btn-toggle-rest">
            ${entry.isRest ? 'Rest Day: ON' : 'Mark Rest Day'}
          </button>
        </div>
      </div>

      ${
        !isToday
          ? `<div class="editing-banner">
               <span>EDITING ARCHIVE ROW: ${formatDateShort(activeDateKey)}</span>
               <button type="button" class="sys-btn small" id="btn-jump-today">Return to Today</button>
             </div>`
          : ''
      }

      <div class="today-grid">
        <div class="quest-field ${sleepStateClass}">
          <div class="field-top">
            <span>1. Wake</span>
            <span class="field-state ${ev.wakePassed ? 'ok' : entry.wake ? 'no' : ''}">
              ${entry.wake ? (ev.wakePassed ? 'OK' : 'LATE') : 'PENDING'}
            </span>
          </div>
          <div class="quest-input-row">
            <input type="time" class="quest-input" id="in-wake" value="${entry.wake}" aria-label="Wake time" />
            <button type="button" class="sys-btn small" id="btn-wake-now" title="Set current time">Now</button>
          </div>
          <div class="quest-target">Target: ≤ ${ev.effectiveWakeMax}</div>
        </div>

        <div class="quest-field ${sleepStateClass}">
          <div class="field-top">
            <span>Nap (min)</span>
            <span class="field-state ${ev.napPassed ? 'ok' : entry.nap !== null ? 'no' : ''}">
              ${entry.nap !== null ? (ev.napPassed ? 'OK' : 'OVER') : 'PENDING'}
            </span>
          </div>
          <input
            type="number"
            min="0"
            max="360"
            placeholder="0"
            class="quest-input"
            id="in-nap"
            value="${entry.nap ?? ''}"
            aria-label="Nap minutes"
          />
          <div class="quest-target">Target: ≤ ${ev.effectiveNapMax}m (pairs w/ Wake)</div>
        </div>

        <div class="quest-field ${runStateClass}">
          <div class="field-top">
            <span>2. Run (min)</span>
            <span class="field-state ${ev.runPassed ? 'ok' : entry.run !== null ? 'no' : ''}">
              ${entry.run !== null ? (ev.runPassed ? 'PASS' : 'MISS') : 'PENDING'}
            </span>
          </div>
          <input
            type="number"
            min="0"
            max="360"
            placeholder="0"
            class="quest-input"
            id="in-run"
            value="${entry.run ?? ''}"
            aria-label="Run minutes"
          />
          <div class="quest-target">Target: ≥ ${ev.effectiveRunMin}m</div>
        </div>

        <div class="quest-field ${studyStateClass}">
          <div class="field-top">
            <span>3. Study (min)</span>
            <span class="field-state ${ev.studyPassed ? 'ok' : entry.study !== null ? 'no' : ''}">
              ${entry.study !== null ? (ev.studyPassed ? 'PASS' : 'MISS') : 'PENDING'}
            </span>
          </div>
          <input
            type="number"
            min="0"
            max="900"
            placeholder="0"
            class="quest-input"
            id="in-study"
            value="${entry.study ?? ''}"
            aria-label="Study minutes"
          />
          <div class="quest-target ${ev.penaltyApplied ? 'penalty' : ''}">
            Target: ≥ ${ev.effectiveStudyTarget}m ${ev.penaltyApplied ? '(+30m PENALTY)' : ''}
          </div>
        </div>

        <div class="today-score-card ${ev.status}" aria-live="polite">
          <div class="field-top">
            <span>Score</span>
            <span class="status-pill status-${ev.status}">${ev.status.replace('_', ' ')}</span>
          </div>
          <div class="score-big">${ev.status === 'REST' ? 'REST' : `${ev.score} / 3`}</div>
          <div class="quest-target">
            ${
              ev.status === 'FAIL'
                ? 'Penalty triggered: +30m study next day'
                : ev.status === 'PASS'
                  ? 'Quest Cleared (2+ of 3)'
                  : ev.status === 'REST'
                    ? 'Recovery day — no penalty'
                    : 'Need 2 of 3 to pass'
            }
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderWeekSection(
  todayKey: string,
  evaluations: Record<string, DayEvaluation>
): string {
  const weekKeys = getWeekDateKeys(todayKey);
  const rows = weekKeys
    .map((key) => {
      const entry = db.days[key];
      const ev = evaluations[key];
      const isToday = key === todayKey ? 'is-today' : '';
      return `
        <tr class="${isToday}" data-select-date="${key}">
          <th scope="row">${formatDateShort(key)}</th>
          <td data-label="Wake">${entry?.wake || '—'}</td>
          <td data-label="Nap">${entry?.nap !== null && entry?.nap !== undefined ? `${entry.nap}m` : '—'}</td>
          <td data-label="Run">${entry?.run !== null && entry?.run !== undefined ? `${entry.run}m` : '—'}</td>
          <td data-label="Study">${entry?.study !== null && entry?.study !== undefined ? `${entry.study}m` : '—'}</td>
          <td data-label="Score">${formatScoreCell(ev)}</td>
          <td data-label="Status"><span class="status-pill status-${ev.status}">${ev.status.replace('_', ' ')}</span></td>
        </tr>
      `;
    })
    .join('');

  return `
    <section class="sys-window" aria-labelledby="week-heading">
      <div class="section-head">
        <h2 class="section-title" id="week-heading">[This week]</h2>
        <div class="section-sub">7 rows (Mon–Sun) • Click any row to edit</div>
      </div>
      <div tabindex="0" role="region" aria-labelledby="week-heading" class="table-wrapper">
        <table>
          <caption>Current week pass/fail log</caption>
          <thead>
            <tr>
              <th>Date</th>
              <th>Wake</th>
              <th>Nap</th>
              <th>Run</th>
              <th>Study</th>
              <th>Score</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

function renderCalendarSection(
  todayKey: string,
  evaluations: Record<string, DayEvaluation>
): string {
  const year = calendarMonthDate.getFullYear();
  const month = calendarMonthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const startDow = firstDay.getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const headers = WEEKDAY_LABELS.map((d) => `<div class="cal-dow">${d}</div>`).join('');
  const blanks = Array.from({ length: startDow }, () => `<div class="cal-cell empty"></div>`).join('');

  const cells = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1;
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    const ev = evaluations[dateKey];
    const status = ev?.status ?? 'PENDING';
    const scoreText = ev ? formatScoreCell(ev) : '—';
    const isToday = dateKey === todayKey ? 'today' : '';
    return `
      <button type="button" class="cal-cell ${status} ${isToday}" data-select-date="${dateKey}" title="${dateKey}">
        <span class="cal-day-num">${dayNum}</span>
        <span class="cal-score">${scoreText}</span>
      </button>
    `;
  }).join('');

  return `
    <section class="sys-window" aria-labelledby="cal-heading">
      <div class="section-head">
        <div>
          <h2 class="section-title" id="cal-heading">[Calendar] // ${MONTH_NAMES[month]} ${year}</h2>
          <div class="section-sub">Month view showing each day's score</div>
        </div>
        <div style="display:flex;gap:0.4rem;">
          <button type="button" class="sys-btn small" id="btn-cal-prev">&lt; Prev</button>
          <button type="button" class="sys-btn small" id="btn-cal-today">Current</button>
          <button type="button" class="sys-btn small" id="btn-cal-next">Next &gt;</button>
        </div>
      </div>
      <div class="calendar-grid">
        ${headers}
        ${blanks}
        ${cells}
      </div>
    </section>
  `;
}

function renderAllDaysSection(
  todayKey: string,
  evaluations: Record<string, DayEvaluation>,
  progression: ReturnType<typeof computeProgression>
): string {
  const keys = Object.keys(db.days).sort((a, b) => b.localeCompare(a));
  const rows = keys
    .map((key) => {
      const entry = db.days[key];
      const ev = evaluations[key];
      const isToday = key === todayKey ? 'is-today' : '';
      return `
        <tr class="${isToday}" data-select-date="${key}">
          <th scope="row">${formatDateShort(key)}</th>
          <td data-label="Wake">${entry.wake || '—'}</td>
          <td data-label="Nap">${entry.nap !== null ? `${entry.nap}m` : '—'}</td>
          <td data-label="Run">${entry.run !== null ? `${entry.run}m` : '—'}</td>
          <td data-label="Study">${entry.study !== null ? `${entry.study}m` : '—'}</td>
          <td data-label="Score">${formatScoreCell(ev)}</td>
          <td data-label="Status"><span class="status-pill status-${ev.status}">${ev.status.replace('_', ' ')}</span></td>
        </tr>
      `;
    })
    .join('');

  return `
    <section class="sys-window" aria-labelledby="all-heading">
      <div class="section-head">
        <h2 class="section-title" id="all-heading">[All days]</h2>
        <div class="section-sub">${keys.length} total rows in database</div>
      </div>
      <div tabindex="0" role="region" aria-labelledby="all-heading" class="table-wrapper">
        <table>
          <caption>All logged days</caption>
          <thead>
            <tr>
              <th>Date</th>
              <th>Wake</th>
              <th>Nap</th>
              <th>Run</th>
              <th>Study</th>
              <th>Score</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
          <tfoot>
            <tr>
              <th scope="row">PASSED COUNT</th>
              <td colspan="4">${progression.passedCount} passed / ${progression.failedCount} failed</td>
              <td>LVL ${progression.level}</td>
              <td>${progression.passedCount} PASSED</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  `;
}

function bindEvents(todayKey: string): void {
  document.getElementById('btn-new-day')?.addEventListener('click', () => {
    applyNewDayTemplate(activeDateKey);
  });

  document.getElementById('btn-toggle-config')?.addEventListener('click', () => {
    showConfigPanel = !showConfigPanel;
    render();
  });

  document.getElementById('btn-export-json')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ascend-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('input-import-json')?.addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    file.text().then((text) => {
      try {
        const parsed = JSON.parse(text) as KhataDatabase;
        if (parsed && parsed.version === 1 && parsed.config && parsed.days) {
          db = parsed;
          saveDatabase(db);
          render();
        }
      } catch {
        alert('Invalid ASCEND JSON backup file.');
      }
    });
  });

  // Config inputs
  document.getElementById('cfg-wake')?.addEventListener('change', (e) => {
    db.config.wakeMax = (e.target as HTMLInputElement).value || '07:00';
    saveDatabase(db);
    render();
  });
  document.getElementById('cfg-nap')?.addEventListener('change', (e) => {
    db.config.napMax = Math.max(0, Number((e.target as HTMLInputElement).value || 0));
    saveDatabase(db);
    render();
  });
  document.getElementById('cfg-run')?.addEventListener('change', (e) => {
    db.config.runMin = Math.max(0, Number((e.target as HTMLInputElement).value || 0));
    saveDatabase(db);
    render();
  });
  document.getElementById('cfg-study')?.addEventListener('change', (e) => {
    db.config.studyBaseMin = Math.max(0, Number((e.target as HTMLInputElement).value || 0));
    saveDatabase(db);
    render();
  });

  document.querySelectorAll<HTMLElement>('[data-rest-weekday]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wd = Number(btn.dataset.restWeekday);
      const exists = db.config.restDays.includes(wd);
      db.config.restDays = exists
        ? db.config.restDays.filter((d) => d !== wd)
        : [...db.config.restDays, wd].sort();
      saveDatabase(db);
      render();
    });
  });

  // Today inputs
  document.getElementById('in-wake')?.addEventListener('change', (e) => {
    updateDayField(activeDateKey, { wake: (e.target as HTMLInputElement).value });
  });
  document.getElementById('btn-wake-now')?.addEventListener('click', () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    updateDayField(activeDateKey, { wake: `${hh}:${mm}` });
  });
  document.getElementById('in-nap')?.addEventListener('change', (e) => {
    const raw = (e.target as HTMLInputElement).value;
    updateDayField(activeDateKey, { nap: raw === '' ? null : Math.max(0, Number(raw)) });
  });
  document.getElementById('in-run')?.addEventListener('change', (e) => {
    const raw = (e.target as HTMLInputElement).value;
    updateDayField(activeDateKey, { run: raw === '' ? null : Math.max(0, Number(raw)) });
  });
  document.getElementById('in-study')?.addEventListener('change', (e) => {
    const raw = (e.target as HTMLInputElement).value;
    updateDayField(activeDateKey, { study: raw === '' ? null : Math.max(0, Number(raw)) });
  });

  document.getElementById('btn-toggle-rest')?.addEventListener('click', () => {
    const cur = ensureDay(activeDateKey);
    updateDayField(activeDateKey, { isRest: !cur.isRest });
  });

  document.getElementById('btn-jump-today')?.addEventListener('click', () => {
    activeDateKey = todayKey;
    render();
  });

  // Calendar nav
  document.getElementById('btn-cal-prev')?.addEventListener('click', () => {
    calendarMonthDate = new Date(
      calendarMonthDate.getFullYear(),
      calendarMonthDate.getMonth() - 1,
      1
    );
    render();
  });
  document.getElementById('btn-cal-next')?.addEventListener('click', () => {
    calendarMonthDate = new Date(
      calendarMonthDate.getFullYear(),
      calendarMonthDate.getMonth() + 1,
      1
    );
    render();
  });
  document.getElementById('btn-cal-today')?.addEventListener('click', () => {
    calendarMonthDate = parseLocalDateKey(todayKey);
    render();
  });

  // Click any row or calendar day to edit it in [Today]
  document.querySelectorAll<HTMLElement>('[data-select-date]').forEach((el) => {
    el.addEventListener('click', () => {
      const targetKey = el.dataset.selectDate;
      if (!targetKey) return;
      activeDateKey = targetKey;
      ensureDay(targetKey);
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

function render(): void {
  const todayKey = toLocalDateKey();
  if (!db.days[todayKey]) {
    db.days[todayKey] = createNewDayEntry(todayKey, db.config, true);
    saveDatabase(db);
  }

  // Ensure calendar evaluation covers visible month
  const monthStart = new Date(calendarMonthDate.getFullYear(), calendarMonthDate.getMonth(), 1);
  const monthDays = new Date(calendarMonthDate.getFullYear(), calendarMonthDate.getMonth() + 1, 0).getDate();
  const evaluations = evaluateAllDays(db, todayKey);
  for (let i = 0; i < monthDays; i++) {
    const key = addDays(toLocalDateKey(monthStart), i);
    if (!evaluations[key]) {
      evaluations[key] = evaluateAllDays(
        { ...db, days: { ...db.days, [key]: db.days[key] ?? createNewDayEntry(key, db.config, true) } },
        todayKey
      )[key];
    }
  }

  const progression = computeProgression(evaluations);
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
    <main class="system-shell">
      ${renderHeader(progression)}
      ${renderTodaySection(todayKey, evaluations)}
      ${renderWeekSection(todayKey, evaluations)}
      ${renderCalendarSection(todayKey, evaluations)}
      ${renderAllDaysSection(todayKey, evaluations, progression)}
    </main>
  `;

  bindEvents(todayKey);
}

render();
