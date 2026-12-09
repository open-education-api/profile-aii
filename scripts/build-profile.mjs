#!/usr/bin/env node

/**
 * Builds the profile specification and the input for the documentation site.
 *
 * Usage:
 *   node scripts/build-profile.mjs [profile-directory]
 *
 * Steps:
 *   1. overlay-merger.js   base/oeapi/source + <profile>/source  ->  <profile>/generated/
 *   2. redocly bundle      <profile>/generated/spec.yaml         ->  build/<profile>.json
 *                          If profile.yaml has `include.tags`, only those endpoints are kept,
 *                          and schemas that are no longer used are removed.
 *   3. tags                keep only the included tags, and the model pages of schemas that remain
 *                          ->  build/<profile>.json and build/<profile>.yaml
 *   4. preprocess_zudoku   build/<profile>.json                  ->  build/<profile>.zudoku.json
 *   4b. extensible enums   show x-oeapi-/x-ooapi-extensible-enum values as allowed values on the site
 *   5. copy                build/<profile>.yaml / .json          ->  public/ (download links on the site)
 *
 * build/<profile>.zudoku.json is what zudoku.config.ts shows as "API Reference".
 * The bundled .yaml and .json are the downloadable profile specification.
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import YAML from "yaml";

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

const profile = YAML.parse(readFileSync(join(profileDir, "profile.yaml"), "utf8"));
const includeTags = profile?.include?.tags ?? null;

// 1. Merge the profile overlays into a copy of the OEAPI source tree.
run("node", ["overlay-merger.js", profileDir]);

// 2. Bundle the split YAML files into one file, keeping only the included endpoints.
const generatedSpec = join(profileDir, "generated", "spec.yaml");
const redocly = join("node_modules", ".bin", process.platform === "win32" ? "redocly.cmd" : "redocly");
const jsonFile = join(buildDir, `${name}.json`);
const yamlFile = join(buildDir, `${name}.yaml`);

if (includeTags) {
  // Redocly resolves `root` relative to the config file, which is written to build/.
  const config = {
    apis: {
      profile: {
        root: join("..", generatedSpec),
        decorators: {
          "filter-in": { property: "tags", value: includeTags, matchStrategy: "any" },
          "remove-unused-components": "on",
        },
      },
    },
  };
  const configFile = join(buildDir, "redocly-profile.yaml");
  writeFileSync(configFile, YAML.stringify(config));
  run(redocly, ["bundle", "profile", "--config", configFile, "-o", jsonFile]);
} else {
  run(redocly, ["bundle", generatedSpec, "-o", jsonFile]);
}

// 3. Keep only the included tags in the tag list and the sidebar groups (x-tagGroups).
//    Model tags (`<SchemaDefinition schemaRef="#/components/schemas/X" />`) are kept when schema X remains.
//    Without this step, the site would show empty pages for every excluded tag.
const spec = JSON.parse(readFileSync(jsonFile, "utf8"));
if (includeTags) {
  const schemas = spec.components?.schemas ?? {};
  const keep = (tag) => {
    if (includeTags.includes(tag.name)) return true;
    const model = /schemaRef="#\/components\/schemas\/([^"]+)"/.exec(tag.description ?? "");
    return Boolean(model && schemas[model[1]]);
  };
  const before = spec.tags?.length ?? 0;
  spec.tags = (spec.tags ?? []).filter(keep);
  const kept = new Set(spec.tags.map((tag) => tag.name));
  if (spec["x-tagGroups"]) {
    spec["x-tagGroups"] = spec["x-tagGroups"]
      .map((group) => ({ ...group, tags: group.tags.filter((tag) => kept.has(tag)) }))
      .filter((group) => group.tags.length > 0);
  }
  const missing = includeTags.filter((tag) => !kept.has(tag));
  if (missing.length) console.warn(`\nWarning: these tags in profile.yaml are not in the specification: ${missing.join(", ")}`);
  console.log(`\nKept ${spec.tags.length} of ${before} tags, ${Object.keys(spec.paths).length} paths, ${Object.keys(schemas).length} schemas`);
}
writeFileSync(jsonFile, JSON.stringify(spec, null, 2));
writeFileSync(yamlFile, YAML.stringify(spec, { lineWidth: 0 }));

// 4. Apply the same Zudoku preprocessing as the main OEAPI site.
run("node", ["base/oeapi/preprocess_zudoku.js", jsonFile, join(buildDir, `${name}.zudoku.json`)]);

// 4b. Show extensible enums as allowed values on the site.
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

// 5. Make the bundled specification downloadable from the site.
mkdirSync("public", { recursive: true });
for (const ext of ["yaml", "json"]) copyFileSync(join(buildDir, `${name}.${ext}`), join("public", `${name}.${ext}`));

console.log(`\nProfile built: ${yamlFile}, ${jsonFile}, ${zudokuFile}`);
