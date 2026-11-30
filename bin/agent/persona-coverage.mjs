#!/usr/bin/env node
// bin/agent/persona-coverage.mjs - which parts of the tool's surface a persona has touched.
//
// Two sides, both offline. The universe comes from the package's own files: the effect rows
// of guides/eyg-surface.tsv, the tools extensions/eyg-codemode.ts registers, the actions the
// tool accepts. The coverage comes from personas/pass-records.json, which is tracked, so this
// answers on a fresh clone with no transcript on disk - the transcripts themselves are
// gitignored megabytes and only ever needed to (re)build a record.
//
//   node bin/agent/persona-coverage.mjs                          # every record, then the gap
//   node bin/agent/persona-coverage.mjs --gap                    # the gap rows only
//   node bin/agent/persona-coverage.mjs --before 2026-11-30      # passes that started before a date
//   node bin/agent/persona-coverage.mjs --persona 2026-11-30-delegator
//   node bin/agent/persona-coverage.mjs --records <path>         # a different record file
//   node bin/agent/persona-coverage.mjs --transcript <run.jsonl> # tally one transcript instead
//
// An effect counts as performed when a program named `perform Name(` and the guard did not
// answer that effect with a refusal; a call the tool never ran (a parse refusal or a type
// mismatch) asks nothing. That is the honest limit of a transcript: it proves the ask and the
// refusal, not the bytes on disk.

import { pathToFileURL } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parseJsonl, tally } from "./persona-run.mjs";

const PACKAGE_ROOT = join(import.meta.dirname, "..", "..");
const DEFAULT_RECORDS = join(PACKAGE_ROOT, "personas", "pass-records.json");

// The universe, read from the source that defines it rather than a number written here.
function effectNames() {
  return readFileSync(join(PACKAGE_ROOT, "guides", "eyg-surface.tsv"), "utf8")
    .split("\n")
    .filter((row) => row.startsWith("effect\t"))
    .map((row) => row.split("\t")[1]);
}

function registeredTools() {
  const source = readFileSync(join(PACKAGE_ROOT, "extensions", "eyg-codemode.ts"), "utf8");
  // A tool is a `registerTool(defineTool({ name: ... })`. The registry scopes are also named
  // `home`, `package`, `workspace`, so matching every `name:` would count them as tools.
  const names = [...source.matchAll(/registerTool\(defineTool\(\{\s*\n\s*name: "([a-z_]+)"/g)].map((match) => match[1]);
  return [...new Set(names)].sort();
}

function acceptedActions() {
  const source = readFileSync(join(PACKAGE_ROOT, "extensions", "eyg-codemode.ts"), "utf8");
  const row = source.match(/const ACTIONS = \[([^\]]*)\]/);
  return row ? row[1].split(",").map((action) => action.trim().replace(/"/g, "")).filter(Boolean) : [];
}

// A record's surface, read defensively: a record written before the tally recorded a surface
// has no effects at all, and is counted as touching nothing rather than crashing the run.
function surfaceOf(record) {
  return record.surface ?? { effects: [], refused: [], actions: [], tools: [], extern_keeps: 0, subagent_calls: 0, library_calls: 0 };
}

function union(passes, key) {
  const found = new Set();
  for (const pass of passes) for (const item of surfaceOf(pass)[key] ?? []) found.add(item);
  return found;
}

function total(passes, key) {
  return passes.reduce((sum, pass) => sum + (surfaceOf(pass)[key] ?? 0), 0);
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith("--")) continue;
    const name = key.slice(2);
    if (name === "gap") {
      out.gap = true;
      continue;
    }
    out[name] = argv[i + 1];
    i += 1;
  }
  return out;
}

function selectPasses(records, args) {
  return records.filter((record) => {
    if (args.persona && !String(record.persona ?? "").includes(args.persona)) return false;
    if (args.before && String(record.started_at ?? "") >= args.before) return false;
    return true;
  });
}

function printPasses(passes) {
  for (const pass of passes) {
    const surface = surfaceOf(pass);
    console.log(
      `${pass.started_at ?? "unknown"} ${pass.persona ?? "no persona"} :: calls ${pass.calls}, exit ${pass.pi_exit ?? "unknown"}, killed ${pass.killed_at_cap ?? "unknown"}, tools [${surface.tools.join(", ") || "none"}], extern ${surface.extern_keeps}, subagent ${surface.subagent_calls}, effects [${surface.effects.join(", ") || "none"}]`
    );
  }
}

function printGap(passes, universe) {
  const effects = union(passes, "effects");
  const actions = union(passes, "actions");
  const tools = union(passes, "tools");
  const refused = union(passes, "refused");
  console.log(`passes counted: ${passes.length}`);
  console.log(`effects performed: ${effects.size} of ${universe.effects.length} - never performed: ${universe.effects.filter((name) => !effects.has(name)).join(", ") || "none"}`);
  console.log(`effects a guard refused at least once: ${refused.size} - ${[...refused].join(", ") || "none"}`);
  console.log(`actions used: ${actions.size} of ${universe.actions.length} - never used: ${universe.actions.filter((name) => !actions.has(name)).join(", ") || "none"}`);
  console.log(`tools registered: ${tools.size} of ${universe.tools.length} - never used: ${universe.tools.filter((name) => !tools.has(name)).join(", ") || "none"}`);
  console.log(`extern keeps across all passes: ${total(passes, "extern_keeps")}, subagent spawns: ${total(passes, "subagent_calls")}, library calls: ${total(passes, "library_calls")}`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const universe = { effects: effectNames(), actions: acceptedActions(), tools: registeredTools() };
  if (args.transcript) {
    const { calls, surface } = tally(parseJsonl(readFileSync(args.transcript, "utf8")));
    console.log(`transcript: ${args.transcript} calls: ${calls.length}`);
    console.log(`  effects performed: ${surface.effects.join(", ") || "none"}`);
    console.log(`  actions: ${surface.actions.join(", ") || "none"}, tools: ${surface.tools.join(", ") || "none"}`);
    console.log(`  extern keeps: ${surface.extern_keeps}, subagent spawns: ${surface.subagent_calls}`);
    printGap([{ started_at: null, persona: null, calls: calls.length, surface }], universe);
    return;
  }
  const recordsPath = args.records ?? DEFAULT_RECORDS;
  if (!existsSync(recordsPath)) {
    console.log(`persona-coverage: no record file at ${recordsPath}; run bin/agent/persona-run.mjs --record to write one`);
    process.exit(1);
  }
  const records = JSON.parse(readFileSync(recordsPath, "utf8"));
  const passes = selectPasses(Array.isArray(records) ? records : [], args);
  if (!args.gap) printPasses(passes);
  printGap(passes, universe);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

export { effectNames, registeredTools, acceptedActions, selectPasses, printGap };
