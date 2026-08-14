import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname.replace(/^\/(?:[A-Za-z]:)/, (value) => value.slice(1));
const dist = join(root, "dist");
const files = [];
async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) await walk(full);
    else { const info = await stat(full); files.push({ path: relative(dist, full).replaceAll("\\", "/"), bytes: info.size }); }
  }
}
await walk(dist);
files.sort((left, right) => right.bytes - left.bytes);
const javascript = files.filter((file) => file.path.endsWith(".js"));
const thresholds = { initialEntryBytes: 330_000, largestJavaScriptBytes: 550_000, totalJavaScriptBytes: 4_000_000 };
const initialEntryBytes = files.find((file) => file.path === "assets/app.js")?.bytes || 0;
const javascriptBytes = javascript.reduce((sum, file) => sum + file.bytes, 0);
const largestJavaScriptBytes = javascript[0]?.bytes || 0;
const checks = {
  initialEntry: initialEntryBytes <= thresholds.initialEntryBytes,
  largestLazyChunk: largestJavaScriptBytes <= thresholds.largestJavaScriptBytes,
  totalJavaScript: javascriptBytes <= thresholds.totalJavaScriptBytes,
};
const report = { generatedAt: new Date().toISOString(), totalBytes: files.reduce((sum, file) => sum + file.bytes, 0), javascriptBytes, initialEntryBytes, largestJavaScriptBytes, thresholds, checks, passed: Object.values(checks).every(Boolean), largestFiles: files.slice(0, 30) };
await mkdir(join(root, "reports"), { recursive: true });
await writeFile(join(root, "reports", "bundle-size.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
if (!report.passed) process.exitCode = 1;
