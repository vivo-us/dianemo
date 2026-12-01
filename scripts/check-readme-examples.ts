#!/usr/bin/env node
// Type-checks and runs every ```ts block in the root README and each package's
// README against the built packages, the way a consumer would import them, so
// documentation can't drift from the API. Run after `npm run build`.
//
//   node scripts/check-readme-examples.ts          # check every README
//   node scripts/check-readme-examples.ts --keep   # keep the extracted files
import { execFileSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, ".readme-examples");
const KEEP = process.argv.includes("--keep");

const readmes = [
  path.join(ROOT, "README.md"),
  ...fs
    .readdirSync(path.join(ROOT, "packages"))
    .map((dir) => path.join(ROOT, "packages", dir, "README.md"))
    .filter((file) => fs.existsSync(file)),
];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);

const examples: { name: string; source: string }[] = [];
for (const readme of readmes) {
  const text = fs.readFileSync(readme, "utf8");
  let index = 0;
  for (const match of text.matchAll(/```ts\n([\s\S]*?)```/g)) {
    const name = `${path.relative(ROOT, readme).replace(/[/.]/g, "_")}_${++index}.ts`;
    fs.writeFileSync(path.join(OUT, name), match[1]);
    examples.push({ name, source: path.relative(ROOT, readme) });
  }
}

fs.writeFileSync(
  path.join(OUT, "tsconfig.json"),
  `${JSON.stringify(
    {
      compilerOptions: {
        target: "ES2022",
        lib: ["ES2022"],
        module: "NodeNext",
        moduleResolution: "NodeNext",
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        types: ["node"],
      },
      include: ["*.ts"],
    },
    null,
    2
  )}\n`
);
// Node treats the extracted files as ES modules only inside a "type": "module" package.
fs.writeFileSync(path.join(OUT, "package.json"), '{ "type": "module" }\n');

let failed = false;
function step(what: string, run: () => void) {
  try {
    run();
  } catch (err) {
    const { stdout, stderr } = err as { stdout?: string; stderr?: string };
    process.stdout.write(stdout ?? "");
    process.stderr.write(stderr ?? "");
    console.error(`✗ ${what}`);
    failed = true;
  }
}

console.log(`Checking ${examples.length} README examples…`);
step("a README example does not type-check against the built packages", () =>
  execFileSync(
    path.join(ROOT, "node_modules", ".bin", "tsc"),
    ["-p", path.join(OUT, "tsconfig.json")],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
  )
);
for (const { name, source } of examples) {
  step(`the example ${name} from ${source} throws when run`, () =>
    execFileSync(process.execPath, [path.join(OUT, name)], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
  );
}

if (KEEP) console.log(`Extracted examples kept in ${path.relative(ROOT, OUT)}`);
else fs.rmSync(OUT, { recursive: true, force: true });

if (failed) process.exitCode = 1;
else console.log("✓ Every README example type-checks and runs.");
