import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
export function snapshot(database, directory) {
  const source = JSON.parse(fs.readFileSync(database, "utf8"));
  if (!source.datasets || !Array.isArray(source.runs))
    throw new Error("Not a Crawlix workspace database.");
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const target = path.join(
    directory,
    `crawlix-${new Date().toISOString().replace(/[:.]/g, "-")}-${process.pid}.private-backup.json`,
  );
  const descriptor = fs.openSync(target, "wx", 0o600);
  try {
    fs.writeFileSync(
      descriptor,
      JSON.stringify(
        {
          format: "crawlix-private-snapshot-v1",
          createdAt: new Date().toISOString(),
          private: true,
          state: source,
        },
        null,
        2,
      ),
    );
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  return target;
}
export function restore(snapshotPath, target) {
  if (fs.existsSync(target) || fs.existsSync(target + ".lock"))
    throw new Error(
      "Restore requires a new database path with no active lock. Existing data is never overwritten.",
    );
  const saved = JSON.parse(fs.readFileSync(snapshotPath, "utf8"));
  if (
    saved.format !== "crawlix-private-snapshot-v1" ||
    !saved.state?.datasets ||
    !Array.isArray(saved.state?.runs)
  )
    throw new Error("Invalid private Crawlix snapshot.");
  const state = saved.state;
  if (state.access) {
    state.access.sessions = {};
    for (const key of state.access.keys || []) key.revokedAt = Date.now();
    for (const invite of state.access.invitations || [])
      if (!invite.acceptedAt) invite.revokedAt = Date.now();
  }
  state.sessions = {};
  for (const schedule of state.schedules || [])
    Object.assign(schedule, {
      enabled: false,
      running: false,
      nextRunAt: null,
    });
  for (const job of state.cloudJobs || [])
    if (["running", "queued"].includes(job.status)) {
      job.status = "paused";
      for (const entry of job.entries || [])
        if (entry.status === "running") entry.status = "pending";
    }
  for (const task of state.tasks || []) task.running = false;
  for (const flow of state.browserJobs || [])
    if (flow.status === "running") flow.status = "interrupted";
  for (const actor of state.customActors || []) actor.running = false;
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  const descriptor = fs.openSync(target, "wx", 0o600);
  try {
    fs.writeFileSync(descriptor, JSON.stringify(state, null, 2));
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  return target;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [action, first, second] = process.argv.slice(2);
  if (!["backup", "restore"].includes(action) || !first || !second) {
    console.error(
      "Usage: node scripts/workspace-snapshot.mjs backup DATABASE DIRECTORY | restore SNAPSHOT NEW_DATABASE",
    );
    process.exitCode = 1;
  } else
    try {
      console.log(
        action === "backup"
          ? snapshot(path.resolve(first), path.resolve(second))
          : restore(path.resolve(first), path.resolve(second)),
      );
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
}
