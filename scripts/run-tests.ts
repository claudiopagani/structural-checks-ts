import { spawn } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";

const repositoryRoot = path.resolve(import.meta.dirname, "..");
const testsRoot = path.join(repositoryRoot, "tests");

type TestSuite = "all" | "canonical" | "legacy-parity";

function parseSuite(arguments_: readonly string[]): TestSuite {
  if (arguments_.length === 0) return "canonical";
  if (arguments_.length !== 2 || arguments_[0] !== "--suite") {
    throw new Error("Usage: run-tests.ts [--suite canonical|legacy-parity|all].");
  }
  const suite = arguments_[1];
  if (suite !== "canonical" && suite !== "legacy-parity" && suite !== "all") {
    throw new Error(`Unsupported test suite: ${String(suite)}.`);
  }
  return suite;
}

// Historical tests predating the -live-parity suffix. Provenance comments and
// serialized schema identifiers also occur in independent TypeScript tests.
const historicalFiles = new Set([
  "application-api-parity.test.ts",
  "baseline-parity.test.ts",
  "concrete-baseline-parity.test.ts",
  "concrete-beam-detailing.test.ts",
  "concrete-beam-member.test.ts",
  "concrete-column-detailing.test.ts",
  "concrete-column-member.test.ts",
  "concrete-isolated-footing.test.ts",
  "concrete-moment-curvature.test.ts",
  "concrete-plate.test.ts",
  "concrete-punching.test.ts",
  "concrete-resistance-baseline-parity.test.ts",
  "concrete-service-stress.test.ts",
  "concrete-shear.test.ts",
  "concrete-torsion.test.ts",
  "concrete-wall.test.ts",
  "domain-math.test.ts",
  "fem-beam-preprocessor.test.ts",
  "fem-frame-2d.test.ts",
  "foundation-beam-analysis.test.ts",
  "geotechnical-axial-pile.test.ts",
  "material-baseline-parity.test.ts",
  "package-subpath-consumers.test.ts",
  "rc-cracked-deflection.test.ts",
  "reinforced-concrete-beam-column-joint.test.ts",
  "reinforced-concrete-foundation-beam.test.ts",
  "reinforced-concrete-plates-documentation-parity.test.ts",
  "reinforced-concrete-strut-and-tie.test.ts",
  "single-beam-analysis.test.ts",
]);

function isLegacyParityTest(fileName: string): boolean {
  return fileName.endsWith("-live-parity.test.ts") || historicalFiles.has(fileName);
}

const suite = parseSuite(process.argv.slice(2));
const testFiles = (await readdir(testsRoot))
  .filter((fileName) => fileName.endsWith(".test.ts"))
  .sort((a, b) => a.localeCompare(b));
const classified = testFiles.map((fileName) => ({
  fileName,
  legacyParity: isLegacyParityTest(fileName),
}));
const selected = classified.filter((item) => {
  if (suite === "all") return true;
  return suite === "legacy-parity" ? item.legacyParity : !item.legacyParity;
});

if (selected.length === 0) {
  throw new Error(`No tests selected for suite ${suite}.`);
}

const canonicalCount = classified.filter((item) => !item.legacyParity).length;
const legacyCount = classified.length - canonicalCount;
console.log(
  `Running ${suite} test suite (${selected.length} selected; ${canonicalCount} canonical, ` +
    `${legacyCount} historical live-parity files).`,
);

const child = spawn(
  process.execPath,
  [
    "--experimental-strip-types",
    "--test",
    ...selected.map((item) => path.join(testsRoot, item.fileName)),
  ],
  { cwd: repositoryRoot, stdio: "inherit" },
);

const exitCode = await new Promise<number>((resolve, reject) => {
  child.once("error", reject);
  child.once("exit", (code, signal) => {
    if (signal !== null) {
      reject(new Error(`Test process terminated by signal ${signal}.`));
      return;
    }
    resolve(code ?? 1);
  });
});

process.exitCode = exitCode;
