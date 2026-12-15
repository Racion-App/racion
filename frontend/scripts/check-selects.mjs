// В формах используем Select или SuggestInput, чтобы меню выглядело одинаково во всех браузерах.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function check(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) {
      if (item.name !== "images") check(path);
      continue;
    }
    if (!/\.(?:[jt]sx?|html)$/.test(path) || path.endsWith(".min.js")) continue;
    const source = readFileSync(path, "utf8");
    const pattern = /<(?:select|datalist)(?=[\s/>])|\bcreateElement\(\s*["'](?:select|datalist)["']/g;
    for (const match of source.matchAll(pattern)) {
      const line = source.slice(0, match.index).split("\n").length;
      console.error(`${path}:${line} — используй Select или SuggestInput из src/components`);
      process.exitCode = 1;
    }
  }
}

check("src");
check("public");
const templates = "../backend/internal/transport/http/templates";
if (existsSync(templates)) check(templates);
