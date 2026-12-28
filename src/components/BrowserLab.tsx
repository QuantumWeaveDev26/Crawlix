import { useRef, useState } from "react";
import { apiFetch as fetch } from "../api";
import { useAccess } from "../access";
import { ACTORS } from "../data/catalog";
import { SourceFields } from "./SourceFields";

type Step = {
  action: string;
  target: string;
  value: string;
  label: string;
  selectBy?: string;
  state?: string;
};
type Trace = {
  step: number;
  action: string;
  label: string;
  status: string;
  durationMs?: number;
  error?: string;
  httpStatus?: number;
};
export type BrowserFlow = {
  id: string;
  name: string;
  url: string;
  status: string;
  datasetId?: string;
  error?: string;
  lastTrace?: Trace[];
  lastSummary?: { submissionAttempts: number; stepsCompleted?: number };
  [key: string]: unknown;
};
const actions = [
  ["fill", "Fill field"],
  ["select", "Choose dropdown option"],
  ["check", "Check / choose radio"],
  ["uncheck", "Uncheck"],
  ["click", "Click element"],
  ["press", "Press key"],
  ["submit", "Submit form"],
  ["wait", "Wait for element"],
  ["waitUrl", "Wait for URL"],
  ["assertText", "Assert text"],
  ["scroll", "Scroll page"],
];
const defaults = {
  ...structuredClone(
    ACTORS.find((actor) => actor.id === "browser-crawler")!.defaultInput,
  ),
  timeoutMs: 60000,
  responseJsonPath: "",
  allowFormSubmission: false,
  allowedSubmissionUrls: [],
  allowScheduledSubmissions: false,
  maxSubmissions: 1,
};
function settings(flow: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(defaults).map(([key, value]) => [
      key,
      structuredClone(flow[key] ?? value),
    ]),
  );
}
const formPreset = {
  url: "https://httpbin.org/forms/post",
  waitForSelector: "form",
  recordSelector: "",
  fields: [],
  scrollPages: 0,
  maxRecords: 20,
  timeoutMs: 60000,
  responseJsonPath: "form",
  allowFormSubmission: true,
  allowedSubmissionUrls: ["https://httpbin.org/post"],
  allowScheduledSubmissions: false,
  maxSubmissions: 1,
};
const formSteps: Step[] = [
  {
    action: "fill",
    target: "input[name=custname]",
    value: "Crawlix workflow check",
    label: "Enter test name",
  },
  {
    action: "fill",
    target: "input[name=custemail]",
    value: "workflow@example.test",
    label: "Enter fictional test email",
  },
  {
    action: "check",
    target: "input[value=medium]",
    value: "",
    label: "Choose medium",
  },
  {
    action: "check",
    target: "input[value=cheese]",
    value: "",
    label: "Choose cheese",
  },
  {
    action: "fill",
    target: "textarea",
    value: "Public echo verification only — no order or message.",
    label: "Enter test instructions",
  },
  {
    action: "submit",
    target: "form",
    value: "",
    label: "Submit to public echo endpoint",
  },
  {
    action: "waitUrl",
    target: "",
    value: "https://httpbin.org/post",
    label: "Wait for result page",
  },
  {
    action: "assertText",
    target: "body",
    value: "custname",
    label: "Confirm echoed form fields",
  },
];
export function BrowserLab({
  flows,
  installed,
  onOpenDataset,
  onRefresh,
}: {
  flows: BrowserFlow[];
  installed: boolean;
  onOpenDataset: (id: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const access = useAccess(),
    readOnly = !access.permissions.includes("edit");
  const [input, setInput] = useState<Record<string, unknown>>(
    structuredClone(defaults),
  );
  const [steps, setSteps] = useState<Step[]>([]);
  const [name, setName] = useState("Public browser workflow");
  const [editId, setEditId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const form = useRef<HTMLFormElement>(null);
  async function request(path: string, method: string, body?: unknown) {
    const response = await fetch("/api/" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "Workflow request failed");
    return result;
  }
  async function action(work: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await work();
      await onRefresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Workflow failed");
      await onRefresh().catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  function update(index: number, patch: Partial<Step>) {
    setSteps(
      steps.map((step, i) => (i === index ? { ...step, ...patch } : step)),
    );
  }
  function move(index: number, direction: number) {
    const next = [...steps];
    [next[index], next[index + direction]] = [
      next[index + direction],
      next[index],
    ];
    setSteps(next);
  }
  function load(flow: BrowserFlow) {
    setEditId(flow.id);
    setName(flow.name);
    setInput(settings(flow));
    setSteps(
      structuredClone(
        ((flow.steps as Step[]) || []).map((step) => ({
          ...step,
          value: step.value ?? "",
          label: step.label ?? "",
        })),
      ),
    );
    setMessage("Editing saved workflow. Save changes before running it.");
    form.current?.scrollIntoView({ behavior: "smooth" });
  }
  const core = Object.fromEntries(
    Object.entries(input).filter(
      ([key]) =>
        ![
          "allowFormSubmission",
          "allowedSubmissionUrls",
          "allowScheduledSubmissions",
          "maxSubmissions",
        ].includes(key),
    ),
  );
  return (
    <section>
      <h2>Browser workflows</h2>
      <p style={{ lineHeight: 1.8, margin: "10px 0 18px" }}>
        Chromium: {installed ? "installed" : "runtime not installed"}. Fill
        forms, choose options, submit to exact destinations, wait for results
        and extract real data. Every run uses a fresh browser session.
      </p>
      {message && (
        <p
          role="status"
          className="card"
          style={{ padding: 14, marginBottom: 14, overflowWrap: "anywhere" }}
        >
          {message}
        </p>
      )}
      <div
        style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}
      >
        <button
          className="btn btn-outline"
          disabled={busy || readOnly}
          onClick={() => {
            setInput(structuredClone(defaults));
            setSteps([]);
            setName("JavaScript page extraction");
            setEditId(null);
          }}
        >
          Load JavaScript extraction
        </button>
        <button
          className="btn btn-outline"
          disabled={busy || readOnly}
          onClick={() => {
            setInput(structuredClone(formPreset));
            setSteps(structuredClone(formSteps));
            setName("Live form echo verification");
            setEditId(null);
            setMessage(
              "This public echo form returns entered test values. It does not create an order or send email. Review the destinations and actions before running.",
            );
          }}
        >
          Load live form test
        </button>
      </div>
      <form
        ref={form}
        className="card"
        style={{ padding: 20, display: "grid", gap: 16 }}
        onSubmit={(event) => {
          event.preventDefault();
          void action(async () => {
            const saved = await request(
              "enterprise/browser-jobs" + (editId ? "/" + editId : ""),
              editId ? "PATCH" : "POST",
              { name, ...input, steps },
            );
            setEditId(saved.id);
            setMessage(
              "Workflow saved. Run it explicitly from its card below.",
            );
          });
        }}
      >
        <h3>{editId ? "Edit browser workflow" : "Create browser workflow"}</h3>
        <label>
          Workflow name
          <input
            className="input"
            style={{ width: "100%" }}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>
        <SourceFields
          value={core}
          onChange={(value) => setInput({ ...input, ...value })}
        />
        <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
          Record selector and Fields control page extraction. JSON response path
          selects returned data such as form or data.items. Leave it blank for
          page text. Action values are saved with the workflow and visible to
          workspace readers.
        </p>
        <h3>Actions ({steps.length}/30)</h3>
        {steps.map((step, index) => (
          <fieldset
            key={index}
            style={{
              border: "1px solid var(--border)",
              borderRadius: 10,
              padding: 14,
              minWidth: 0,
              display: "grid",
              gap: 12,
            }}
          >
            <legend>Step {index + 1}</legend>
            <div className="grid-2">
              <label>
                Action {index + 1}
                <select
                  className="input"
                  style={{ width: "100%" }}
                  value={step.action}
                  onChange={(event) =>
                    update(index, {
                      action: event.target.value,
                      ...(event.target.value === "press"
                        ? { value: "Tab" }
                        : {}),
                    })
                  }
                >
                  {actions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Step label {index + 1}
                <input
                  className="input"
                  style={{ width: "100%" }}
                  value={step.label}
                  onChange={(event) =>
                    update(index, { label: event.target.value })
                  }
                />
              </label>
            </div>
            {!["scroll", "waitUrl"].includes(step.action) && (
              <label>
                Element selector {index + 1}
                <input
                  className="input"
                  style={{ width: "100%" }}
                  value={step.target}
                  onChange={(event) =>
                    update(index, { target: event.target.value })
                  }
                />
              </label>
            )}
            {["fill", "select", "assertText", "waitUrl"].includes(
              step.action,
            ) && (
              <label>
                {step.action === "waitUrl"
                  ? "Expected URL"
                  : step.action === "assertText"
                    ? "Expected text"
                    : "Value"}{" "}
                {index + 1}
                <textarea
                  className="input"
                  style={{ width: "100%", minHeight: 60 }}
                  value={step.value}
                  onChange={(event) =>
                    update(index, { value: event.target.value })
                  }
                />
              </label>
            )}
            {step.action === "press" && (
              <label>
                Key {index + 1}
                <select
                  className="input"
                  value={step.value || "Tab"}
                  onChange={(event) =>
                    update(index, { value: event.target.value })
                  }
                >
                  {[
                    "Tab",
                    "Enter",
                    "Escape",
                    "ArrowDown",
                    "ArrowUp",
                    "ArrowLeft",
                    "ArrowRight",
                    "Home",
                    "End",
                    "Control+A",
                    "Meta+A",
                  ].map((key) => (
                    <option key={key}>{key}</option>
                  ))}
                </select>
              </label>
            )}
            {step.action === "select" && (
              <label>
                Select by {index + 1}
                <select
                  className="input"
                  value={step.selectBy || "value"}
                  onChange={(event) =>
                    update(index, { selectBy: event.target.value })
                  }
                >
                  <option value="value">Option value</option>
                  <option value="label">Visible label</option>
                </select>
              </label>
            )}
            {step.action === "wait" && (
              <label>
                Wait state {index + 1}
                <select
                  className="input"
                  value={step.state || "visible"}
                  onChange={(event) =>
                    update(index, { state: event.target.value })
                  }
                >
                  {["visible", "hidden", "attached", "detached"].map(
                    (state) => (
                      <option key={state}>{state}</option>
                    ),
                  )}
                </select>
              </label>
            )}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button
                className="btn btn-outline btn-sm"
                type="button"
                disabled={index === 0 || busy || readOnly}
                onClick={() => move(index, -1)}
              >
                Move step {index + 1} up
              </button>
              <button
                className="btn btn-outline btn-sm"
                type="button"
                disabled={index === steps.length - 1 || busy || readOnly}
                onClick={() => move(index, 1)}
              >
                Move step {index + 1} down
              </button>
              <button
                className="btn btn-outline btn-sm"
                type="button"
                disabled={steps.length >= 30 || busy || readOnly}
                onClick={() =>
                  setSteps([
                    ...steps.slice(0, index + 1),
                    structuredClone(step),
                    ...steps.slice(index + 1),
                  ])
                }
              >
                Duplicate step {index + 1}
              </button>
              <button
                className="btn btn-ghost btn-sm"
                type="button"
                disabled={busy || readOnly}
                onClick={() => setSteps(steps.filter((_, i) => i !== index))}
              >
                Remove step {index + 1}
              </button>
            </div>
          </fieldset>
        ))}
        <button
          className="btn btn-outline"
          type="button"
          disabled={steps.length >= 30 || busy || readOnly}
          onClick={() =>
            setSteps([
              ...steps,
              { action: "fill", target: "", value: "", label: "" },
            ])
          }
        >
          Add action
        </button>
        <fieldset
          style={{
            padding: 16,
            border: "1px solid var(--border)",
            borderRadius: 10,
            minWidth: 0,
            display: "grid",
            gap: 12,
          }}
        >
          <legend>Submission controls</legend>
          <label style={{ display: "flex", gap: 8 }}>
            <input
              type="checkbox"
              checked={input.allowFormSubmission === true}
              onChange={(event) =>
                setInput({
                  ...input,
                  allowFormSubmission: event.target.checked,
                })
              }
            />
            Allow form submission
          </label>
          <label>
            Allowed submission destinations, one per line
            <textarea
              className="input"
              style={{ width: "100%", minHeight: 75 }}
              value={(input.allowedSubmissionUrls as string[]).join("\n")}
              onChange={(event) =>
                setInput({
                  ...input,
                  allowedSubmissionUrls: event.target.value.split(/\r?\n/),
                })
              }
            />
          </label>
          <label>
            Maximum submissions per run
            <input
              className="input"
              type="number"
              min="1"
              max="3"
              value={Number(input.maxSubmissions)}
              onChange={(event) =>
                setInput({
                  ...input,
                  maxSubmissions: Number(event.target.value),
                })
              }
            />
          </label>
          <label style={{ display: "flex", gap: 8 }}>
            <input
              type="checkbox"
              checked={input.allowScheduledSubmissions === true}
              onChange={(event) =>
                setInput({
                  ...input,
                  allowScheduledSubmissions: event.target.checked,
                })
              }
            />
            Allow this submission workflow to run through schedules
          </label>
          <p style={{ fontSize: 13, lineHeight: 1.7 }}>
            Only an explicit Submit action can send an approved POST request.
            Submission requests are not retried automatically. Submission
            schedules pause after a server restart so the last outcome can be
            reviewed.
          </p>
        </fieldset>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            className="btn btn-white"
            disabled={busy || readOnly}
            type="submit"
          >
            {editId ? "Save workflow changes" : "Save browser workflow"}
          </button>
          {editId && (
            <button
              className="btn btn-outline"
              type="button"
              onClick={() => {
                setEditId(null);
                setInput(structuredClone(defaults));
                setSteps([]);
                setMessage("Edit cancelled. The saved workflow is unchanged.");
              }}
            >
              Cancel edit
            </button>
          )}
        </div>
      </form>
      <h3 style={{ margin: "22px 0 12px" }}>
        Saved workflows ({flows.length})
      </h3>
      {flows.map((flow) => (
        <article
          key={flow.id}
          className="card"
          style={{ padding: 20, marginTop: 12 }}
        >
          <h3>{flow.name}</h3>
          <p style={{ margin: "10px 0", overflowWrap: "anywhere" }}>
            {flow.url} · {flow.status} ·{" "}
            {((flow.steps as unknown[]) || []).length} actions
          </p>
          {flow.error && (
            <p role="alert" style={{ marginBottom: 12 }}>
              {flow.error}
            </p>
          )}
          {flow.lastSummary && (
            <p style={{ fontSize: 13, marginBottom: 12 }}>
              {flow.lastTrace?.filter((step) => step.status === "succeeded")
                .length || 0}{" "}
              actions completed · {flow.lastSummary.submissionAttempts}{" "}
              submission requests
            </p>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              className="btn btn-white"
              disabled={busy || readOnly || flow.status === "running"}
              onClick={() =>
                void action(async () => {
                  const result = await request(
                    "enterprise/browser-jobs/" + flow.id + "/run",
                    "POST",
                    {},
                  );
                  setMessage(
                    result.dataset.items.length +
                      " real records saved. Review action results and Open in Storage below.",
                  );
                })
              }
            >
              Run workflow
            </button>
            <button
              className="btn btn-outline"
              disabled={busy || readOnly || flow.status === "running"}
              onClick={() => load(flow)}
            >
              Edit workflow
            </button>
            <button
              className="btn btn-outline"
              disabled={busy || readOnly}
              onClick={() =>
                void action(async () => {
                  await request(
                    "enterprise/browser-jobs/" + flow.id + "/duplicate",
                    "POST",
                    {},
                  );
                  setMessage("Workflow duplicated without running it.");
                })
              }
            >
              Duplicate workflow
            </button>
            <button
              className="btn btn-outline"
              disabled={busy || readOnly}
              onClick={() =>
                void action(async () => {
                  await request("schedules", "POST", {
                    name: flow.name + " hourly",
                    actorId: "browser-crawler",
                    input: { ...settings(flow), steps: flow.steps || [] },
                    cron: "0 * * * *",
                    timezone: "UTC",
                    enabled: false,
                  });
                  setMessage(
                    "Paused hourly schedule created. Review its input before enabling it.",
                  );
                })
              }
            >
              Create paused schedule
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
                  await request("enterprise/browser-jobs/" + flow.id, "DELETE");
                })
              }
            >
              Delete workflow
            </button>
          </div>
          {!!flow.lastTrace?.length && (
            <details
              style={{ marginTop: 14 }}
              open={flow.status === "running" || flow.status === "failed"}
            >
              <summary>Action results ({flow.lastTrace.length})</summary>
              <ol style={{ paddingLeft: 22, marginTop: 10 }}>
                {flow.lastTrace.map((step) => (
                  <li
                    key={step.step}
                    style={{ marginTop: 8, overflowWrap: "anywhere" }}
                  >
                    <strong>{step.label}</strong> · {step.status}
                    {step.durationMs !== undefined
                      ? " · " + step.durationMs + " ms"
                      : ""}
                    {step.httpStatus ? " · HTTP " + step.httpStatus : ""}
                    {step.error && <p>{step.error}</p>}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </article>
      ))}
    </section>
  );
}
