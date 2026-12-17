// OpenNext's traced-file copier recreates pnpm/npm symlinks. Windows requires
// Developer Mode or elevation for symlinkSync, so make the build fall back to a
// real copy only when the OS rejects symlink creation (EPERM). No-op on other platforms.
import fs from "node:fs";
import path from "node:path";

const file = path.join("node_modules", "@opennextjs", "aws", "dist", "build", "copyTracedFiles.js");
if (!fs.existsSync(file)) {
  console.log("[patch-opennext-windows] copyTracedFiles.js not found; skipping");
  process.exit(0);
}
let source = fs.readFileSync(file, "utf8");
if (source.includes("AKARINO_WINDOWS_SYMLINK_FALLBACK")) {
  console.log("[patch-opennext-windows] already patched");
  process.exit(0);
}
const needle = "symlinkSync(symlink, to);";
if (!source.includes(needle)) {
  console.log("[patch-opennext-windows] expected symlinkSync call not found; skipping");
  process.exit(0);
}
const replacement = `/* AKARINO_WINDOWS_SYMLINK_FALLBACK */
            try {
                symlinkSync(symlink, to);
            }
            catch (error) {
                if (error?.code !== "EPERM") throw error;
                const candidates = [
                    path.resolve(path.dirname(to), symlink),
                    path.resolve(symlink),
                ];
                const sourcePath = candidates.find((candidate) => existsSync(candidate));
                if (!sourcePath) throw error;
                mkdirSync(path.dirname(to), { recursive: true });
                const stat = statSync(sourcePath);
                if (stat.isDirectory()) {
                    cpSync(sourcePath, to, { recursive: true });
                }
                else {
                    copyFileSync(sourcePath, to);
                }
            }`;
source = source.replace(needle, replacement);
if (!source.includes("cpSync")) {
  source = source.replace("copyFileSync,", "copyFileSync, cpSync,");
}
if (!source.includes("existsSync")) {
  source = source.replace("mkdirSync,", "mkdirSync, existsSync, statSync,");
}
fs.writeFileSync(file, source);
console.log("[patch-opennext-windows] applied Windows symlink fallback");
