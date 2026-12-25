import crypto from 'node:crypto';

export const ROLES = ['owner', 'admin', 'developer', 'viewer'];
export const PROXY_GROUPS = ['DATACENTER', 'RESIDENTIAL', 'GOOGLE_SERP'];
export const ROTATION_MODES = ['round-robin', 'sticky', 'per-request'];

export function ensureEnterpriseState(db) {
  if (!Array.isArray(db.cloudJobs)) db.cloudJobs = [];
  if (!Array.isArray(db.browserJobs)) db.browserJobs = [];
  if (!Array.isArray(db.proxyProfiles)) {
    db.proxyProfiles = [
      {
        id: 'px_default_us',
        name: 'Default Direct / US Pool',
        group: 'DATACENTER',
        country: 'US',
        rotation: 'round-robin',
        endpoint: process.env.APIFY_PROXY_URL ? 'configured-via-env' : 'direct-local',
        enabled: true,
        createdAt: new Date().toISOString()
      }
    ];
  }
  if (!Array.isArray(db.customActors)) db.customActors = [];
  if (!Array.isArray(db.teamMembers)) {
    db.teamMembers = [
      {
        id: 'tm_owner',
        name: db.settings?.user?.name || 'Workspace Owner',
        email: db.settings?.user?.email || 'owner@crawlix.dev',
        role: 'owner',
        workspaceId: 'ws_default',
        status: 'active',
        createdAt: new Date().toISOString()
      }
    ];
  }
  if (!db.cloudLimits || typeof db.cloudLimits !== 'object') {
    db.cloudLimits = {
      maxConcurrency: 4,
      maxMemoryMb: 2048,
      maxPagesPerJob: 500,
      maxRetries: 3,
      retentionDays: 30
    };
  }
  if (!Array.isArray(db.opsLogs)) db.opsLogs = [];
  return db;
}

export function appendOpsLog(db, level, area, message) {
  ensureEnterpriseState(db);
  db.opsLogs.unshift({
    id: `log_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    level,
    area,
    message
  });
  db.opsLogs = db.opsLogs.slice(0, 200);
}

export function createCloudJob(db, payload = {}) {
  ensureEnterpriseState(db);
  const urls = Array.isArray(payload.urls)
    ? payload.urls.map((u) => String(u).trim()).filter(Boolean).slice(0, db.cloudLimits.maxPagesPerJob)
    : [];
  if (urls.length === 0) {
    const err = new Error('Provide at least one target URL.');
    err.status = 400;
    throw err;
  }
  const job = {
    id: `job_${crypto.randomBytes(4).toString('hex')}`,
    name: String(payload.name || 'Cloud Crawl Job').slice(0, 120),
    urls,
    concurrency: Math.max(1, Math.min(db.cloudLimits.maxConcurrency, Number(payload.concurrency || 2))),
    maxRetries: Math.max(0, Math.min(5, Number(payload.maxRetries ?? db.cloudLimits.maxRetries))),
    proxyProfileId: String(payload.proxyProfileId || db.proxyProfiles[0]?.id || ''),
    status: 'queued',
    completedCount: 0,
    failedCount: 0,
    attempts: 0,
    results: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  db.cloudJobs.unshift(job);
  db.cloudJobs = db.cloudJobs.slice(0, 100);
  appendOpsLog(db, 'info', 'cloud-execution', `Queued job ${job.id} (${urls.length} URLs, concurrency ${job.concurrency})`);
  return job;
}

export async function processCloudJob(db, jobId, executeUrl, saveDb) {
  ensureEnterpriseState(db);
  const job = db.cloudJobs.find((j) => j.id === jobId);
  if (!job) {
    const err = new Error('Cloud job not found.');
    err.status = 404;
    throw err;
  }
  job.status = 'running';
  job.attempts += 1;
  job.updatedAt = new Date().toISOString();
  job.results = [];
  job.completedCount = 0;
  job.failedCount = 0;
  saveDb(db);

  // Worker pool with bounded concurrency & per-URL retry/recovery
  let cursor = 0;
  const workerCount = Math.min(job.concurrency, job.urls.length);
  const runWorker = async () => {
    while (cursor < job.urls.length) {
      const idx = cursor++;
      const url = job.urls[idx];
      let lastErr = null;
      let done = false;
      for (let attempt = 0; attempt <= job.maxRetries; attempt++) {
        try {
          const item = await executeUrl(url);
          job.results.push({ url, ok: true, attempt: attempt + 1, title: item.title, status: item.status, wordCount: item.wordCount, durationMs: item.durationMs });
          job.completedCount += 1;
          done = true;
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!done) {
        job.results.push({ url, ok: false, error: lastErr?.message || 'Fetch failed' });
        job.failedCount += 1;
      }
      job.updatedAt = new Date().toISOString();
    }
  };
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  job.status = job.failedCount === job.urls.length ? 'failed' : job.failedCount > 0 ? 'partial' : 'completed';
  job.updatedAt = new Date().toISOString();
  appendOpsLog(db, job.failedCount ? 'warn' : 'info', 'crawler', `Job ${job.id} finished: ${job.completedCount} succeeded, ${job.failedCount} failed`);
  saveDb(db);
  return job;
}

export function createBrowserJob(db, payload = {}) {
  ensureEnterpriseState(db);
  const url = String(payload.url || '').trim();
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    const err = new Error('Provide a valid http:// or https:// URL.');
    err.status = 400;
    throw err;
  }
  const steps = Array.isArray(payload.steps) ? payload.steps.slice(0, 20) : [];
  const job = {
    id: `br_${crypto.randomBytes(4).toString('hex')}`,
    name: String(payload.name || 'Browser Automation Flow').slice(0, 120),
    url,
    waitForSelector: String(payload.waitForSelector || '').slice(0, 120),
    scrollPages: Math.max(0, Math.min(20, Number(payload.scrollPages || 1))),
    steps,
    engine: process.env.PLAYWRIGHT_ENABLED === '1' ? 'playwright' : 'http-fallback-ready',
    status: 'saved',
    createdAt: new Date().toISOString()
  };
  db.browserJobs.unshift(job);
  db.browserJobs = db.browserJobs.slice(0, 100);
  appendOpsLog(db, 'info', 'browser', `Saved browser automation job ${job.id} (${steps.length} actions)`);
  return job;
}

export function createProxyProfile(db, payload = {}) {
  ensureEnterpriseState(db);
  const group = PROXY_GROUPS.includes(payload.group) ? payload.group : 'DATACENTER';
  const rotation = ROTATION_MODES.includes(payload.rotation) ? payload.rotation : 'round-robin';
  const profile = {
    id: `px_${crypto.randomBytes(3).toString('hex')}`,
    name: String(payload.name || `${group} ${payload.country || 'US'}`).slice(0, 80),
    group,
    country: String(payload.country || 'US').toUpperCase().slice(0, 8),
    rotation,
    endpoint: String(payload.endpoint || '').trim() || (process.env.APIFY_PROXY_URL ? 'configured-via-env' : 'direct-local'),
    enabled: payload.enabled !== false,
    createdAt: new Date().toISOString()
  };
  db.proxyProfiles.unshift(profile);
  appendOpsLog(db, 'info', 'proxy', `Added proxy profile ${profile.name} (${profile.group}, ${profile.country}, ${profile.rotation})`);
  return profile;
}

export function createCustomActor(db, payload = {}) {
  ensureEnterpriseState(db);
  const name = String(payload.name || '').trim().slice(0, 80);
  if (!name) {
    const err = new Error('Actor name is required.');
    err.status = 400;
    throw err;
  }
  const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-actor';
  const actor = {
    id: `act_${crypto.randomBytes(3).toString('hex')}`,
    name,
    slug: `team/${slugBase}`,
    runtime: ['node22', 'python312', 'playwright'].includes(payload.runtime) ? payload.runtime : 'node22',
    description: String(payload.description || 'Custom isolated Actor program.').slice(0, 300),
    category: String(payload.category || 'Developer tools').slice(0, 60),
    priceLabel: String(payload.priceLabel || 'Free team tool').slice(0, 40),
    memoryMb: Math.max(128, Math.min(db.cloudLimits.maxMemoryMb, Number(payload.memoryMb || 512))),
    timeoutSec: Math.max(10, Math.min(3600, Number(payload.timeoutSec || 300))),
    code: String(payload.code || '// Export async function run(input) { return []; }').slice(0, 20000),
    published: Boolean(payload.published),
    isolation: process.env.DOCKER_ENABLED === '1' ? 'docker-container' : 'sandbox-ready',
    runsCount: 0,
    createdAt: new Date().toISOString()
  };
  db.customActors.unshift(actor);
  appendOpsLog(db, 'info', 'custom-actors', `Created custom Actor ${actor.slug} (${actor.runtime}, ${actor.memoryMb}MB)`);
  return actor;
}

export function addTeamMember(db, payload = {}) {
  ensureEnterpriseState(db);
  const email = String(payload.email || '').trim().toLowerCase();
  if (!email.includes('@')) {
    const err = new Error('Valid email address is required.');
    err.status = 400;
    throw err;
  }
  const role = ROLES.includes(payload.role) ? payload.role : 'viewer';
  if (db.teamMembers.some((m) => m.email === email)) {
    const err = new Error('Member already exists in this workspace.');
    err.status = 409;
    throw err;
  }
  const member = {
    id: `tm_${crypto.randomBytes(3).toString('hex')}`,
    name: String(payload.name || email.split('@')[0]).slice(0, 80),
    email,
    role,
    workspaceId: String(payload.workspaceId || 'ws_default'),
    status: 'invited',
    createdAt: new Date().toISOString()
  };
  db.teamMembers.push(member);
  appendOpsLog(db, 'info', 'teams', `Invited ${member.email} as ${member.role}`);
  return member;
}

export function getCloudOpsSnapshot(db) {
  ensureEnterpriseState(db);
  return {
    limits: db.cloudLimits,
    usage: {
      runsCount: (db.runs || []).length,
      datasetsCount: Object.keys(db.datasets || {}).length,
      cloudJobsCount: db.cloudJobs.length,
      browserJobsCount: db.browserJobs.length,
      customActorsCount: db.customActors.length,
      publishedActorsCount: db.customActors.filter((a) => a.published).length,
      teamMembersCount: db.teamMembers.length,
      proxyProfilesCount: db.proxyProfiles.length
    },
    logs: db.opsLogs
  };
}
