import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const manifest = JSON.parse(read("package.json")) as { exports: Record<string, unknown> };
const keys = Array.from(
  read("docs/public-api-policy.md").matchAll(/^\|\s*`(\.[^`]*)`\s*\|/gm),
  (match) => match[1],
);
assert.deepEqual(
  keys.sort(),
  Object.keys(manifest.exports).sort(),
  "Update the public API export table",
);

// Include new files during local editing. Use Git spelling even on case-insensitive systems.
const files = execFileSync(
  "git",
  ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
  {
    cwd: root,
    encoding: "utf8",
  },
)
  .split("\0")
  .filter(Boolean);
const targets = new Set<string>();
for (const file of files) {
  targets.add(file);
  for (let dir = path.posix.dirname(file); dir !== "."; dir = path.posix.dirname(dir)) {
    targets.add(dir);
  }
}

const documents = files.filter((file) => file.endsWith(".md") || file === "llms.txt");
const repositoryUrls = [
  "https://github.com/claudiopagani/structural-checks-ts/blob/master/",
  "https://github.com/claudiopagani/structural-checks-ts/tree/master/",
  "https://raw.githubusercontent.com/claudiopagani/structural-checks-ts/master/",
];
let links = 0;
const missing: string[] = [];
for (const file of documents) {
  // Check inline file links only. Skip code examples, anchors and external sites.
  const prose = read(file).replace(/```[\s\S]*?```/g, "");
  for (const [, href] of prose.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (!href) continue;
    const prefix = repositoryUrls.find((url) => href.startsWith(url));
    if (!prefix && /^(?:[a-z]+:|#)/i.test(href)) continue;
    const relative = decodeURIComponent(href.slice(prefix?.length ?? 0).split("#")[0] ?? "");
    const target = path.posix.join(prefix ? "." : path.posix.dirname(file), relative);
    links++;
    if (!targets.has(target) || !existsSync(path.join(root, target)))
      missing.push(file + " -> " + href);
  }
}
assert.equal(missing.length, 0, "Missing documentation targets:\n" + missing.join("\n"));
console.log(
  `Checked ${documents.length} documents, ${links} local links and ${keys.length} export keys.`,
);
