const fail = (message, status = 400) =>
  Object.assign(new Error(message), { status });
export const BROWSER_ACTIONS = [
  "click",
  "wait",
  "scroll",
  "fill",
  "select",
  "check",
  "uncheck",
  "press",
  "submit",
  "waitUrl",
  "assertText",
];
export const hasSubmission = (input) =>
  Array.isArray(input?.steps) &&
  input.steps.some((step) => step.action === "submit");
export function endpoint(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw fail("Enter a complete HTTP/HTTPS submission destination.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    !["", "80", "443"].includes(url.port) ||
    raw.includes("*")
  )
    throw fail(
      "Submission destinations must be exact public HTTP/HTTPS URLs without credentials or wildcards.",
    );
  url.hash = "";
  return url.href;
}
export function validateWorkflow(input, selector) {
  if (
    input.steps !== undefined &&
    (!Array.isArray(input.steps) || input.steps.length > 30)
  )
    throw fail("Use at most 30 browser actions.");
  for (const flag of ["allowFormSubmission", "allowScheduledSubmissions"])
    if (input[flag] !== undefined && typeof input[flag] !== "boolean")
      throw fail(`${flag} must be true or false.`);
  if (
    input.allowedSubmissionUrls !== undefined &&
    (!Array.isArray(input.allowedSubmissionUrls) ||
      input.allowedSubmissionUrls.length > 5 ||
      input.allowedSubmissionUrls.some((url) => typeof url !== "string"))
  )
    throw fail("Use at most five exact submission destinations.");
  const allowedSubmissionUrls = [
    ...new Set(
      (input.allowedSubmissionUrls || [])
        .map((value) => value.trim())
        .filter(Boolean)
        .map(endpoint),
    ),
  ];
  const steps = (input.steps || []).map((step, index) => {
    if (!step || !BROWSER_ACTIONS.includes(step.action))
      throw fail(`Unsupported browser action at step ${index + 1}.`);
    const target = selector(step.target || "");
    if (!["scroll", "waitUrl"].includes(step.action) && !target)
      throw fail(`Step ${index + 1} requires an element selector.`);
    const value = step.value ?? "";
    if (typeof value !== "string" || value.length > 10000)
      throw fail("Action values must be text of at most 10,000 characters.");
    if (
      ["select", "waitUrl", "assertText", "press"].includes(step.action) &&
      !value
    )
      throw fail(`Step ${index + 1} requires a value.`);
    if (
      step.action === "press" &&
      ![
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
      ].includes(value)
    )
      throw fail("Choose a supported browser key.");
    if (step.action === "waitUrl") endpoint(value);
    if (
      step.selectBy !== undefined &&
      !["value", "label"].includes(step.selectBy)
    )
      throw fail("Select options by value or label.");
    if (
      step.state !== undefined &&
      !["visible", "hidden", "attached", "detached"].includes(step.state)
    )
      throw fail("Choose a supported element wait state.");
    return {
      action: step.action,
      target,
      value,
      label: String(step.label || "").slice(0, 80),
      ...(step.action === "select"
        ? { selectBy: step.selectBy || "value" }
        : {}),
      ...(step.action === "wait" ? { state: step.state || "visible" } : {}),
    };
  });
  if (
    hasSubmission({ steps }) &&
    (input.allowFormSubmission !== true || !allowedSubmissionUrls.length)
  )
    throw fail(
      "Explicitly enable form submission and add its exact destination before saving or running a submit action.",
    );
  const maximum = Number(input.maxSubmissions ?? 1);
  if (!Number.isInteger(maximum) || maximum < 1 || maximum > 3)
    throw fail("Max submissions must be between 1 and 3.");
  if (steps.filter((step) => step.action === "submit").length > maximum)
    throw fail("The flow has more submit actions than its submission limit.");
  const responseJsonPath = String(input.responseJsonPath || "").trim();
  if (
    responseJsonPath &&
    (responseJsonPath.length > 150 ||
      !responseJsonPath
        .split(".")
        .every(
          (key) =>
            /^[\w-]+$/.test(key) &&
            !["__proto__", "prototype", "constructor"].includes(key),
        ))
  )
    throw fail("Use a simple JSON property path, such as form or data.items.");
  return {
    steps,
    allowedSubmissionUrls,
    allowFormSubmission: input.allowFormSubmission === true,
    allowScheduledSubmissions: input.allowScheduledSubmissions === true,
    maxSubmissions: maximum,
    responseJsonPath,
  };
}
export function permitWrite(config, request, controls) {
  const operation = controls.current;
  return (
    request.method === "POST" &&
    config.allowFormSubmission &&
    operation?.method === "POST" &&
    !operation.used &&
    controls.attempts < config.maxSubmissions &&
    endpoint(request.url) === operation.destination &&
    config.allowedSubmissionUrls.includes(endpoint(request.url)) &&
    request.bytes <= 65536
  );
}
export async function performWorkflow({
  page,
  config,
  controls,
  log,
  progress,
}) {
  const trace = [];
  const submissions = [];
  const publish = () =>
    progress?.({
      trace: structuredClone(trace),
      submissions: structuredClone(submissions),
      submissionAttempts: controls.attempts,
    });
  for (const [index, step] of config.steps.entries()) {
    const entry = {
      step: index + 1,
      action: step.action,
      label: step.label || step.action,
      status: "running",
      startedAt: new Date().toISOString(),
    };
    trace.push(entry);
    publish();
    const started = Date.now();
    try {
      const target = step.target ? page.locator(step.target).first() : null;
      if (step.action === "fill") await target.fill(step.value);
      else if (step.action === "select")
        await target.selectOption({ [step.selectBy]: step.value });
      else if (step.action === "check" || step.action === "uncheck")
        await target.setChecked(step.action === "check");
      else if (step.action === "press") await target.press(step.value);
      else if (step.action === "click") await target.click();
      else if (step.action === "wait")
        await target.waitFor({ state: step.state });
      else if (step.action === "waitUrl")
        await page.waitForURL((url) => url.href === new URL(step.value).href, {
          waitUntil: "domcontentloaded",
        });
      else if (step.action === "assertText") {
        await target.waitFor({ state: "visible" });
        if (!(await target.innerText()).includes(step.value))
          throw fail("The text assertion did not match.", 422);
      } else if (step.action === "scroll") {
        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await page.waitForTimeout(150);
      } else if (step.action === "submit") {
        const form = await target.evaluate((element) => {
          const form =
            element.tagName === "FORM"
              ? element
              : element.form || element.closest("form");
          if (!form) return null;
          const submitter = element.tagName === "FORM" ? null : element;
          return {
            isForm: element.tagName === "FORM",
            method: (submitter?.hasAttribute("formmethod")
              ? submitter.formMethod
              : form.method || "get"
            ).toUpperCase(),
            action: submitter?.hasAttribute("formaction")
              ? submitter.formAction
              : form.action || location.href,
            valid: form.checkValidity(),
          };
        });
        if (!form)
          throw fail("Submit must target a form or its submit button.");
        if (!form.valid)
          throw fail(
            "The form has invalid required fields. Check the preceding fill actions.",
            422,
          );
        const destination = endpoint(form.action);
        if (
          !config.allowFormSubmission ||
          !config.allowedSubmissionUrls.includes(destination) ||
          !["GET", "POST"].includes(form.method)
        )
          throw fail(
            "The form action or method is not in the approved submission settings.",
            403,
          );
        if (controls.attempts >= config.maxSubmissions)
          throw fail("The submission limit was reached.", 409);
        controls.current = {
          destination,
          method: form.method,
          used: false,
          request: null,
        };
        const responsePromise = page.waitForResponse(
          (response) => response.request() === controls.current?.request,
          { timeout: Math.min(20000, config.timeoutMs) },
        );
        const actionPromise = form.isForm
          ? target.evaluate((form) =>
              HTMLFormElement.prototype.requestSubmit.call(form),
            )
          : target.click();
        let response;
        try {
          [response] = await Promise.all([responsePromise, actionPromise]);
          controls.response = response;
          const result = {
            step: index + 1,
            method: form.method,
            url: destination,
            status: response.status(),
          };
          submissions.push(result);
          entry.httpStatus = response.status();
          publish();
          if (response.status() >= 400)
            throw fail(
              `The submission endpoint returned HTTP ${response.status()}. It was not retried.`,
              502,
            );
          if (form.method === "POST" && [307, 308].includes(response.status()))
            throw fail(
              "The endpoint requested a POST replay redirect. It was blocked.",
              502,
            );
          await response.finished();
          if (response.request().isNavigationRequest())
            await page.waitForLoadState("domcontentloaded");
        } finally {
          controls.current = null;
        }
      }
      entry.status = "succeeded";
      entry.durationMs = Date.now() - started;
      log(`Step ${index + 1}: ${step.action} succeeded.`);
      publish();
    } catch (error) {
      entry.status = "failed";
      entry.durationMs = Date.now() - started;
      entry.error = error.status
        ? error.message
        : error.name === "TimeoutError"
          ? "The action timed out. Check its target and page state."
          : "The action failed. Check its selector and value type.";
      publish();
      const message = `Step ${index + 1} (${step.action}) failed: ${entry.error}${controls.attempts ? " A submission request was sent; review the outcome before running again." : ""}`;
      throw Object.assign(fail(message, error.status || 502), {
        browserTrace: trace,
        browserSummary: {
          stepsCompleted: trace.filter((row) => row.status === "succeeded")
            .length,
          submissionAttempts: controls.attempts,
          submissions,
        },
        submissionOccurred: controls.attempts > 0,
      });
    }
  }
  return { trace, submissions };
}
export function jsonRecords(value, propertyPath, maximum) {
  let selected = value;
  for (const key of propertyPath.split(".")) {
    if (
      !selected ||
      typeof selected !== "object" ||
      !Object.hasOwn(selected, key)
    )
      throw fail("The configured JSON response path was not found.", 422);
    selected = selected[key];
  }
  return (Array.isArray(selected) ? selected : [selected])
    .slice(0, maximum)
    .map((row) =>
      row && typeof row === "object" && !Array.isArray(row)
        ? row
        : { value: row },
    );
}
