import { chromium, webkit } from "playwright";
import { PNG } from "pngjs";

const engine = process.env.BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = [];
page.on("pageerror", e => errors.push(e.message));
const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173";
const response = await page.goto(baseUrl + "/?browser-audit=" + Date.now(), { waitUntil: "domcontentloaded" });
console.log("AUDIT_TARGET", JSON.stringify({ baseUrl, status: response?.status(), finalUrl: page.url(), title: await page.title() }));
await page.locator("#visitorName").fill("تست");
await page.locator("#entrySubmit").click();
await page.locator("#siteApp").waitFor({ state: "visible" });
const selectors = [
  "#searchHub .search-modes > .mode",
  "#searchHub .type-tabs > .type-tab",
  "#searchHub .buttons > #search",
  "#searchHub .buttons > #reset"
];
const results = [];
const samples = [];
for (const selector of selectors) {
  const count = await page.locator(selector).count();
  for (let i = 0; i < count; i++) {
    const item = page.locator(selector).nth(i);
    results.push(await item.evaluate(el => {
      const s = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return { rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        selector: el.id ? "#" + el.id : "." + [...el.classList].join("."),
        text: (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 40),
        backgroundColor: s.backgroundColor,
        backgroundImage: s.backgroundImage,
        color: s.color,
        textFill: s.webkitTextFillColor,
        appearance: s.appearance,
        border: s.borderTopColor
      };
    }));
  }
}
const screenshot = await page.screenshot({ fullPage: true });
const png = PNG.sync.read(screenshot);
for (const item of results) {
  const scale = 2;
  const px = Math.min(png.width - 1, Math.max(0, Math.round((item.rect.x + 10) * scale)));
  const py = Math.min(png.height - 1, Math.max(0, Math.round((item.rect.y + 10) * scale)));
  const offset = (py * png.width + px) * 4;
  samples.push({ selector: item.selector, pixel: [...png.data.slice(offset, offset + 4)] });
}
console.log("BANK_MIDYA_BROWSER_AUDIT", JSON.stringify({ results, samples, errors }, null, 2));
if (results.length !== 10) throw new Error("Expected 10 dimensional search controls, got " + results.length);
const invalid = results.filter(x =>
  ["rgb(255, 255, 255)", "rgb(239, 239, 239)", "rgba(0, 0, 0, 0)"].includes(x.backgroundColor) &&
  x.backgroundImage === "none"
);
if (invalid.length) throw new Error("Native white/transparent controls detected: " + JSON.stringify(invalid));
const required = results.filter(x => x.selector === "#search" || x.selector === "#reset");
if (required.length !== 2 || required.some(x => x.backgroundImage === "none")) {
  throw new Error("Primary search/reset button gradients missing: " + JSON.stringify(required));
}
if (errors.length) throw new Error("Browser JavaScript errors: " + errors.join(" | "));
const whitePixels = samples.filter(x => x.pixel[0] > 245 && x.pixel[1] > 245 && x.pixel[2] > 245);
if (whitePixels.length) throw new Error("Rendered white button pixels detected: " + JSON.stringify(whitePixels));
const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
if (mobileOverflow > 1) throw new Error("Mobile horizontal overflow: " + mobileOverflow);
await page.locator('#searchHub .mode[data-mode="code"]').click();
if (!await page.locator("#codePanel").evaluate(el => el.classList.contains("active"))) throw new Error("Code search mode did not open");
await page.locator('#searchHub .mode[data-mode="part"]').click();
if (!await page.locator("#partPanel").evaluate(el => el.classList.contains("active"))) throw new Error("Part search mode did not open");
await page.locator('#searchHub .mode[data-mode="dimension"]').click();
if (!await page.locator("#dimensionPanel").evaluate(el => el.classList.contains("active"))) throw new Error("Dimension search mode did not reopen");
await page.locator('.type-tab[data-kind="بلبرینگ"]').click();
if (!await page.locator('.type-tab[data-kind="بلبرینگ"]').evaluate(el => el.classList.contains("active"))) throw new Error("Bearing type tab did not activate");
await page.locator("#reset").click();
const cleared = await page.evaluate(() => ["d","D","b"].every(id => document.getElementById(id).value === ""));
if (!cleared) throw new Error("Dimensional reset did not clear all inputs");
await page.locator("#menuToggle").click();
if (!await page.locator("#mainMenu").evaluate(el => el.classList.contains("open"))) throw new Error("Main menu did not open");
await page.locator("#menuToggle").click();
await page.locator("#vehicleToggle").click();
if (!await page.locator("#vehiclePanel").evaluate(el => el.classList.contains("open"))) throw new Error("Vehicle catalog did not open");
await page.locator("#vehicleToggle").click();
await page.setViewportSize({ width: 1440, height: 900 });
const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
if (desktopOverflow > 1) throw new Error("Desktop horizontal overflow: " + desktopOverflow);
await page.setViewportSize({ width: 390, height: 844 });
console.log("BANK_MIDYA_INTERACTION_AUDIT", JSON.stringify({ mobileOverflow, desktopOverflow, modes: "passed", typeTabs: "passed", reset: "passed", menu: "passed", vehicleCatalog: "passed" }));

const diagnostic = await browser.newPage({ viewport: { width: 390, height: 844 } });
const diagnosticResponse = await diagnostic.goto(baseUrl + "/ui-check.html", { waitUntil: "domcontentloaded" });
if (diagnosticResponse?.ok()) {
  await diagnostic.waitForFunction(() => {
    const status = document.querySelector("#status")?.textContent || "";
    return status.includes("بررسی CSS موفق") || status.includes("بررسی کامل نشد");
  }, { timeout: 25000 });
  const diagnosticReport = await diagnostic.evaluate(() => ({
    status: document.querySelector("#status")?.textContent,
    rows: document.querySelectorAll("#results tr").length,
    cache: document.querySelector("#cache")?.textContent,
    worker: document.querySelector("#worker")?.textContent,
    sampleButtons: [...document.querySelectorAll(".sample")].map(el => getComputedStyle(el).backgroundColor)
  }));
  console.log("DEVICE_DIAGNOSTIC", JSON.stringify(diagnosticReport));
  const liveDiagnosticPending = baseUrl.startsWith("https://") && diagnosticReport.sampleButtons.length === 0;
if (!liveDiagnosticPending && (!diagnosticReport.status?.includes("بررسی CSS موفق") || diagnosticReport.rows !== 10 ||
      diagnosticReport.sampleButtons.length !== 2 ||
      diagnosticReport.sampleButtons.some(x => ["rgb(255, 255, 255)", "rgb(239, 239, 239)"].includes(x)))) {
    throw new Error("On-device diagnostic page failed: " + JSON.stringify(diagnosticReport));
  }
} else {
  console.log("DEVICE_DIAGNOSTIC_NOT_DEPLOYED", diagnosticResponse?.status());
}
await browser.close();
