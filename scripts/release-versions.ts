#!/usr/bin/env node
// Prints `<name> <version>` for each released package, in the order nx.json
// lists them (`release.projects`, or each of `release.groups` in turn), so a
// package is published before the packages that depend on it. With
// `--changed-since <ref>`, only the packages whose version differs from the one
// at that git ref.
//
//   node scripts/release-versions.ts
//   node scripts/release-versions.ts --changed-since origin/master
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";

interface NxRelease {
  projects?: string[];
  groups?: Record<string, { projects: string[] | string }>;
}

const ROOT = resolve(import.meta.dirname, "..");

const args = process.argv.slice(2);
const sinceIdx = args.indexOf("--changed-since");
const since = sinceIdx !== -1 ? args[sinceIdx + 1] : undefined;
if (sinceIdx !== -1 && !since) {
  console.error("--changed-since needs a git ref");
  process.exit(1);
}

const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

const manifestPaths = new Map<string, string>();
for (const dir of readdirSync(join(ROOT, "packages"))) {
  const path = join("packages", dir, "package.json");
  try {
    manifestPaths.set(readJson(join(ROOT, path)).name, path);
  } catch {
    // Not a package directory.
  }
}

function versionAt(ref: string, path: string): string | undefined {
  try {
    const manifest = execFileSync("git", ["show", `${ref}:${path}`], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return JSON.parse(manifest).version;
  } catch {
    // The package did not exist at that ref, so any version is a change.
    return undefined;
  }
}

const release: NxRelease = readJson(join(ROOT, "nx.json")).release ?? {};
const projects = release.groups
  ? Object.values(release.groups).flatMap((group) =>
      Array.isArray(group.projects) ? group.projects : [group.projects]
    )
  : (release.projects ?? []);

for (const name of projects) {
  const path = manifestPaths.get(name);
  if (!path) {
    console.error(`nx.json releases "${name}", but no package has that name`);
    process.exit(1);
  }
  const manifest = readJson(join(ROOT, path));
  // A release group can include private packages (a server, its UI) that ship
  // as an image, not to npm.
  if (manifest.private) continue;
  if (since && versionAt(since, path) === manifest.version) continue;
  console.log(`${name} ${manifest.version}`);
}
