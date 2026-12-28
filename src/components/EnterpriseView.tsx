import { useAccess } from '../access';
import { apiFetch as fetch } from '../api';
import { useEffect, useState } from "react";
import { ACTORS } from "../data/catalog";
import { SourceFields } from "./SourceFields";

type Job = {
  id: string;
  name: string;
  status: string;
  completedCount: number;
  failedCount: number;
  datasetId?: string;
  error?: string;
  entries?: { url: string; status: string; attempts: number; error?: string }[];
};
type Flow = {
  id: string;
  name: string;
  url: string;
  status: string;
  datasetId?: string;
  error?: string;
};
type Recipe = {
  id: string;
  name: string;
  actorId: string;
  input: Record<string, unknown>;
  published: boolean;
  runsCount: number;
  lastDatasetId?: string;
  lastStatus?: string;
  lastError?: string;
};
type State = {
  cloudJobs: Job[];
  browserJobs: Flow[];
  customActors: Recipe[];
  browser: { installed: boolean; engine: string };
  ops: {
    usage: Record<string, number>;
    worker: { activeBatches: number; activeRequests: number };
    logs: { id: string; timestamp: string; level: string; message: string }[];
  };
};
const browserDefault = ACTORS.find(
  (actor) => actor.id === "browser-crawler",
)!.defaultInput;
const sourceOptions = [
  ...ACTORS,
  {
    id: "integration-github",
    name: "GitHub public import",
    defaultInput: {
      repository: "QuantumWeaveDev26/Crawlix",
      resource: "commits",
      maxItems: 10,
    },
  },
  {
    id: "integration-google-sheets",
    name: "Google Sheets public import",
    defaultInput: {
      url: "https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0",
      maxRows: 1000,
    },
  },
];
export function EnterpriseView({
  onOpenDataset,
}: {
  onOpenDataset: (id: string) => void;
}) {
  const access=useAccess();const readOnly=!access.permissions.includes('edit');
  const [section, setSection] = useState("batches");
  const [data, setData] = useState<State | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("Public website batch");
  const [urls, setUrls] = useState("https://example.com\nhttps://example.org");
  const [concurrency, setConcurrency] = useState(2);
  const [retries, setRetries] = useState(1);
  const [flowName, setFlowName] = useState("Public browser extraction");
  const [browserInput, setBrowserInput] = useState<Record<string, unknown>>(
    structuredClone(browserDefault),
  );
  const [steps, setSteps] = useState<{ action: string; target: string }[]>([]);
  const [recipeName, setRecipeName] = useState("");
  const [source, setSource] = useState("website-content-crawler");
  const [recipeInput, setRecipeInput] = useState<Record<string, unknown>>({
    url: "https://example.com",
    maxCrawlPages: 1,
  });
  async function request(path: string, method = "GET", body?: unknown) {
    const response = await fetch("/api/enterprise/" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Request failed");
    return result;
  }
  async function load() {
    setData(await request("overview"));
  }
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const result = await request("overview");
        if (active) setData(result);
      } catch (error) {
        if (active)
          setMessage(
            error instanceof Error ? error.message : "Workspace unavailable",
          );
      }
    };
    void refresh();
    const timer = setInterval(refresh, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  async function action(work: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await work();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  async function schedule(
    actorId: string,
    input: Record<string, unknown>,
    name: string,
  ) {
    const response = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        actorId,
        input,
        cron: "0 * * * *",
        timezone: "UTC",
        enabled: false,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    setMessage(
      "Paused hourly schedule created. Review and enable it in Schedules.",
    );
  }
  async function backup() {
    const value = await request("backup");
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "crawlix-workspace-export.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage(
      "Workspace data exported. Account passwords and session tokens are excluded. Schedules are paused in the export.",
    );
  }
  const card = { padding: 20 };
  return (
    <section>
      <h1 style={{ fontSize: 26 }}>Automation Lab</h1>
      <p
        style={{
          color: "var(--text-secondary)",
          lineHeight: 1.8,
          margin: "10px 0 20px",
        }}
      >
        Free local execution with real public data. The server must stay
        running. No paid service or cloud account is activated.
      </p>
      <div
        style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}
      >
        {[
          ["batches", "Batch jobs"],
          ["browser", "Browser extraction"],
          ["recipes", "Actor recipes"],
          ["library", "Local library"],
          ["ops", "Operations"],
        ].map(([key, label]) => (
          <button
            key={key}
            className={"btn " + (section === key ? "btn-white" : "btn-outline")}
            onClick={() => setSection(key)}
          >
            {label}
          </button>
        ))}
        <button className="btn btn-ghost" onClick={() => void action(load)}>
          Refresh
        </button>
      </div>
      {message && (
        <p
          role="status"
          className="card"
          style={{ padding: 14, marginBottom: 16, overflowWrap: "anywhere" }}
        >
          {message}
        </p>
      )}
      {!data ? (
        <p>Loading workspace...</p>
      ) : (
        <>
          {section === "batches" && (
            <>
              <form
                className="card"
                style={{ ...card, display: "grid", gap: 12 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(async () => {
                    await request("jobs", "POST", {
                      name,
                      urls: urls
                        .split(/\r?\n/)
                        .map((url) => url.trim())
                        .filter(Boolean),
                      concurrency,
                      maxRetries: retries,
                    });
                    setMessage(
                      "Batch queued. The background worker starts it automatically.",
                    );
                  });
                }}
              >
                <h2>Collect multiple websites</h2>
                <label>
                  Batch name
                  <input
                    className="input"
                    style={{ width: "100%" }}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Website addresses, one per line
                  <textarea
                    className="input"
                    style={{ width: "100%", minHeight: 100 }}
                    value={urls}
                    onChange={(e) => setUrls(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Parallel requests
                  <input
                    className="input"
                    type="number"
                    min="1"
                    max="4"
                    value={concurrency}
                    onChange={(e) => setConcurrency(Number(e.target.value))}
                  />
                </label>
                <label>
                  Retries per website
                  <input
                    className="input"
                    type="number"
                    min="0"
                    max="2"
                    value={retries}
                    onChange={(e) => setRetries(Number(e.target.value))}
                  />
                </label>
                <p>
                  Up to 100 unique URLs. Progress survives restart; completed
                  pages are retained. Pausing lets current requests finish.
                </p>
                <button className="btn btn-white" disabled={busy || readOnly}>
                  Queue batch
                </button>
              </form>
              {data.cloudJobs.map((job) => (
                <article
                  key={job.id}
                  className="card"
                  style={{ ...card, marginTop: 12 }}
                >
                  <h3>{job.name}</h3>
                  <p style={{ margin: "10px 0" }}>
                    {job.status} · {job.completedCount} succeeded ·{" "}
                    {job.failedCount} failed
                  </p>
                  {job.error && <p role="alert">{job.error}</p>}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {["queued", "running"].includes(job.status) ? (
                      <button
                        className="btn btn-outline"
                        disabled={busy || readOnly}
                        onClick={() =>
                          void action(async () => {
                            await request("jobs/" + job.id, "PATCH", {
                              action: "pause",
                            });
                          })
                        }
                      >
                        Pause batch
                      </button>
                    ) : (
                      ["paused", "failed", "partial"].includes(job.status) && (
                        <button
                          className="btn btn-outline"
                          disabled={busy || readOnly}
                          onClick={() =>
                            void action(async () => {
                              await request("jobs/" + job.id, "PATCH", {
                                action: "resume",
                              });
                            })
                          }
                        >
                          Resume batch
                        </button>
                      )
                    )}
                    {job.datasetId && (
                      <button
                        className="btn btn-white"
                        onClick={() => onOpenDataset(job.datasetId!)}
                      >
                        Open in Storage
                      </button>
                    )}
                    <button
                      className="btn btn-ghost"
                      disabled={busy || readOnly || job.status === "running"}
                      onClick={() =>
                        void action(async () => {
                          await request("jobs/" + job.id, "DELETE");
                        })
                      }
                    >
                      Delete batch
                    </button>
                  </div>
                  <details style={{ marginTop: 12 }}>
                    <summary>Website progress</summary>
                    {job.entries?.map((entry) => (
                      <p
                        key={entry.url}
                        style={{ marginTop: 8, overflowWrap: "anywhere" }}
                      >
                        {entry.url} · {entry.status} · {entry.attempts} attempts{" "}
                        {entry.error || ""}
                      </p>
                    ))}
                  </details>
                </article>
              ))}
            </>
          )}
          {section === "browser" && (
            <>
              <p style={{ marginBottom: 16 }}>
                Chromium:{" "}
                {data.browser.installed
                  ? "Installed and available"
                  : "Not installed; follow the browser setup instructions in README"}
                . Renders JavaScript, waits for elements, scrolls and reads
                selected fields. Only public read requests are allowed; media,
                downloads and login sessions are disabled.
              </p>
              <form
                className="card"
                style={{ ...card, display: "grid", gap: 12 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(async () => {
                    await request("browser-jobs", "POST", {
                      name: flowName,
                      ...browserInput,
                      steps,
                    });
                    setMessage(
                      "Browser flow saved. Select Run flow to collect real data.",
                    );
                  });
                }}
              >
                <label>
                  Flow name
                  <input
                    className="input"
                    value={flowName}
                    onChange={(e) => setFlowName(e.target.value)}
                    required
                  />
                </label>
                <SourceFields value={browserInput} onChange={setBrowserInput} />
                <h3>Optional navigation steps</h3>
                {steps.map((step, index) => (
                  <div
                    key={index}
                    style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
                  >
                    <label>
                      Action
                      <select
                        className="input"
                        value={step.action}
                        onChange={(e) =>
                          setSteps(
                            steps.map((value, i) =>
                              i === index
                                ? { ...value, action: e.target.value }
                                : value,
                            ),
                          )
                        }
                      >
                        <option value="wait">Wait for element</option>
                        <option value="click">Click element</option>
                        <option value="scroll">Scroll page</option>
                      </select>
                    </label>
                    {step.action !== "scroll" && (
                      <label>
                        Element selector
                        <input
                          className="input"
                          value={step.target}
                          onChange={(e) =>
                            setSteps(
                              steps.map((value, i) =>
                                i === index
                                  ? { ...value, target: e.target.value }
                                  : value,
                              ),
                            )
                          }
                        />
                      </label>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() =>
                        setSteps(steps.filter((_, i) => i !== index))
                      }
                    >
                      Remove step
                    </button>
                  </div>
                ))}
                <button
                  className="btn btn-outline"
                  type="button"
                  disabled={steps.length >= 10}
                  onClick={() =>
                    setSteps([...steps, { action: "wait", target: ".quote" }])
                  }
                >
                  Add navigation step
                </button>
                <button className="btn btn-white" disabled={busy || readOnly}>
                  Save browser flow
                </button>
              </form>
              {data.browserJobs.map((flow) => (
                <article
                  key={flow.id}
                  className="card"
                  style={{ ...card, marginTop: 12 }}
                >
                  <h3>{flow.name}</h3>
                  <p style={{ margin: "10px 0", overflowWrap: "anywhere" }}>
                    {flow.url} · {flow.status}
                  </p>
                  {flow.error && <p role="alert">{flow.error}</p>}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      className="btn btn-white"
                      disabled={busy || readOnly || flow.status === "running"}
                      onClick={() =>
                        void action(async () => {
                          const result = await request(
                            "browser-jobs/" + flow.id + "/run",
                            "POST",
                            {},
                          );
                          setMessage(
                            result.dataset.items.length +
                              " real browser records saved.",
                          );
                        })
                      }
                    >
                      Run flow
                    </button>
                    {flow.datasetId && (
                      <button
                        className="btn btn-outline"
                        onClick={() => onOpenDataset(flow.datasetId!)}
                      >
                        Open in Storage
                      </button>
                    )}
                    <button
                      className="btn btn-ghost"
                      disabled={busy || readOnly || flow.status === "running"}
                      onClick={() =>
                        void action(async () => {
                          await request("browser-jobs/" + flow.id, "DELETE");
                        })
                      }
                    >
                      Delete flow
                    </button>
                  </div>
                </article>
              ))}
            </>
          )}
          {section === "recipes" && (
            <form
              className="card"
              style={{ ...card, display: "grid", gap: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                void action(async () => {
                  await request("custom-actors", "POST", {
                    name: recipeName,
                    actorId: source,
                    input: recipeInput,
                  });
                  setMessage(
                    "Runnable recipe saved. Open Local library to run, schedule or list it.",
                  );
                });
              }}
            >
              <h2>Create a reusable Actor recipe</h2>
              <p>
                Save a supported public source and its settings. Recipes execute
                real adapters; arbitrary uploaded code and containers are not
                enabled.
              </p>
              <label>
                Recipe name
                <input
                  className="input"
                  value={recipeName}
                  onChange={(e) => setRecipeName(e.target.value)}
                  required
                />
              </label>
              <label>
                Source
                <select
                  className="input"
                  value={source}
                  onChange={(e) => {
                    setSource(e.target.value);
                    setRecipeInput(
                      structuredClone(
                        sourceOptions.find(
                          (value) => value.id === e.target.value,
                        )!.defaultInput,
                      ),
                    );
                  }}
                >
                  {sourceOptions.map((actor) => (
                    <option key={actor.id} value={actor.id}>
                      {actor.name}
                    </option>
                  ))}
                </select>
              </label>
              <SourceFields value={recipeInput} onChange={setRecipeInput} />
              <button className="btn btn-white" disabled={busy || readOnly}>
                Save recipe
              </button>
            </form>
          )}
          {section === "library" && (
            <>
              <h2>Workspace recipe library</h2>
              <p style={{ margin: "12px 0" }}>
                Listing makes a recipe visible in this local workspace. This
                does not publish it to the internet or a commercial marketplace.
              </p>
              {!data.customActors.length && (
                <p>No recipes saved yet. Create one in Actor recipes.</p>
              )}
              {data.customActors.map((recipe) => (
                <article
                  key={recipe.id}
                  className="card"
                  style={{ ...card, marginTop: 12 }}
                >
                  <h3>{recipe.name}</h3>
                  <p style={{ margin: "10px 0" }}>
                    {recipe.published ? "Listed locally" : "Unlisted"} ·{" "}
                    {recipe.runsCount} successful runs ·{" "}
                    {recipe.lastStatus || "Not run yet"}
                  </p>
                  {recipe.lastError && <p role="alert">{recipe.lastError}</p>}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      className="btn btn-white"
                      disabled={busy || readOnly}
                      onClick={() =>
                        void action(async () => {
                          const result = await request(
                            "custom-actors/" + recipe.id + "/run",
                            "POST",
                            {},
                          );
                          setMessage(
                            result.dataset.items.length +
                              " real recipe records saved.",
                          );
                        })
                      }
                    >
                      Run recipe
                    </button>
                    <button
                      className="btn btn-outline"
                      disabled={busy || readOnly}
                      onClick={() =>
                        void action(async () => {
                          await schedule(
                            "recipe:" + recipe.id,
                            recipe.input,
                            recipe.name + " hourly",
                          );
                        })
                      }
                    >
                      Create paused schedule
                    </button>
                    <button
                      className="btn btn-outline"
                      disabled={busy || readOnly}
                      onClick={() =>
                        void action(async () => {
                          await request("custom-actors/" + recipe.id, "PATCH", {
                            published: !recipe.published,
                          });
                        })
                      }
                    >
                      {recipe.published ? "Unlist recipe" : "List locally"}
                    </button>
                    {recipe.lastDatasetId && (
                      <button
                        className="btn btn-outline"
                        onClick={() => onOpenDataset(recipe.lastDatasetId!)}
                      >
                        Open in Storage
                      </button>
                    )}
                    <button
                      className="btn btn-ghost"
                      disabled={busy || readOnly}
                      onClick={() =>
                        void action(async () => {
                          await request("custom-actors/" + recipe.id, "DELETE");
                        })
                      }
                    >
                      Delete recipe
                    </button>
                  </div>
                </article>
              ))}
            </>
          )}
          {section === "ops" && (
            <>
              <h2>Local operations</h2>
              <p style={{ margin: "12px 0" }}>
                Active batches: {data.ops.worker.activeBatches} · Active HTTP
                requests: {data.ops.worker.activeRequests} / 4
              </p>
              <div className="grid-3">
                {Object.entries(data.ops.usage).map(([key, value]) => (
                  <div key={key} className="card" style={card}>
                    {(
                      {
                        runsCount: "Saved runs",
                        datasetsCount: "Datasets",
                        cloudJobsCount: "Batch jobs",
                        browserJobsCount: "Browser flows",
                        customActorsCount: "Actor recipes",
                      } as Record<string, string>
                    )[key] || key}
                    <strong style={{ display: "block", fontSize: 26 }}>
                      {value}
                    </strong>
                  </div>
                ))}
              </div>
              <button
                className="btn btn-outline"
                style={{ margin: "16px 0" }}
                disabled={busy || readOnly}
                onClick={() => void action(backup)}
              >
                Download workspace export
              </button>
              <p>
                This data export excludes account passwords, sessions and API
                tokens. It is not a full credential backup; automatic restore is
                not implemented.
              </p>
              <h3 style={{ marginTop: 20 }}>Recent job activity</h3>
              {data.ops.logs.map((log) => (
                <p
                  key={log.id}
                  style={{
                    marginTop: 10,
                    fontSize: 13,
                    overflowWrap: "anywhere",
                  }}
                >
                  {new Date(log.timestamp).toLocaleString()} · {log.level} ·{" "}
                  {log.message}
                </p>
              ))}
              <div className="card" style={{ ...card, marginTop: 20 }}>
                <h3>Requires additional infrastructure</h3>
                <p style={{ lineHeight: 1.8, marginTop: 10 }}>
                  Always-on cloud hosting, supplied proxy networks, arbitrary
                  container programs and separate customer workspaces are not
                  enabled. Team roles are enforced in team mode. Free local
                  collection does not activate or bill an external provider.
                </p>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
