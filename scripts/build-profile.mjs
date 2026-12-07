#!/usr/bin/env node

/**
 * Builds the profile specification and the input for the documentation site.
 *
 * Usage:
 *   node scripts/build-profile.mjs [profile-directory]
 *
 * Steps:
 *   1. overlay-merger.js   base/oeapi/source + <profile>/source  ->  <profile>/generated/
 *   2. redocly bundle      <profile>/generated/spec.yaml         ->  build/<profile>.yaml / .json
 *   3. preprocess_zudoku   build/<profile>.json                  ->  build/<profile>.zudoku.json
 *   3b. extensible enums  show x-oeapi-/x-ooapi-extensible-enum values as allowed values on the site
 *   4. copy                build/<profile>.yaml / .json          ->  public/ (download links on the site)
 *
 * build/<profile>.zudoku.json is what zudoku.config.mjs shows as "API Reference".
 * The bundled .yaml and .json are the downloadable profile specification.
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const profileDir = process.argv[2] ?? "profile-aii";
const buildDir = "build";
const name = profileDir.replace(/\/$/, "").split("/").pop();

function run(cmd, args) {
  console.log(`\n> ${cmd} ${args.join(" ")}`);
  const result = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!existsSync("base/oeapi/source/spec.yaml")) {
  console.error("base/oeapi is empty. Run: git submodule update --init");
  process.exit(1);
}

mkdirSync(buildDir, { recursive: true });

// 1. Merge the profile overlays into a copy of the OEAPI source tree.
run("node", ["overlay-merger.js", profileDir]);

// 2. Bundle the split YAML files into single files.
const generatedSpec = join(profileDir, "generated", "spec.yaml");
const redocly = join("node_modules", ".bin", process.platform === "win32" ? "redocly.cmd" : "redocly");
run(redocly, ["bundle", generatedSpec, "-o", join(buildDir, `${name}.yaml`)]);
run(redocly, ["bundle", generatedSpec, "-o", join(buildDir, `${name}.json`)]);

// 3. Apply the same Zudoku preprocessing as the main OEAPI site.
run("node", ["base/oeapi/preprocess_zudoku.js", join(buildDir, `${name}.json`), join(buildDir, `${name}.zudoku.json`)]);

// 3b. Show extensible enums as allowed values on the site.
//     The OEAPI renamed x-ooapi-extensible-enum to x-oeapi-extensible-enum (release/6.0, December 2026).
//     preprocess_zudoku.js only converts the keyword of its own OEAPI version, so handle both here.
//     Only the site input is changed; the downloadable specification keeps the keyword as written.
const zudokuFile = join(buildDir, `${name}.zudoku.json`);
const zudokuSpec = JSON.parse(readFileSync(zudokuFile, "utf8"));
let converted = 0;
(function convert(node) {
  if (!node || typeof node !== "object") return;
  for (const key of ["x-oeapi-extensible-enum", "x-ooapi-extensible-enum"]) {
    if (key in node) {
      node.enum = node[key];
      delete node[key];
      converted++;
    }
  }
  Object.values(node).forEach(convert);
})(zudokuSpec);
writeFileSync(zudokuFile, JSON.stringify(zudokuSpec, null, 2));
if (converted) console.log(`Converted ${converted} remaining extensible enums for the site`);

// 4. Make the bundled specification downloadable from the site.
mkdirSync("public", { recursive: true });
for (const ext of ["yaml", "json"]) copyFileSync(join(buildDir, `${name}.${ext}`), join("public", `${name}.${ext}`));

console.log(`\nProfile built: ${buildDir}/${name}.yaml, ${buildDir}/${name}.json, ${buildDir}/${name}.zudoku.json`);
