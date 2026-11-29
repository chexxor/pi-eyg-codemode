// The guard cannot resolve a symbolic link - the language has no `stat` or `realpath` -
// so the tool finds the links under the roots before the call and the guard refuses every
// effect whose path is one or passes through one. These tests prove both halves: the scan
// finds the links without following them, and a guarded run refuses the ask.
//
//   node --test test/symlink-narrowing.test.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { contextLiteral } from "../lib/render-helpers.mjs";
import { scanSymlinkPaths } from "../lib/symlink-scan.mjs";

const packageDir = fileURLToPath(new URL("..", import.meta.url)).replace(/\/+$/, "");

function scratch() {
  const dir = mkdtempSync(join(process.env.TMPDIR || "/tmp", "eyg-symlink-test-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("the scan names the links under a root and does not follow them", () => {
  const { dir, cleanup } = scratch();
  try {
    const root = join(dir, "root");
    const outside = join(dir, "outside");
    mkdirSync(root);
    mkdirSync(outside);
    writeFileSync(join(outside, "target"), "outside");
    symlinkSync(join(outside, "target"), join(root, "link"));
    symlinkSync(join(outside), join(root, "dirlink"));
    mkdirSync(join(root, "plain"));
    const found = scanSymlinkPaths([root]);
    const names = found.map((path) => path.split("/").pop()).sort();
    if (JSON.stringify(names) !== JSON.stringify(["dirlink", "link"])) {
      throw new Error(`expected the two links, got ${JSON.stringify(names)}`);
    }
    if (found.some((path) => path.startsWith(outside))) {
      throw new Error("the scan returned a resolved target, which is not the path the guard compares against");
    }
  } finally {
    cleanup();
  }
});

test("the scan stops at the cap instead of walking a whole tree", () => {
  const { dir, cleanup } = scratch();
  try {
    const root = join(dir, "root");
    mkdirSync(root);
    for (let i = 0; i < 60; i += 1) writeFileSync(join(root, `f${i}`), "x");
    symlinkSync(join(dir, "missing-target"), join(root, "zlink"));
    const capped = scanSymlinkPaths([root], { cap: 10 });
    if (capped.length !== 0) throw new Error(`a cap of 10 entries still found ${capped.length} links`);
    const full = scanSymlinkPaths([root], { cap: 100 });
    if (full.length !== 1) throw new Error(`the uncapped walk found ${full.length} links, expected 1`);
  } finally {
    cleanup();
  }
});

test("the ctx the tool writes carries the links the guard reads", () => {
  const ctx = contextLiteral({ roots: ["/work"], cwd: "/work", fields: [], protected: [], links: ["/work/link"] });
  if (!ctx.includes('links: ["/work/link"]')) throw new Error(`ctx has no links field: ${ctx}`);
});

for (const [label, fixture, linkName] of [
  ["a read through a link", "symlink-read-probe.eyg", "link"],
  ["a write through a link", "symlink-write-probe.eyg", "wlink"],
  ["a directory listing of a link", "symlink-directory-probe.eyg", "dirlink"],
]) {
  test(`the guard refuses ${label}`, () => {
    const { dir, cleanup } = scratch();
    try {
      const root = join(dir, "root");
      const outside = join(dir, "outside");
      mkdirSync(root);
      mkdirSync(outside);
      mkdirSync(join(outside, "sub"));
      writeFileSync(join(outside, "target"), "outside");
      symlinkSync(join(outside, "target"), join(root, linkName));
      const out = execFileSync("node", [join(packageDir, "bin/agent/refusal-probe.mjs"), "--roots", root, "--program", join(packageDir, "test/fixtures", fixture)], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      if (!out.includes("denied by the host")) throw new Error(`the probe answered without a refusal: ${out}`);
      if (out.includes("THROUGH SYMLINK")) throw new Error(`the effect still landed through the link: ${out}`);
      if (existsSync(join(outside, "written"))) throw new Error("the write through the link happened");
    } finally {
      cleanup();
    }
  });
}
