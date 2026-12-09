// The persona tally is only evidence if it reads the tool's own words. A pass that
// prints a page of this package's prose is not the tool saying what the page says, so
// the buckets and the friction greps read the status line and the guard's refusal record
// and nothing else. This test is that rule, in one fixture.
import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";

import { parseJsonl, tally, statusLine, toolText, evalPrintedNothing, FRICTIONS, passRecord, personaPolicyPath, sessionFacts, upsertRecord, PASS_CAP_S, askedEffects, refusedEffects, performedEffects, snake, sessionArgv, providerErrors } from "../bin/agent/persona-run.mjs";

const fixture = readFileSync(join(import.meta.dirname, "fixtures", "persona-run.jsonl"), "utf8");
const rows = parseJsonl(fixture);
const { calls, counts } = tally(rows);

function textOf(id) {
  const row = rows.find((r) => r.toolCallId === id && r.type === "tool_execution_end");
  return row.result.content[0].text;
}

test("eleven fixture calls, each in exactly one bucket", () => {
  assert.equal(calls.length, 11);
  assert.deepStrictEqual(counts, {
    "info action": 1,
    performed: 5,
    "parse refusal": 1,
    "type mismatch": 1,
    "guard refusal": 2,
    timeout: 1,
  });
});

test("a call that prints the tool's own wording is not the tool saying it", () => {
  const printedPage = textOf("c2");
  assert.equal(counts.timeout, 1, "the only timeout is the call whose status line says so");
  assert.equal(statusLine(printedPage), "eyg run: ran in 0.49 s wall");
  assert.ok(!toolText(printedPage).includes("timed out after"), "the printed page is not the tool's line");
  assert.ok(!toolText(printedPage).includes("the argument an effect wants is its own row"), "neither is its prose");
});

test("an eval that prints a value is not an eval that printed nothing", () => {
  assert.equal(evalPrintedNothing(textOf("c3")), false);
  assert.equal(evalPrintedNothing(textOf("c4")), true, "the old entry's empty answer is `[]`");
});

test("the guard record is found after the program's output", () => {
  assert.ok(toolText(textOf("c7")).includes("the guard refused 1 effect(s)"));
  assert.ok(!toolText(textOf("c7")).includes("outside write answered"), "the program's own print is not the record");
});

test("a refusal that names no path is not a path outside the roots", () => {
  const envRefusal = textOf("c11");
  const outsideRoots = FRICTIONS.find(([name]) => name === "a path outside the roots")[1];
  assert.equal(outsideRoots(envRefusal), false, "`refused: env under <policy>` names no path");
  assert.equal(outsideRoots(textOf("c7")), true, "`refused: write_file at /tmp/...` does");
});

test("a pass that never started is not a clean pass", () => {
  const rows = parseJsonl([
    JSON.stringify({ type: "session", id: "s", cwd: "/p", timestamp: "2026-11-30T00:00:00.000Z" }),
    JSON.stringify({ type: "message_end", message: { role: "assistant", content: [], stopReason: "error", errorMessage: "404: the model is not loaded" } }),
    JSON.stringify({ type: "agent_settled", aborted: false }),
  ].join("\n"));
  const { calls, counts, surface } = tally(rows);
  assert.equal(calls.length, 0, "no tool call was made");
  const record = passRecord({ transcript: "/p/run.jsonl", rows, calls, counts, surface, exit: 0, killed: false });
  assert.equal(record.provider_errors, 1, "pi exited 0, so the transcript's error row is the only evidence");
  assert.equal(providerErrors(rows), 1);
});

test("the tools a persona session gets are the tools the harness names", () => {
  assert.deepStrictEqual(sessionArgv({}), ["--print", "--mode", "json", "--approve", "--no-context-files", "--tools", "eyg"], "a pass with no --tools still gets only eyg");
  assert.deepStrictEqual(
    sessionArgv({ tools: "eyg, eyg_subagent", model: "strata/qwen3.8-flash-next-iq3_xxs" }),
    ["--print", "--mode", "json", "--approve", "--no-context-files", "--tools", "eyg,eyg_subagent", "--model", "strata/qwen3.8-flash-next-iq3_xxs"],
    "a persona meant to reach the spawner has to name it, and the list is joined for pi",
  );
});

test("an effect is asked, refused or performed, and an invented name is none of them", () => {
  const code = "let a = perform WriteFile({path: \"/work/a\"})\nlet b = perform AppendFile({path: \"/work/log\", contents: !string_to_binary(\"x\")})\nperform Run({command: \"ls\"})";
  assert.deepStrictEqual(askedEffects(code), ["WriteFile", "AppendFile", "Run"], "the program's own perform lines are the whole of what it could do");
  const answer = "eyg run: ran in 0.5 s wall\nlog written\nthe guard refused 1 effect(s) the program did not report: write_file at /work/a\nrefused: write_file at /work/a under /pkg/policies/agent-roots.eyg";
  assert.deepStrictEqual(refusedEffects(answer), ["write_file"], "the record names the effect the guard answered instead of performing");
  assert.deepStrictEqual(performedEffects(code, answer, "performed"), ["AppendFile"], "asked and not refused; Run is a name the guard does not host, so it is not performed");
  assert.deepStrictEqual(performedEffects(code, "eyg refused: the program was not run: parsing it answered exit 1", "parse refusal"), [], "a call the tool never ran asks nothing");
  assert.equal(snake("ReadDirectory"), "read_directory", "the CamelCase effect and the policy's field are the same effect");
});

test("the tally records which part of the surface a pass touched", () => {
  const rows = parseJsonl([
    JSON.stringify({ type: "tool_execution_start", toolCallId: "a", toolName: "eyg", args: { code: "perform AppendFile({path: \"/work/log\", contents: !string_to_binary(\"x\")})", extern: "workspace" } }),
    JSON.stringify({ type: "tool_execution_end", toolCallId: "a", result: { content: [{ text: "eyg run: ran in 0.4 s wall" }] } }),
    JSON.stringify({ type: "tool_execution_start", toolCallId: "b", toolName: "eyg_subagent", args: { task: "read the subtree", max_calls: 3 } }),
    JSON.stringify({ type: "tool_execution_end", toolCallId: "b", result: { content: [{ text: "child made 1 eyg call" }] } }),
  ].join("\n"));
  const { surface } = tally(rows);
  assert.deepStrictEqual(surface.effects, ["AppendFile"]);
  assert.deepStrictEqual(surface.tools, ["eyg", "eyg_subagent"]);
  assert.equal(surface.extern_keeps, 1);
  assert.equal(surface.subagent_calls, 1);
});

test("a call the tool never ran is all the tool's words", () => {
  assert.equal(toolText(textOf("c6")), textOf("c6"));
  assert.equal(statusLine(textOf("c5")), "eyg refused: the program was not run: parsing it answered exit 1, so its effects could not be checked.");
});

// The record is the part of a pass that survives as evidence: the wall it was given, the
// model it ran on, its exit status, how many calls the tally counted. Only the session row
// of a transcript carries a timestamp, so the wall comes from the harness and the transcript
// proves only the sum of the calls' reported durations.
test("a pass record carries the wall, the exit and the call count", () => {
  const record = passRecord({
    transcript: "/scratch/run.jsonl", rows, calls, counts,
    persona: "personas/p/persona.md", model: "qwen3.8-flash-next-iq3_xxs",
    capS: PASS_CAP_S, startedAt: "2026-11-29T00:00:00.000Z", endedAt: "2026-11-29T05:00:00.000Z",
    exit: 143, killed: true, bytes: 1234,
  });
  assert.equal(record.cap_s, PASS_CAP_S, "the cap the harness gave the pass");
  assert.equal(record.wall_s, PASS_CAP_S, "the harness's own clock");
  assert.equal(record.pi_exit, 143);
  assert.equal(record.killed_at_cap, true);
  assert.equal(record.calls, 11, "the count the tally produced, not the model's summary");
  assert.equal(record.tool_ms, sessionFacts(rows).toolMs, "the transcript's own sum of call durations");
  assert.equal(record.started_at, "2026-11-29T00:00:00.000Z");
});

// The policy half of a persona travels with the pass only when the persona has one to
// travel with: EYG_PERSONA names the persona directory, and the slot reads policy.eyg
// from it - a directory without one would refuse every call in the pass, so the script
// leaves the variable unset and the persona stays prompt-only.
test("the persona's policy binds the pass only when the persona directory holds one", () => {
  const dir = mkdtempSync(join(process.env.TMPDIR || "/tmp", "persona-policy-test-"));
  try {
    const personaFile = join(dir, "persona.md");
    writeFileSync(personaFile, "You are a role.\n");
    assert.equal(personaPolicyPath(personaFile), null, "a persona directory with no policy.eyg is prompt-only");
    writeFileSync(join(dir, "policy.eyg"), "// a policy\n{rules}\n");
    const boundary = personaPolicyPath(personaFile);
    assert.deepStrictEqual(boundary, { dir, policy: join(dir, "policy.eyg") }, "the boundary is the directory the slot reads and the module it holds");
    const record = passRecord({ transcript: "/scratch/run.jsonl", rows, calls, counts, persona: personaFile, personaPolicy: boundary.policy });
    assert.equal(record.persona_policy, boundary.policy, "the record names the policy that bound the pass");
    const plain = passRecord({ transcript: "/scratch/run2.jsonl", rows, calls, counts, persona: personaFile });
    assert.equal(plain.persona_policy, null, "a pass with no persona policy records null, not a guess");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("re-tallying a pass updates its row rather than adding a second one", () => {
  const dir = mkdtempSync(join(process.env.TMPDIR || "/tmp", "persona-record-test-"));
  const file = join(dir, "records.json");
  try {
    const first = passRecord({ transcript: "/scratch/a.jsonl", rows, calls, counts, capS: 2700, exit: 143, killed: true, bytes: 1, startedAt: "2026-11-27T00:00:00.000Z" });
    const second = passRecord({ transcript: "/scratch/b.jsonl", rows, calls, counts, capS: 5400, exit: 0, killed: false, bytes: 2, startedAt: "2026-11-26T00:00:00.000Z" });
    assert.equal(upsertRecord(file, first), 1);
    assert.equal(upsertRecord(file, second), 2);
    assert.equal(upsertRecord(file, { ...first, calls: 12 }), 2, "the same transcript is the same pass");
    const written = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(written.length, 2);
    assert.equal(written[0].transcript, "/scratch/b.jsonl", "oldest start first");
    assert.equal(written.find((r) => r.transcript === "/scratch/a.jsonl").calls, 12);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
