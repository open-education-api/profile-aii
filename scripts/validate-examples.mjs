#!/usr/bin/env node

/**
 * Checks the JSON examples on the documentation pages against the profile specification.
 *
 * Usage:
 *   node scripts/validate-examples.mjs [spec] [page ...]
 *   defaults: build/profile-aii.json docs/examples.mdx
 *
 * How it works:
 *   - An example is the first ```json block after a ```http block with a request line,
 *     such as `GET /persons/{id}?consumer=consumer-aii`, within the same section (before the next heading
 *     or request). Text such as a callout may sit in between.
 *   - The request path is matched to an endpoint in the specification, and the example is checked
 *     against the schema of that endpoint's 200 response.
 *   - JSON blocks without a request line (partial snippets) are not checked.
 *
 * Run `npm run build:spec` first, so that the specification is up to date.
 * Exits with code 1 when an example doesn't match, or when its endpoint isn't in the specification.
 */

import { readFileSync, existsSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const [specFile = "build/profile-aii.json", ...pageArgs] = process.argv.slice(2);
const pages = pageArgs.length ? pageArgs : ["docs/examples.mdx"];

if (!existsSync(specFile)) {
  console.error(`${specFile} not found. Run: npm run build:spec`);
  process.exit(1);
}
const spec = JSON.parse(readFileSync(specFile, "utf8"));

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
for (const keyword of ["example", "x-oeapi-extensible-enum", "x-ooapi-extensible-enum"]) ajv.addKeyword(keyword);
ajv.addSchema({ $id: "spec", components: spec.components });

// Turn /persons/{personId} into a regular expression that matches /persons/<anything>.
const endpoints = Object.keys(spec.paths).map((template) => ({
  template,
  pattern: new RegExp("^" + template.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{[^}]+\}/g, "[^/]+") + "$"),
}));

function responseSchema(method, path) {
  const endpoint = endpoints.find((e) => e.pattern.test(path));
  if (!endpoint) return { error: `no endpoint ${method} ${path} in the specification` };
  const operation = spec.paths[endpoint.template][method.toLowerCase()];
  const content = operation?.responses?.["200"]?.content;
  const schema = content && Object.values(content)[0]?.schema;
  if (!schema) return { error: `${method} ${endpoint.template} has no 200 response schema` };
  return { template: endpoint.template, schema };
}

const lineOf = (text, index) => text.slice(0, index).split("\n").length;

let checked = 0;
let failed = 0;

for (const page of pages) {
  const text = readFileSync(page, "utf8");
  // Collect the code blocks in order, with the position of each heading, then pair each
  // request (```http) with the first ```json block after it in the same section.
  const blocks = [...text.matchAll(/```(\w*)[^\n]*\n([\s\S]*?)\n```/g)].map((m) => ({ lang: m[1], body: m[2], index: m.index }));
  const headings = [...text.matchAll(/^#{1,6} /gm)].map((m) => m.index);
  const pairs = [];
  blocks.forEach((block, i) => {
    if (block.lang !== "http") return;
    const request = /^\s*([A-Z]+)\s+(\S+)/.exec(block.body);
    if (!request) return;
    const sectionEnd = Math.min(...headings.filter((h) => h > block.index), Infinity);
    const next = blocks.slice(i + 1).find((b) => b.lang === "json" || b.lang === "http");
    if (next && next.lang === "json" && next.index < sectionEnd) pairs.push({ method: request[1], url: request[2], body: next.body, index: block.index });
  });
  for (const { method, url, body, index } of pairs) {
    const path = url.split("?")[0];
    const where = `${page}:${lineOf(text, index)} ${method} ${path}`;
    checked++;

    let data;
    try {
      data = JSON.parse(body);
    } catch (error) {
      console.log(`✗ ${where}\n    invalid JSON: ${error.message}`);
      failed++;
      continue;
    }

    const { schema, template, error } = responseSchema(method, path);
    if (error) {
      console.log(`✗ ${where}\n    ${error}`);
      failed++;
      continue;
    }

    const validate = ajv.compile({ $ref: `spec${schema.$ref ?? ""}`, ...(schema.$ref ? {} : schema) });
    if (validate(data)) {
      console.log(`✓ ${where}  (${template})`);
    } else {
      failed++;
      console.log(`✗ ${where}  (${template})`);
      // "Object or null" (oneOf with null) and anyOf alternatives produce follow-up errors such as
      // "must be null"; leave those out when there is a more specific error.
      const noise = (e) => ["oneOf", "anyOf"].includes(e.keyword) || (e.keyword === "type" && e.params?.type === "null");
      const specific = validate.errors.filter((e) => !noise(e));
      const errors = specific.length ? specific : validate.errors;
      for (const e of errors.slice(0, 10)) console.log(`    ${e.instancePath || "(root)"} ${e.message}`);
      if (errors.length > 10) console.log(`    … and ${errors.length - 10} more`);
    }
  }
}

console.log(`\n${checked - failed} of ${checked} examples match the profile specification.`);
if (checked === 0) console.log("No examples found: an example needs a ```http request block before its ```json block, in the same section.");
process.exit(failed ? 1 : 0);
