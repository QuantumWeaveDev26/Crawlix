import { chromium } from "playwright";
import { lookup } from "node:dns/promises";
import { isIP, BlockList } from "node:net";
import fs from "node:fs";

const fail = (message, status = 400) =>
  Object.assign(new Error(message), { status });
const privateNetworks = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["100.64.0.0", 10],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
])
  privateNetworks.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
])
  privateNetworks.addSubnet(address, prefix, "ipv6");
export async function assertPublicBrowserUrl(raw, resolve = lookup) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw fail("Enter a valid public website URL.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    !["", "80", "443"].includes(url.port) ||
    /(^|\.)(localhost|local|internal)$/i.test(host)
  )
    throw fail(
      "Only public HTTP/HTTPS websites on standard ports are supported.",
    );
  const addresses = isIP(host)
    ? [{ address: host }]
    : await resolve(host, { all: true });
  if (
    !addresses.length ||
    addresses.some(
      ({ address }) =>
        /^::ffff:/i.test(address) ||
        privateNetworks.check(address, isIP(address) === 6 ? "ipv6" : "ipv4"),
    )
  )
    throw fail("Private network addresses are not public website sources.");
  return url.href;
}
export function validateBrowserInput(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw fail("Browser settings must be an object.");
  if (typeof input.url !== "string" || !input.url.trim())
    throw fail("Enter a public website URL.");
  const number = (key, fallback, max) => {
    const n = Number(input[key] ?? fallback);
    if (!Number.isInteger(n) || n < 0 || n > max)
      throw fail(`${key} must be an integer from 0 to ${max}.`);
    return n;
  };
  const selector = (value) => {
    if (typeof value !== "string" || value.length > 300)
      throw fail("Selectors must be text of at most 300 characters.");
    return value.trim();
  };
  if (
    input.fields !== undefined &&
    (!Array.isArray(input.fields) || input.fields.length > 20)
  )
    throw fail("Use at most 20 extraction fields.");
  const fields = (input.fields || []).map((field) => {
    if (
      !field ||
      typeof field.name !== "string" ||
      !/^[A-Za-z][\w -]{0,59}$/.test(field.name) ||
      ["url", "source", "fetchedAt", "loadedUrl"].includes(field.name)
    )
      throw fail(
        "Use unique field names starting with a letter; source fields are reserved.",
      );
    const attribute = String(field.attribute || "").trim();
    if (
      attribute &&
      !["href", "src", "content", "title", "alt", "datetime", "value"].includes(
        attribute,
      )
    )
      throw fail("Unsupported extraction attribute.");
    return {
      name: field.name,
      selector: selector(field.selector || ""),
      attribute,
    };
  });
  if (new Set(fields.map((f) => f.name)).size !== fields.length)
    throw fail("Extraction field names must be unique.");
  if (
    input.steps !== undefined &&
    (!Array.isArray(input.steps) || input.steps.length > 10)
  )
    throw fail("Use at most ten browser steps.");
  const steps = (input.steps || []).map((step) => {
    if (!["click", "wait", "scroll"].includes(step?.action))
      throw fail("Browser steps support click, wait or scroll only.");
    const target = selector(step.target || "");
    if (step.action !== "scroll" && !target)
      throw fail("Click and wait steps require an element selector.");
    return { action: step.action, target };
  });
  return {
    url: input.url.trim(),
    waitForSelector: selector(input.waitForSelector || ""),
    recordSelector: selector(input.recordSelector || ""),
    fields,
    steps,
    scrollPages: number("scrollPages", 0, 10),
    maxRecords: Math.max(1, number("maxRecords", 20, 100)),
    timeoutMs: Math.max(1000, number("timeoutMs", 30000, 60000)),
  };
}
let active = 0;
export function browserCapabilities() {
  return {
    installed: fs.existsSync(chromium.executablePath()),
    engine: "Chromium / Playwright",
    activeJobs: active,
    maxConcurrent: 2,
    mediaDownloads: false,
    authenticatedSessions: false,
  };
}
export async function runBrowser(input, log = () => {}) {
  const config = validateBrowserInput(input);
  await assertPublicBrowserUrl(config.url);
  if (!browserCapabilities().installed)
    throw fail(
      "Install the free Chromium runtime with npm run browser:install.",
      503,
    );
  if (active >= 2)
    throw fail("Two browser jobs are already running. Try again shortly.", 429);
  active++;
  let browser, context, timer;
  try {
    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({
      acceptDownloads: false,
      serviceWorkers: "block",
    });
    timer = setTimeout(
      () => void context.close().catch(() => {}),
      config.timeoutMs,
    );
    let requests = 0;
    await context.routeWebSocket("**/*", (socket) => socket.close());
    await context.route("**/*", async (route) => {
      const request = route.request();
      if (
        ++requests > 150 ||
        !["GET", "HEAD"].includes(request.method()) ||
        ["image", "media", "font"].includes(request.resourceType())
      )
        return route.abort();
      try {
        await assertPublicBrowserUrl(request.url());
        await route.continue();
      } catch {
        await route.abort().catch(() => {});
      }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(Math.min(15000, config.timeoutMs));
    page.on("popup", (popup) => void popup.close());
    const response = await page.goto(config.url, {
      waitUntil: "domcontentloaded",
      timeout: config.timeoutMs,
    });
    if (!response || !response.ok())
      throw fail(
        `Website returned HTTP ${response?.status() || "unknown"}.`,
        502,
      );
    if (
      !/text\/html|application\/xhtml\+xml/i.test(
        response.headers()["content-type"] || "",
      )
    )
      throw fail("Browser extraction requires a public HTML page.", 415);
    if (config.waitForSelector)
      await page
        .locator(config.waitForSelector)
        .first()
        .waitFor({ state: "visible" });
    for (const step of config.steps) {
      if (step.action === "click")
        await page.locator(step.target).first().click();
      else if (step.action === "wait")
        await page.locator(step.target).first().waitFor({ state: "visible" });
      else await page.evaluate(() => window.scrollBy(0, window.innerHeight));
      log(`Completed browser ${step.action} step.`);
    }
    for (let i = 0; i < config.scrollPages; i++) {
      await page.evaluate(() => window.scrollBy(0, window.innerHeight));
      await page.waitForTimeout(250);
    }
    await assertPublicBrowserUrl(page.url());
    const rows = await page.evaluate(
      ({ recordSelector, fields, maxRecords }) => {
        const roots = recordSelector
          ? Array.from(document.querySelectorAll(recordSelector)).slice(
              0,
              maxRecords,
            )
          : [document.body];
        return roots.map((root) => {
          if (fields.length)
            return Object.fromEntries(
              fields.map((field) => {
                const element = field.selector
                  ? root.querySelector(field.selector)
                  : root;
                let value = field.attribute
                  ? element?.getAttribute(field.attribute) || ""
                  : element?.textContent?.trim() || "";
                if (["href", "src"].includes(field.attribute) && value) {
                  try {
                    value = new URL(value, location.href).href;
                  } catch {}
                }
                return [field.name, value.slice(0, 50000)];
              }),
            );
          return {
            title: document.title,
            text: (root.innerText || root.textContent || "").slice(0, 200000),
            headings: Array.from(root.querySelectorAll("h1,h2,h3"))
              .slice(0, 100)
              .map((el) => el.textContent.trim()),
            links: Array.from(root.querySelectorAll("a[href]"))
              .slice(0, 200)
              .map((el) => el.href),
          };
        });
      },
      config,
    );
    const fetchedAt = new Date().toISOString();
    const items = rows.map((row) => ({
      ...row,
      url: config.url,
      loadedUrl: page.url(),
      source: "public-playwright",
      fetchedAt,
    }));
    log(`Rendered public page in Chromium; extracted ${items.length} records.`);
    return {
      items,
      provider: "Chromium / Playwright",
      mode: "live-public",
      warnings: items.length
        ? []
        : [
            "No elements matched the record selector. No sample records were substituted.",
          ],
    };
  } catch (error) {
    throw error.status
      ? error
      : fail(`Browser extraction failed: ${error.message.split("\n")[0]}`, 502);
  } finally {
    clearTimeout(timer);
    await context?.close().catch(() => {});
    await browser?.close().catch(() => {});
    active--;
  }
}
