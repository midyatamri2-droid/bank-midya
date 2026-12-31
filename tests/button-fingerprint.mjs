import fs from "node:fs";
import { chromium } from "playwright";

const mode = process.argv[2];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173";
await page.goto(baseUrl + "/?button-fingerprint=" + Date.now(), { waitUntil: "domcontentloaded" });
await page.locator("#visitorName").fill("تست");
await page.locator("#entrySubmit").click();
await page.locator("#siteApp").waitFor({ state: "visible" });
const report = await page.evaluate(() => {
  const ids = ["codeSearch","codeWeb","codeReset","partSearch","partWeb","partReset","adminSave","adminClear","vehicleSearchBtn"];
  return ids.map(id => {
    const el = document.getElementById(id);
    if (!el) throw new Error("Missing button #" + id);
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return {
      id, backgroundColor:s.backgroundColor, backgroundImage:s.backgroundImage,
      color:s.color, textFill:s.webkitTextFillColor, appearance:s.webkitAppearance,
      border:s.border, borderRadius:s.borderRadius, fontFamily:s.fontFamily,
      fontSize:s.fontSize, fontWeight:s.fontWeight, boxShadow:s.boxShadow,
      padding:s.padding, width:r.width, height:r.height
    };
  });
});
if (mode === "capture") fs.writeFileSync(process.argv[3], JSON.stringify(report));
else if (mode === "compare") {
  const before=JSON.parse(fs.readFileSync(process.argv[3],"utf8"));
  const after=JSON.parse(fs.readFileSync(process.argv[4],"utf8"));
  if(JSON.stringify(before)!==JSON.stringify(after)){
    for(let i=0;i<Math.max(before.length,after.length);i++){
      if(JSON.stringify(before[i])!==JSON.stringify(after[i])) console.log("BUTTON_STYLE_DIFF",JSON.stringify({before:before[i],after:after[i]}));
    }
    throw new Error("Action button computed styles differ from the published baseline");
  }
  console.log("ACTION_BUTTON_FINGERPRINT_IDENTICAL",JSON.stringify({count:report.length}));
}else throw new Error("Usage: capture <file> | compare <before> <after>");
await browser.close();
