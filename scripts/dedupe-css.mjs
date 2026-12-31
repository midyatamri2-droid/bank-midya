import fs from "node:fs";
import postcss from "postcss";

const file = "index.html";
const html = fs.readFileSync(file, "utf8");
const match = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
if (!match) throw new Error("Embedded stylesheet not found");
const root = postcss.parse(match[1], { from: file });
const groups = new Map();
root.walkRules(rule => {
  const parent = rule.parent;
  if (!groups.has(parent)) groups.set(parent, []);
  groups.get(parent).push(rule);
});
let removed = 0, removedImportant = 0, removedBytes = 0;
for (const rules of groups.values()) {
  const later = new Map();
  for (let i = rules.length - 1; i >= 0; i--) {
    const rule = rules[i];
    const selectors = rule.selectors.map(x => x.trim());
    const declarations = (rule.nodes || []).filter(n => n.type === "decl");
    for (const decl of declarations) {
      const priority = decl.important ? 1 : 0;
      const superseded = selectors.every(selector => {
        const props = later.get(selector);
        return props?.has(decl.prop) && props.get(decl.prop) >= priority;
      });
      if (superseded) {
        removed++;
        if (decl.important) removedImportant++;
        removedBytes += decl.toString().length;
        decl.remove();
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
root.walkRules(rule => {
  if ((rule.nodes || []).every(node => node.type === "comment" || node.type === "raw")) {
    if (!(rule.nodes || []).some(node => node.type === "comment")) rule.remove();
  }
});
let mergedRules = 0;
function mergeAdjacentRules(container) {
  if (!container.nodes) return;
  for (let i = 0; i < container.nodes.length - 1;) {
    const current = container.nodes[i];
    const next = container.nodes[i + 1];
    if (current.type === "rule" && next.type === "rule" && current.selector === next.selector) {
      for (const node of [...(next.nodes || [])]) current.append(node.clone());
      next.remove();
      mergedRules++;
    } else {
      if (current.type === "atrule") mergeAdjacentRules(current);
      i++;
    }
  }
  for (const node of container.nodes) if (node.type === "atrule") mergeAdjacentRules(node);
}
mergeAdjacentRules(root);
const updatedStyle = "<style>" + root.toString() + "</style>";
const updatedHtml = html.replace(match[0], updatedStyle);
if (updatedHtml !== html) fs.writeFileSync(file, updatedHtml);
console.log("BANK_MIDYA_CSS_DEDUPE", JSON.stringify({ removedDeclarations: removed, removedImportantDeclarations: removedImportant, removedBytes, mergedRules, beforeBytes: Buffer.byteLength(html), afterBytes: Buffer.byteLength(updatedHtml) }));
