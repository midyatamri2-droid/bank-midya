import { chromium, webkit } from "playwright";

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
for (const selector of selectors) {
  const count = await page.locator(selector).count();
  for (let i = 0; i < count; i++) {
    const item = page.locator(selector).nth(i);
    results.push(await item.evaluate(el => {
      const s = getComputedStyle(el);
      return {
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
console.log("BANK_MIDYA_BROWSER_AUDIT", JSON.stringify({ results, errors }, null, 2));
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
await browser.close();
