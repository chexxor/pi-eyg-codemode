// The persona tally is only evidence if it reads the tool's own words. A pass that
// prints a page of this package's prose is not the tool saying what the page says, so
// the buckets and the friction greps read the status line and the guard's refusal record
// and nothing else. This test is that rule, in one fixture.
import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { parseJsonl, tally, statusLine, toolText, evalPrintedNothing, FRICTIONS } from "../bin/agent/persona-run.mjs";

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
