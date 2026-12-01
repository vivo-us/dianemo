#!/usr/bin/env node
// Fails when a production dependency's license is outside the allowlist in the
// VIVO coding standards (section 1.3). Approved exceptions are listed by
// package name in license-exceptions.json.
//
// What ships is read from package-lock.json: every installed package except
// those marked `dev` or `devOptional`, the ones `npm ci --omit=dev` leaves out.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface LockEntry {
  name?: string;
  version?: string;
  license?: string;
  dev?: boolean;
  devOptional?: boolean;
  optional?: boolean;
  link?: boolean;
}

const ROOT = path.resolve(import.meta.dirname, "..");

const ALLOWED = new Set([
  "MIT",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "Apache-2.0",
  "0BSD",
  "BlueOak-1.0.0",
  "CC0-1.0",
  "CC-BY-4.0",
  "Unlicense",
  "Python-2.0",
]);

const { packages: exceptions } = JSON.parse(
  readFileSync(path.join(ROOT, "license-exceptions.json"), "utf8")
) as { packages: string[] };

// An SPDX expression passes when one OR-alternative has only allowed licenses.
function allowed(expression: string) {
  return expression
    .replace(/[()]/g, "")
    .split(/\s+OR\s+/i)
    .some((alternative) =>
      alternative.split(/\s+AND\s+/i).every((id) => ALLOWED.has(id.trim()))
    );
}

function licenseOf(dir: string): string {
  const manifest = JSON.parse(
    readFileSync(path.join(dir, "package.json"), "utf8")
  );
  if (typeof manifest.license === "string") return manifest.license;
  if (manifest.license?.type) return manifest.license.type;
  if (Array.isArray(manifest.licenses)) {
    return manifest.licenses
      .map((l: { type?: string } | string) =>
        typeof l === "string" ? l : l.type
      )
      .join(" OR ");
  }
  return "UNKNOWN";
}

const lock = JSON.parse(
  readFileSync(path.join(ROOT, "package-lock.json"), "utf8")
) as { packages?: Record<string, LockEntry> };

const seen = new Map<string, { name: string; license: string }>();
const missing: string[] = [];
for (const [location, entry] of Object.entries(lock.packages ?? {})) {
  // The root and the workspaces (and their links) are this repository's own
  // code, licensed Apache-2.0; everything else sits under a node_modules/.
  const marker = location.lastIndexOf("node_modules/");
  if (marker === -1 || entry.link) continue;
  if (entry.dev || entry.devOptional) continue;
  const name = entry.name ?? location.slice(marker + "node_modules/".length);
  const dir = path.join(ROOT, location);
  const installed = existsSync(path.join(dir, "package.json"));
  // An optional package for another platform is in the lockfile but not
  // installed; anything else missing means `npm ci` hasn't run.
  if (!installed && !entry.optional) {
    missing.push(location);
    continue;
  }
  const license = installed ? licenseOf(dir) : (entry.license ?? "UNKNOWN");
  const key = `${name}@${entry.version ?? "?"}`;
  if (!seen.has(key)) seen.set(key, { name, license });
}

if (missing.length > 0) {
  for (const location of missing) console.error(`✗ ${location}: not installed`);
  console.error("\nRun npm ci before checking licenses.");
  process.exit(1);
}

const rejected = [...seen.entries()].filter(
  ([, { name, license }]) => !exceptions.includes(name) && !allowed(license)
);

if (rejected.length > 0) {
  for (const [key, { license }] of rejected) {
    console.error(`✗ ${key}: ${license}`);
  }
  console.error(
    "\nThese licenses are outside the allowlist. Replace the dependency, or get a maintainer's approval and add it to license-exceptions.json and NOTICE."
  );
  process.exitCode = 1;
} else {
  console.log(`✓ Production dependencies with allowed licenses: ${seen.size}.`);
}
