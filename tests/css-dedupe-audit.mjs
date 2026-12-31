import fs from "node:fs";
import postcss from "postcss";

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<style[^>]*>([\\s\\S]*?)<\\/style>/i);
if (!match) throw new Error("Embedded stylesheet not found");
const root = postcss.parse(match[1], { from: "index.html" });
const groups = new Map();
root.walkRules(rule => {
  const parent = rule.parent;
  if (!groups.has(parent)) groups.set(parent, []);
  groups.get(parent).push(rule);
});
let removable = 0, removableImportant = 0, removableBytes = 0;
const examples = [];
for (const rules of groups.values()) {
  const later = new Map();
  for (let i = rules.length - 1; i >= 0; i--) {
    const rule = rules[i];
    const selectors = rule.selectors.map(x => x.trim());
    const declarations = (rule.nodes || []).filter(n => n.type === "decl");
    for (const decl of declarations) {
      const priority = decl.important ? 1 : 0;
      const isSuperseded = selectors.every(selector => {
        const props = later.get(selector);
        return props?.has(decl.prop) && props.get(decl.prop) >= priority;
      });
      if (isSuperseded) {
        removable++;
        if (decl.important) removableImportant++;
        removableBytes += decl.toString().length;
        if (examples.length < 25) examples.push({ selector: rule.selector, property: decl.prop, value: decl.value, important: decl.important });
      } else {
        for (const selector of selectors) {
          if (!later.has(selector)) later.set(selector, new Map());
          const props = later.get(selector);
          props.set(decl.prop, Math.max(props.get(decl.prop) ?? -1, priority));
        }
      }
    }
  }
}
console.log("BANK_MIDYA_SAFE_CSS_DEDUPE_AUDIT", JSON.stringify({
  candidateDeclarations: removable,
  candidateImportantDeclarations: removableImportant,
  candidateBytes: removableBytes,
  examples
}, null, 2));
