// The persona tally is only evidence if it reads the tool's own words. A pass that
// prints a page of this package's prose is not the tool saying what the page says, so
// the buckets and the friction greps read the status line and the guard's refusal record
// and nothing else. This test is that rule, in one fixture.
import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";

import { parseJsonl, tally, statusLine, toolText, evalPrintedNothing, FRICTIONS, passRecord, sessionFacts, upsertRecord, PASS_CAP_S } from "../bin/agent/persona-run.mjs";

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
