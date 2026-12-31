import fs from "node:fs";
import { chromium } from "playwright";

const mode = process.argv[2];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173";
await page.goto(baseUrl + "/?fingerprint=" + Date.now(), { waitUntil: "domcontentloaded" });
await page.locator("#visitorName").fill("تست");
await page.locator("#entrySubmit").click();
await page.locator("#siteApp").waitFor({ state: "visible" });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(800);
const fingerprint = await page.evaluate(() => {
  const properties = ["display","visibility","position","width","height","color","backgroundColor","backgroundImage","borderTopColor","borderRadius","fontFamily","fontSize","fontWeight","padding","margin","boxShadow","opacity","appearance"];
  const elements = [...document.querySelectorAll("#siteApp *")].map(el => {
    const s = getComputedStyle(el);
    const before = getComputedStyle(el,"::before");
    const after = getComputedStyle(el,"::after");
    return [
      el.tagName, el.id, typeof el.className === "string" ? el.className : "",
      ...properties.map(p => s[p]),
      before.content, before.display, before.color, before.backgroundColor,
      after.content, after.display, after.color, after.backgroundColor
    ];
  });
  return { viewport: [innerWidth,innerHeight], page: [document.documentElement.scrollWidth,document.documentElement.scrollHeight], elements };
});
if (mode === "capture") fs.writeFileSync(process.argv[3], JSON.stringify(fingerprint));
else if (mode === "compare") {
  const before = JSON.parse(fs.readFileSync(process.argv[3],"utf8"));
  const after = JSON.parse(fs.readFileSync(process.argv[4],"utf8"));
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error("Computed style fingerprint changed after CSS cleanup");
  console.log("CSS_VISUAL_FINGERPRINT_IDENTICAL", JSON.stringify({elements:after.elements.length,viewport:after.viewport,page:after.page}));
} else throw new Error("Usage: capture <file> | compare <before> <after>");
await browser.close();
