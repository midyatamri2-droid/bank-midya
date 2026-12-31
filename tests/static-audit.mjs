import fs from "node:fs";
import postcss from "postcss";

const html = fs.readFileSync("index.html", "utf8");
const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)];
const stylesheetLinks = [...html.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)/gi)];
if (styles.length !== 0) throw new Error("Unexpected embedded stylesheet remains");
if (!stylesheetLinks.some(x => x[1] === "./styles.css")) throw new Error("Dedicated stylesheet link missing");
const css = fs.readFileSync("styles.css", "utf8");
const root = postcss.parse(css, { from: "styles.css" });
const rules = new Map();
let ruleCount = 0, importantCount = 0, duplicateDeclarationCount = 0;
root.walkRules(rule => {
  ruleCount++;
  const contexts = [];
  for (let p = rule.parent; p && p.type !== "root"; p = p.parent) {
    if (p.type === "atrule") contexts.unshift("@" + p.name + " " + p.params);
  }
  const context = contexts.join(" > ");
  for (const selector of rule.selectors) {
    const key = context + " :: " + selector.trim();
    rules.set(key, (rules.get(key) || 0) + 1);
  }
  const seen = new Set();
  rule.walkDecls(decl => {
    if (decl.important) importantCount++;
    if (seen.has(decl.prop)) duplicateDeclarationCount++;
    seen.add(decl.prop);
  });
});
const duplicateSelectors = [...rules.entries()].filter(([, n]) => n > 1).sort((a,b) => b[1]-a[1]);
const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(x => x[1]);
const duplicateIds = [...new Set(ids.filter((id,i)=>ids.indexOf(id)!==i))];
const inlineStyles = (html.match(/\sstyle=["']/g)||[]).length;
const buttons = [...html.matchAll(/<button\b([^>]*)>/gi)].map(x=>x[1]);
const missingButtonTypes = buttons.filter(x => !/\btype=["']/.test(x)).length;
const report = {
  htmlBytes: Buffer.byteLength(html),
  cssBytes: Buffer.byteLength(css),
  cssLines: css.split("\n").length,
  styleBlocks: styles.length,
  stylesheetLinks: stylesheetLinks.length,\n  stylesheetLinks: stylesheetLinks.length,
  cssRules: ruleCount,
  uniqueSelectorContexts: rules.size,
  duplicateSelectors: duplicateSelectors.length,
  mostRepeated: duplicateSelectors.slice(0, 25),
  importantDeclarations: importantCount,
  duplicateDeclarationsWithinRule: duplicateDeclarationCount,
  inlineStyleAttributes: inlineStyles,
  inlineScriptBlocks: (html.match(/<script\b(?![^>]*src=)/gi)||[]).length,
  buttonCount: buttons.length,
  buttonsMissingType: missingButtonTypes,
  duplicateIds
};
console.log("BANK_MIDYA_STATIC_AUDIT", JSON.stringify(report, null, 2));
if (duplicateIds.length) throw new Error("Duplicate HTML ids: " + duplicateIds.join(", "));
if (missingButtonTypes) throw new Error("Buttons missing explicit type: " + missingButtonTypes);
