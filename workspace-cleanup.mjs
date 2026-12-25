// Only exact, known prototype seeds are removed. User-created IDs and real
// run results are retained. Explicit sample results are archived, not destroyed.
export function cleanWorkspaceSeeds(db) {
  const seeds = new Map([['sch_1', 'Austin Coffee Leads (Weekly)'], ['sch_2', 'Example.com RAG Refresh (Daily)'], ['sch_3', 'Amazon Price Watch (Hourly)']]);
  db.schedules = (db.schedules || []).filter((s) => !(seeds.get(s.id) === s.name && !s.lastRun && !s.lastRunId && (!s.input || s.lastError === 'Legacy schedule paused: review and save its input before enabling.')));
  const queueSeeds = new Map([['q_1', 'https://example.com'], ['q_2', 'https://crawlee.dev/docs'], ['q_3', 'https://docs.crawlix.dev/platform/actors']]);
  db.queue = (db.queue || []).filter((q) => !(queueSeeds.get(q.id) === q.url && !q.runId && !q.datasetId));
  db.tokens = (db.tokens || []).filter((t) => !(t.id === 'tok_default' && ['Crawlix_api_2x9KpLm4QvR8nT_live', 'crx_api_2x9KpLm4QvR8nT_live'].includes(t.value)));
  db.kvStore ||= {};
  if (db.kvStore.WEBHOOK_TARGET === 'https://hooks.slack.com/services/T000/B000/DEMO') delete db.kvStore.WEBHOOK_TARGET;
  if (db.settings?.user?.email === 'founder@Crawlix2.local' && db.settings.user.creditsUsd === 184.2) db.settings.user = { name: 'Local workspace', email: '', plan: 'free-local', creditsUsd: 0 };
  const samples = (db.runs || []).filter((run) => run.mode === 'sandbox' || run.provider === 'Explicit sample data');
  if (samples.length) {
    db.archivedDemoData ||= { runs: [], datasets: {} };
    for (const run of samples) {
      db.archivedDemoData.runs.push(run);
      if (run.datasetId && db.datasets?.[run.datasetId]) { db.archivedDemoData.datasets[run.datasetId] = db.datasets[run.datasetId]; delete db.datasets[run.datasetId]; }
    }
    const ids = new Set(samples.map((run) => run.id)); db.runs = db.runs.filter((run) => !ids.has(run.id));
  }
  return db;
}
