#!/usr/bin/env node
// bin/agent/persona-run.mjs - one persona pass, tallied from its own transcript.
//
// A persona pass is a fresh pi session in a scratch project that declares this
// package, given a persona prompt, with `--tools eyg` and no context files. What a
// session says about itself is not evidence: the first pass reported 24 calls in its
// own summary while its transcript holds 32. So the tally here is read from the
// transcript's `tool_execution_start` and `tool_execution_end` rows, never from the
// model's report.
//
//   node bin/agent/persona-run.mjs --persona <persona.md> --project <abs dir> \
//       [--model <name>] [--provider <name>] [--thinking <low|medium|high>] \
//       [--timeout <seconds>] [--out <run.jsonl>] [--record <path>] [--tools eyg,eyg_subagent]   // cap PASS_CAP_S, 18000 s
//   node bin/agent/persona-run.mjs --transcript <run.jsonl> [--record <path>] \
//       [--persona <p> --model <m> --timeout <cap s> --exit <n> --killed true|false]
//   node bin/agent/persona-run.mjs --transcript <after.jsonl> --compare <before.jsonl>
//
// When the persona's directory holds a `policy.eyg`, the pass also gets `EYG_PERSONA`
// naming that directory, so every `eyg` call the session makes runs under the persona's
// policy and not under the project's; a persona without one is prompt-only, and the pass
// runs exactly as it did before the slot existed.
//
// Every pass writes a record beside its transcript (`<transcript>.meta.json`, or the
// path given by --record): the wall it was given, the clock it ran on, the model it was
// given, its exit status and the tally. Transcripts are megabytes of one machine's
// session log and stay untracked; the record is the handful of numbers a claim needs.
//
// The first form starts the session (pi writes the JSONL to stdout, which this script
// parks in `--out`, default `<project>/run.jsonl`) and then tallies it. The second
// form reads a transcript and prints the same tally, so a pass already on disk can be
// re-counted without spending a session.
//
// Offline: the tally reads a file and runs nothing. Starting a pass spawns `pi` by
// argv - no shell - and only when a persona and a project are named.

import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

// Everything this script counts is inside the package: the records it writes are tracked and
// carry no machine's absolute path, and the universe of effects it measures coverage against
// is the surface file the tool prints its reference from. A refusal is only counted for a
// name the package actually names, so `eyg refused: the program was not run` is not an effect
// refusal.
const PACKAGE_ROOT = join(import.meta.dirname, "..", "..");
const EFFECT_NAMES = readFileSync(join(PACKAGE_ROOT, "guides", "eyg-surface.tsv"), "utf8")
  .split("\n")
  .filter((row) => row.startsWith("effect\t"))
  .map((row) => row.split("\t")[1]);

// What each eyg call turned out to be, in the order the checks apply. A call is one
// thing: the first row that matches decides the bucket, so a run whose program both
// mis-shaped an ask and hit the cap is counted once, as the mis-shape.
//
// A call's answer is the tool's status line, then what the program printed, then the
// guard's refusal record if there was one. Only the status line and the record are the
// tool's own words, and the buckets describe the tool, not the program: the first
// version of this tally searched the whole answer and counted a call that printed this
// package's own skill page as a timeout, because that page says "timed out after"
// (measured 2026-11-28 against the archived persona transcripts).
// The wall a pass is allowed, in seconds. Every provider this workspace calls is a model
// server on this machine, so a pass's wall is generation on this box, not a network round
// trip: one one-word reply takes 25.5-57.8 s and the to-do persona that finished spent 6886 s
// of wall on 62 calls whose runs totalled 21270 ms (@measured 2026-11-29 by
// `node bin/agent/persona-run.mjs --persona personas/2026-11-26-todo-mari/persona.md
// --project <scratch> --model strata-server/qwen3.8-flash-next-iq3_xxs --timeout 18000`
// and the record it wrote in `personas/pass-records.json`). A cap under that wall kills the
// pass before it settles, which is what the 2700 s and 5400 s caps did.
const PASS_CAP_S = 18000;

const BUCKETS = [
  ["info action", (text, args) => ["config", "effects", "reference", "list_functions", "describe_function"].includes(args.action)],
  ["parse refusal", (text) => /parsing it answered exit 1/.test(statusLine(text))],
  ["type mismatch", (text) => /error: type mismatch/.test(statusLine(text))],
  ["timeout", (text) => /timed out after/.test(statusLine(text))],
  ["guard refusal", (text) => /refused by policy|denied by policy|the guard refused/.test(toolText(text))],
  ["performed", (text) => /\b(ran|exit \d+) in .* wall\b/.test(statusLine(text))],
];

// The first line of the answer is the tool naming what happened to the call.
function statusLine(text) {
  return text.split("\n")[0] ?? "";
}

// A call that reached the guard ran; a parse refusal or a type mismatch is the tool
// refusing to run the program at all, so an effect named inside it was never asked.
const RAN_BUCKETS = new Set(["performed", "guard refusal", "timeout", "other"]);

// The effects a program asked the guard to perform: `perform Name(`. `perform` is the
// only way a program touches the outside world, so the ask is the whole of what a call
// could have done.
function askedEffects(code) {
  const found = new Set();
  for (const match of String(code ?? "").matchAll(/perform\s+([A-Z][A-Za-z]*)\s*\(/g)) found.add(match[1]);
  return [...found];
}

// A refusal names an effect in its lower_snake form, on its own line: `write_file denied by
// policy: /tmp/x`, `refused: env under <policy>`, `search denied by policy: /abs/root`. Those
// lines are not caught by TOOL_LINE, so the record is the tool's lines plus them.
function refusalLines(text) {
  return toolText(text)
    .split("\n")
    .filter((line) => TOOL_LINE.test(line) || /^[a-z_]+ (denied|refused) by policy/.test(line))
    .join("\n");
}

function refusedEffects(text) {
  const record = refusalLines(text);
  return EFFECT_NAMES.map((name) => snake(name)).filter((name) => new RegExp(`(^|[^a-z_])${name} (denied|refused) by policy|refused: ${name}([^a-z_]|$)`).test(record));
}

// `WriteFile` is `write_file` in the guard's refusal line: an effect's CamelCase name and the
// policy's lower_snake field are the same effect, so the tally has to translate one to the other.
function snake(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

// Effects this call reached the guard for: asked, not answered by a refusal, and a name the
// package's guard actually names - `perform Run(` is a name a model invented, and EYG answers
// it with `unhandled effect`, so counting it as performed would report a call that did nothing.
function performedEffects(code, text, bucket) {
  if (!RAN_BUCKETS.has(bucket)) return [];
  const refused = new Set(refusedEffects(text));
  const named = new Set(EFFECT_NAMES);
  return askedEffects(code).filter((name) => named.has(name) && !refused.has(snake(name)));
}

// Which part of the tool's surface a pass touched: the effects it performed, the actions it
// asked for, the tools it had, and the two codepaths no persona reached before - an
// `extern` keep and an `eyg_subagent` spawn.
function surfaceOf(calls) {
  const effects = new Set();
  const actions = new Set();
  const tools = new Set();
  const refusals = new Set();
  let extern = 0;
  let subagents = 0;
  let libraries = 0;
  for (const call of calls) {
    tools.add(call.tool);
    if (call.tool === "eyg_subagent") subagents += 1;
    if (call.args.extern) extern += 1;
    if (Array.isArray(call.args.libraries) && call.args.libraries.length) libraries += 1;
    if (call.args.action) actions.add(call.args.action);
    for (const effect of call.effects) effects.add(effect);
    for (const effect of call.refused) refusals.add(effect);
  }
  return {
    effects: [...effects].sort(),
    refused: [...refusals].sort(),
    actions: [...actions].sort(),
    tools: [...tools].sort(),
    extern_keeps: extern,
    subagent_calls: subagents,
    library_calls: libraries,
  };
}

// The tool's own lines of an answer. A call that never ran is all tool; a call that ran
// carries the program's text between the status line and the guard's refusal record, and
// a record line starts with one of these.
const TOOL_LINE = /^(the guard refused|refusal: |refused: |child refused: |error: |hint: )/;
function toolText(text) {
  const lines = text.split("\n");
  if (/^eyg refused: /.test(lines[0] ?? "")) return text;
  const kept = [lines[0] ?? ""];
  for (const line of lines.slice(1)) {
    if (TOOL_LINE.test(line)) kept.push(line);
  }
  return kept.join("\n");
}

// The eval fix (commit bd89b95) made the entry end with the program's value, so an eval
// call that prints nothing is now the empty body, not the `[]` the old entry printed.
function evalPrintedNothing(text) {
  if (!/^eyg eval: ran in .* wall$/.test(statusLine(text))) return false;
  const body = text.split("\n").slice(1).join("\n").trim();
  return body === "" || body === "[]";
}

function parseJsonl(text) {
  const rows = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      rows.push(JSON.parse(line));
    } catch (error) {
      rows.push({ type: "unparseable", text: line.slice(0, 200) });
    }
  }
  return rows;
}

function textOf(result) {
  const parts = result?.content ?? [];
  return parts.map((p) => p.text ?? "").join("\n");
}

function classify(text, args) {
  for (const [name, test] of BUCKETS) {
    if (test(text, args)) return name;
  }
  return "other";
}

function tally(rows) {
  const ends = new Map();
  for (const row of rows) {
    if (row.type === "tool_execution_end") ends.set(row.toolCallId, row);
  }
  const calls = [];
  for (const row of rows) {
    if (row.type !== "tool_execution_start") continue;
    const end = ends.get(row.toolCallId);
    const text = end ? textOf(end.result) : "";
    const args = row.args ?? {};
    const bucket = classify(text, args);
    const code = String(args.code ?? "");
    calls.push({
      tool: row.toolName, args, text, bucket,
      asked: askedEffects(code),
      refused: refusedEffects(text),
      effects: performedEffects(code, text, bucket),
    });
  }
  const counts = {};
  for (const call of calls) counts[call.bucket] = (counts[call.bucket] ?? 0) + 1;
  return { calls, counts, surface: surfaceOf(calls) };
}

// The questions a persona pass is run to answer: how often the tool surprised it,
// and what the answer to each surprise looked like.
// The questions a persona pass is run to answer: how often the tool surprised it, and
// what the answer to each surprise looked like. Every test here reads the tool's lines,
// so a program that prints a page of prose is not read as the tool saying it.
const FRICTIONS = [
  ["a call that hit the wall", (text) => /timed out after/.test(statusLine(text))],
  ["a type mismatch sent to the surface file", (text) => /the argument an effect wants is its own row/.test(toolText(text))],
  ["a refusal that reads as a crash", (text) => /error: unhandled effect/.test(toolText(text))],
  ["a path outside the roots", (text) => /(denied by policy:|refused: [a-z_]+ at \/)/.test(toolText(text))],
  ["an eval call that printed nothing", evalPrintedNothing],
  ["a builtin name a model invented", (text) => /builtin undefined|unknown builtin/.test(toolText(text))],
];

// The pass's own clock, read out of the transcript: the `session` row carries the start and
// the cwd, and only the tool rows carry a duration - the CLI timestamps the session row and
// nothing after it, so the wall a pass spent comes from the harness, and what the transcript
// can prove is the sum of the calls' reported wall time (@measured 2026-11-29 by reading the
// five archived persona transcripts: one `timestamp` row each, fifteen `durationMs` rows).
function sessionFacts(rows) {
  const session = rows.find((row) => row.type === "session") ?? {};
  const toolMs = rows.reduce((total, row) => total + (typeof row.durationMs === "number" ? row.durationMs : 0), 0);
  return { sessionId: session.id ?? null, cwd: session.cwd ?? null, startedAt: session.timestamp ?? null, toolMs };
}

// A record is tracked in git, so it must not carry this machine's absolute paths: the audit's
// tracked-file sweep greps every tracked file for `/home/<name>/` and fails on one. A path
// under the package is stored relative to it; anything else is kept as given.
function portablePath(path) {
  if (!path) return null;
  const rel = relative(PACKAGE_ROOT, path);
  if (rel === "") return ".";
  return rel.startsWith("..") ? path : rel;
}

// A pass whose model is not loaded on the provider it was given can answer with an empty
// assistant message, a `stopReason: "error"` row and pi exit 0: the transcript is the only
// place the 404 is visible (test/persona-tally.test.mjs). Counting those rows is what stops a
// pass that never started from reading as a clean one. It is not the whole story - a probe on
// a model the provider does not serve (`pi --print --mode json --no-session --no-context-files
// --model strata/does-not-exist "ok"`, 2026-12-01) ended with exit 0, 0 calls and no assistant
// `message_end` at all, so read `calls: 0` alongside this count.
function providerErrors(rows) {
  return rows.filter((row) => row.type === "message_end" && row.message?.stopReason === "error").length;
}

// A record is the part of a pass that survives as evidence: the wall it was given, the clock
// it ran on, the model it was given, its exit status and the tally.
function passRecord({ transcript, rows, counts, calls, surface, persona, personaPolicy, project, model, provider, thinking, capS, startedAt, endedAt, exit, killed, bytes }) {
  const fromTranscript = sessionFacts(rows);
  return {
    transcript: portablePath(transcript),
    persona: persona ?? null,
    persona_policy: portablePath(personaPolicy),
    project: portablePath(project ?? fromTranscript.cwd ?? null),
    model: model ?? null,
    provider: provider ?? null,
    thinking: thinking ?? null,
    cap_s: capS ?? null,
    started_at: startedAt ?? fromTranscript.startedAt,
    ended_at: endedAt ?? null,
    wall_s: wallOf(startedAt ?? null, endedAt ?? null),
    tool_ms: fromTranscript.toolMs,
    pi_exit: exit ?? null,
    killed_at_cap: killed ?? null,
    transcript_bytes: bytes ?? null,
    session_id: fromTranscript.sessionId,
    calls: calls.length,
    counts,
    surface,
    provider_errors: providerErrors(rows),
  };
}

function wallOf(start, end) {
  if (!start || !end) return null;
  return Math.round((Date.parse(end) - Date.parse(start)) / 1000);
}

// A record file is a JSON array of pass records, keyed by transcript, oldest first, so
// re-tallying a pass updates its row instead of adding a second one. The fields a pass
// can only know at the moment it ends (the cap it was given, its exit, whether the cap
// killed it) are kept when a later re-tally has no way to know them.
function mergeRecord(previous, next) {
  if (!previous) return next;
  const merged = { ...next };
  for (const key of ["cap_s", "pi_exit", "killed_at_cap", "started_at", "model", "provider", "thinking", "persona", "persona_policy", "project", "transcript_bytes", "session_id", "wall_s", "ended_at"]) {
    if (merged[key] == null && previous[key] != null) merged[key] = previous[key];
  }
  return merged;
}

function upsertRecord(filePath, record) {
  let records = [];
  if (existsSync(filePath)) {
    try {
      const parsed = JSON.parse(readFileSync(filePath, "utf8"));
      if (Array.isArray(parsed)) records = parsed;
    } catch (error) {
      console.log(`persona-run: ${filePath} is not a JSON array of records; rewriting it`);
    }
  }
  const key = portablePath(record.transcript);
  const at = records.findIndex((r) => portablePath(r.transcript) === key);
  if (at >= 0) records[at] = mergeRecord(records[at], record);
  else records.push(record);
  records.sort((a, b) => String(a.started_at ?? "").localeCompare(String(b.started_at ?? "")));
  writeFileSync(filePath, JSON.stringify(records, null, 2) + "\n");
  return records.length;
}

function printRecord(record, recordPath) {
  console.log(`pass record: ${recordPath}`);
  console.log(`  started ${record.started_at ?? "unknown"} cap ${record.cap_s ?? "unknown"} s exit ${record.pi_exit ?? "unknown"} ${record.killed_at_cap ? "killed at the cap" : record.killed_at_cap === false ? "finished under the cap" : "status unknown"} model ${record.model ?? "unknown"}`);
  console.log(`  calls ${record.calls} tool time ${record.tool_ms} ms${record.provider_errors ? ` provider errors ${record.provider_errors}` : ""}`);
}

function printSurface(surface) {
  console.log("surface this pass touched:");
  console.log(`  tools: ${surface.tools.join(", ") || "none"}`);
  console.log(`  actions: ${surface.actions.join(", ") || "none"}`);
  console.log(`  effects performed: ${surface.effects.join(", ") || "none"}`);
  console.log(`  effects refused: ${surface.refused.join(", ") || "none"}`);
  console.log(`  extern keeps: ${surface.extern_keeps}, subagent spawns: ${surface.subagent_calls}, library calls: ${surface.library_calls}`);
}

function printTally({ calls, counts }, transcriptPath) {
  console.log(`transcript: ${transcriptPath}`);
  console.log(`calls: ${calls.length}`);
  for (const [name, count] of Object.entries(counts)) {
    console.log(`  ${name}: ${count}`);
  }
  console.log("friction greps (calls whose answer matches):");
  for (const [name, test] of FRICTIONS) {
    const hits = calls.filter((call) => test(call.text));
    console.log(`  ${name}: ${hits.length}`);
    for (const hit of hits) {
      console.log(`    #${calls.indexOf(hit) + 1} ${hit.bucket} :: ${hit.text.replace(/\s+/g, " ").slice(0, 120)}`);
    }
  }
  printSurface(surfaceOf(calls));
  calls.forEach((call, i) => {
    const code = String(call.args.code ?? "").replace(/\s+/g, " ").slice(0, 80);
    console.log(`  #${i + 1} ${call.bucket} action=${call.args.action ?? "run"} :: ${code} :: ${call.text.replace(/\s+/g, " ").slice(0, 120)}`);
  });
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith("--")) continue;
    const name = key.slice(2);
    if (name === "dry-run") {
      out.dryRun = true;
      continue;
    }
    out[name] = argv[i + 1];
    i += 1;
  }
  return out;
}

// The persona directory's `policy.eyg` is the boundary the `EYG_PERSONA` slot binds when a
// launcher names it. A persona without one is prompt-only: EYG_PERSONA stays unset and the
// pass runs under the project's policy chain as it always did - naming a persona directory
// with no policy.eyg would otherwise refuse every call in the pass, because the slot
// refuses an unresolvable value rather than falling through to a wider slot
// (`notes/pi-codemode-persona-launcher-plan.md`).
function personaPolicyPath(persona) {
  const dir = resolve(dirname(persona));
  const policy = join(dir, "policy.eyg");
  return existsSync(policy) ? { dir, policy } : null;
}

// The argv a persona session is started with. A persona gets only the tools named here, so a
// persona meant to reach the spawner has to name `eyg_subagent`: every pass before 2026-11-30
// was run with `--tools eyg` and never saw the tool at all.
function sessionArgv(args) {
  const tools = (args.tools ?? "eyg").split(",").map((tool) => tool.trim()).filter(Boolean);
  const argv = ["--print", "--mode", "json", "--approve", "--no-context-files", "--tools", tools.join(",")];
  if (args.model) argv.push("--model", args.model);
  if (args.provider) argv.push("--provider", args.provider);
  if (args.thinking) argv.push("--thinking", args.thinking);
  return argv;
}

function runPass(args) {
  const persona = args.persona;
  const project = args.project;
  if (!persona || !project) {
    console.log("persona-run: --persona <file> and --project <absolute dir>, or --transcript <run.jsonl> (pass cap: --timeout <seconds>, default " + PASS_CAP_S + " s)");
    process.exit(2);
  }
  if (!project.startsWith("/")) {
    console.log(`persona-run: --project must be absolute: ${project}`);
    process.exit(2);
  }
  const prompt = readFileSync(persona, "utf8");
  const out = args.out ?? join(project, "run.jsonl");
  const argv = sessionArgv(args);
  const boundary = personaPolicyPath(persona);

  if (args.dryRun) {
    console.log(`persona-run: would run pi in ${project} with argv: ${argv.join(" ")} <prompt of ${prompt.length} chars>`);
    console.log(boundary === null
      ? `persona-run: ${resolve(dirname(persona))} holds no policy.eyg; the persona would be prompt-only`
      : `persona-run: the pass would get EYG_PERSONA=${boundary.dir}`);
    console.log(`persona-run: transcript would be written to ${out}`);
    return;
  }

  const cap = Number(args.timeout ?? PASS_CAP_S) * 1000;
  const startedAt = new Date().toISOString();
  console.log(`persona-run: starting a pass in ${project}; transcript to ${out}; cap ${cap / 1000} s`);
  console.log(boundary === null
    ? `persona-run: no policy.eyg beside the persona file; the persona is prompt-only for this pass`
    : `persona-run: EYG_PERSONA=${boundary.dir}; every call runs under the persona's policy`);
  // stdin is "ignore", not the default "pipe": a spawn left with an open pipe stdin makes
  // pi wait for input it never gets, and the pass writes 0 bytes and no stderr (measured
  // 2026-11-28: stdin inherit 47107 bytes, stdin ignore 45256 bytes, stdin pipe 0 bytes).
  let killed = false;
  const spawnEnv = boundary === null ? process.env : { ...process.env, EYG_PERSONA: boundary.dir };
  const child = spawn("pi", [...argv, prompt], { cwd: project, stdio: ["ignore", "pipe", "pipe"], env: spawnEnv });
  // Stream, do not buffer: pi writes the JSONL as it goes, and a pass killed by the cap
  // still leaves a transcript talliable up to the call it reached.
  writeFileSync(out, "");
  const errPath = join(project, "run.err");
  writeFileSync(errPath, "");
  child.stdout.on("data", (c) => appendFileSync(out, c.toString("utf8")));
  child.stderr.on("data", (c) => appendFileSync(errPath, c.toString("utf8")));
  const timer = setTimeout(() => {
    killed = true;
    console.log(`persona-run: the pass passed ${cap / 1000} s; killing it and tallying what it wrote`);
    child.kill();
  }, cap);
  child.on("close", (code) => {
    clearTimeout(timer);
    const text = readFileSync(out, "utf8");
    console.log(`persona-run: pi exit ${code}, ${killed ? "killed at the cap" : "finished under the cap"}, ${text.length} bytes of transcript`);
    const rows = parseJsonl(text);
    const { calls, counts, surface } = tally(rows);
    const record = passRecord({
      transcript: out, rows, calls, counts, surface,
      persona, project, model: args.model, provider: args.provider, thinking: args.thinking,
      capS: cap / 1000, startedAt, endedAt: new Date().toISOString(), exit: code, killed, bytes: text.length,
      personaPolicy: boundary === null ? null : boundary.policy,
    });
    // A --record file is the tracked evidence: a pass updates its own row in the array
    // rather than replacing the file, so re-tallying never loses an earlier pass.
    const recordPath = args.record ?? `${out}.meta.json`;
    if (args.record) upsertRecord(recordPath, record);
    else writeFileSync(recordPath, JSON.stringify(record, null, 2) + "\n");
    printRecord(record, recordPath);
    printTally({ calls, counts }, out);
  });
}

function printDelta(before, after) {
  console.log("delta against the earlier transcript:");
  const keys = new Set([...Object.keys(before.counts), ...Object.keys(after.counts)]);
  console.log(`  calls: ${before.calls.length} -> ${after.calls.length} (${after.calls.length - before.calls.length})`);
  for (const key of keys) {
    const b = before.counts[key] ?? 0;
    const a = after.counts[key] ?? 0;
    console.log(`  ${key}: ${b} -> ${a} (${a - b})`);
  }
  for (const [name, test] of FRICTIONS) {
    const b = before.calls.filter((c) => test(c.text)).length;
    const a = after.calls.filter((c) => test(c.text)).length;
    console.log(`  friction ${name}: ${b} -> ${a} (${a - b})`);
  }
}

export { parseJsonl, tally, classify, statusLine, toolText, evalPrintedNothing, BUCKETS, FRICTIONS, passRecord, personaPolicyPath, sessionFacts, upsertRecord, PASS_CAP_S, askedEffects, refusedEffects, performedEffects, surfaceOf, snake, sessionArgv, providerErrors };

// Importing this file gives the tally; running it as a command starts a pass or reads one.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = parseArgs(process.argv.slice(2));
  if (args.transcript) {
    const text = readFileSync(args.transcript, "utf8");
    const rows = parseJsonl(text);
    const before = tally(rows);
    if (args.record) {
      const tallyBoundary = args.persona ? personaPolicyPath(args.persona) : null;
      const record = passRecord({
        transcript: args.transcript, rows, calls: before.calls, counts: before.counts, surface: before.surface,
        persona: args.persona, project: args.project, model: args.model, provider: args.provider,
        thinking: args.thinking, capS: args.timeout ? Number(args.timeout) : null,
        bytes: text.length, exit: args.exit ? Number(args.exit) : null,
        killed: args.killed === "true" ? true : args.killed === "false" ? false : null,
        personaPolicy: tallyBoundary === null ? null : tallyBoundary.policy,
      });
      const count = upsertRecord(args.record, record);
      printRecord(record, args.record);
      console.log(`persona-run: ${count} pass records in ${args.record}`);
    }
    printTally(before, args.transcript);
    if (args.compare) {
      printDelta(tally(parseJsonl(readFileSync(args.compare, "utf8"))), before);
    }
  } else {
    runPass(args);
  }
}
