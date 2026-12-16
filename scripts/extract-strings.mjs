import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const roots = ["app", "components", "lib", "server/actions"];
const files = [];
function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(tsx?|mts)$/.test(entry.name)) files.push(full);
  }
}
roots.forEach(walk);
const values = new Map();
for (const file of files) {
  const source = readFileSync(file, "utf8");
  const patterns = [/"([^"\n]*[؀-ۿ][^"\n]*)"/g, /'([^'\n]*[؀-ۿ][^'\n]*)'/g, /`([^`]*[؀-ۿ][^`]*)`/g, />([^<>{}\n]*[؀-ۿ][^<>{}\n]*)</g];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      const value = match[1].trim().replace(/^\s+|\s+$/g, "");
      if (value.length > 1 && !value.includes("className") && !value.includes("text-[#")) {
        if (!values.has(value)) values.set(value, file);
      }
    }
  }
}
mkdirSync("artifacts", { recursive: true });
writeFileSync("artifacts/arabic-strings.json", JSON.stringify([...values.entries()].map(([text, file]) => ({ text, file })), null, 2));
console.log(`Extracted ${values.size} strings`);
