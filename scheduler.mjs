import { CronExpressionParser } from 'cron-parser';

export function nextOccurrence(cron, timezone = 'UTC', from = new Date()) {
  if (typeof cron !== 'string' || ![5, 6].includes(cron.trim().split(/\s+/).length)) throw Object.assign(new Error('Use a five-field cron expression (or six fields including seconds).'), { status: 400 });
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone }).format(from);
    return CronExpressionParser.parse(cron, { tz: timezone, currentDate: from }).next().toISOString();
  } catch { throw Object.assign(new Error('Invalid cron expression or IANA timezone.'), { status: 400 }); }
}

export function validateSchedule(value, from = new Date()) {
  if (!value.input || typeof value.input !== 'object' || Array.isArray(value.input)) throw Object.assign(new Error('Schedule input must be a JSON object.'), { status: 400 });
  if (typeof value.actorId !== 'string' || !value.actorId.trim()) throw Object.assign(new Error('Choose an Actor for this schedule.'), { status: 400 });
  const timezone = value.timezone || 'UTC';
  const nextRunAt = nextOccurrence(value.cron, timezone, from);
  return { ...value, timezone, nextRunAt: value.enabled ? nextRunAt : null };
}

// One process owns the database. A persisted claim advances the next occurrence
// before execution; restarts coalesce missed occurrences into one catch-up run.
export function createScheduler({ getSchedules, execute, persist, now = () => new Date(), maxConcurrent = 2 }) {
  const active = new Set();
  let timer;
  let stopped = false;
  let lastTickAt = null;
  async function run(schedule, scheduledFor = null) {
    if (active.has(schedule.id)) throw Object.assign(new Error('This schedule is already running.'), { status: 409 });
    if (active.size >= maxConcurrent) throw Object.assign(new Error('Scheduler is busy. Try again shortly.'), { status: 429 });
    const upcoming = schedule.enabled ? nextOccurrence(schedule.cron, schedule.timezone, now()) : null;
    active.add(schedule.id);
    const started = now().toISOString();
    const job = structuredClone(schedule);
    schedule.running = true;
    schedule.lastStartedAt = started;
    schedule.lastScheduledFor = scheduledFor;
    schedule.lastStatus = 'RUNNING';
    schedule.lastError = null;
    schedule.lastDatasetId = null;
    schedule.nextRunAt = upcoming;
    persist();
    try {
      const result = await execute(job);
      schedule.lastStatus = 'SUCCEEDED';
      schedule.lastRunId = result.run.id;
      schedule.lastDatasetId = result.dataset.id;
      return result;
    } catch (error) {
      schedule.lastStatus = 'FAILED';
      schedule.lastError = error.message;
      schedule.lastRunId = error.run?.id || null;
      throw error;
    } finally {
      schedule.running = false;
      schedule.lastRun = now().toISOString();
      active.delete(schedule.id);
      persist();
    }
  }
  function tick() {
    if (stopped) return;
    lastTickAt = now().toISOString();
    for (const schedule of [...getSchedules()].sort((a, b) => Date.parse(a.nextRunAt || now()) - Date.parse(b.nextRunAt || now()))) {
      if (active.size >= maxConcurrent) break;
      if (!schedule.enabled || active.has(schedule.id)) continue;
      try {
        if (!schedule.nextRunAt) { schedule.nextRunAt = nextOccurrence(schedule.cron, schedule.timezone, now()); persist(); }
        if (Date.parse(schedule.nextRunAt) <= now().getTime()) void run(schedule, schedule.nextRunAt).catch(() => {});
      } catch (error) { schedule.enabled = false; schedule.nextRunAt = null; schedule.lastError = error.message; persist(); }
    }
  }
  return {
    run, tick,
    start() { if (timer) return; stopped = false; tick(); timer = setInterval(tick, 1000); timer.unref(); },
    stop() { stopped = true; clearInterval(timer); timer = null; },
    status() { return { enabled: !stopped && Boolean(timer), activeJobs: active.size, maxConcurrent, lastTickAt }; }
  };
}
