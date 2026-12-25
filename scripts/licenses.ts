/**
 * Checks that every installed dependency has a licence that fits an MIT project, and writes
 * the notices for the packages whose code or fonts are part of the built editor.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const ALLOWED = new Set([
  "MIT", "MIT-0", "ISC", "0BSD", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0", "BlueOak-1.0.0",
  "CC0-1.0", "CC-BY-4.0", "OFL-1.1", "Python-2.0", "Unlicense", "MPL-2.0",
]);
/** Copyleft or attribution terms are fine for build tools, but not in what is distributed. */
const DISTRIBUTED = new Set(["MIT", "ISC", "0BSD", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0", "OFL-1.1"]);

interface Entry {
  version?: string;
  license?: string;
  dev?: boolean;
  devOptional?: boolean;
}
const root = new URL("../", import.meta.url);
const lock = JSON.parse(readFileSync(new URL("package-lock.json", root), "utf8")) as {
  packages: Record<string, Entry>;
};
const accepts = (allowed: Set<string>, expression = "") => {
  const text = expression.replace(/[()]/g, "");
  return text.includes(" AND ")
    ? text.split(" AND ").every((l) => allowed.has(l))
    : text.split(" OR ").some((l) => allowed.has(l));
};

const problems: string[] = [];
let notices = "Release Reel includes the following third-party software and fonts.\n";
for (const [path, entry] of Object.entries(lock.packages)) {
  if (!path) continue;
  const name = path.replace(/^.*node_modules\//, "");
  const distributed = !entry.dev && !entry.devOptional;
  if (!accepts(distributed ? DISTRIBUTED : ALLOWED, entry.license)) {
    problems.push(`${name}: ${entry.license ?? "no licence"}`);
  }
  if (!distributed) continue;
  const dir = new URL(`${path}/`, root);
  const file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
  if (!file) problems.push(`${name}: no licence file`);
  const text = file ? readFileSync(new URL(file, dir), "utf8").trim() : "";
  notices += `\n${"=".repeat(72)}\n${name} ${entry.version} (${entry.license})\n\n${text}\n`;
}
if (problems.length) {
  console.error(`Licences to review:\n${problems.join("\n")}`);
  process.exit(1);
}
const target = new URL("THIRD-PARTY-NOTICES.txt", root);
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== notices) {
    console.error("THIRD-PARTY-NOTICES.txt is out of date. Run npm run licenses.");
    process.exit(1);
  }
} else writeFileSync(target, notices);
console.log(`${Object.keys(lock.packages).length - 1} packages checked.`);
