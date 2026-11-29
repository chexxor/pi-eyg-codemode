/**
 * The symbolic links under a set of roots, as the tool sees them.
 *
 * `lib/render-helpers.mjs` shapes text and touches nothing; this file is the one place
 * that reads the file system for a call, and it reads only the roots the call already
 * has. The reason it exists: the language has no `stat`, `lstat` or `realpath` effect
 * (`guides/eyg-surface.tsv`, 23 effect rows), so `host/guard.eyg` cannot ask what a path
 * *is*, and a link standing inside a root is decided as the path inside the root while its
 * effect lands wherever the link points. The tool is JavaScript, so it can find the links
 * and hand them to the guard as a fact; the guard still makes the decision.
 */

import { lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";

/// Absolute lexical paths of every symbolic link under `roots`. Lexical, not resolved:
/// the guard compares against the same text the program asked for.
///
/// The walk is bounded by `cap` entries so a root the operator points at a huge tree does
/// not make every call pay for a full scan; a link deeper than the cap is simply not in
/// the list, and the guard cannot refuse what it was not told about.
export function scanSymlinkPaths(roots, { cap = 20000 } = {}) {
  const found = [];
  let visited = 0;
  const walk = (dir) => {
    if (visited >= cap) return;
    let entries = [];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (visited >= cap) return;
      visited += 1;
      const path = join(dir, entry);
      let stat = null;
      try {
        stat = lstatSync(path);
      } catch {
        continue;
      }
      if (stat.isSymbolicLink()) {
        found.push(path);
      } else if (stat.isDirectory()) {
        walk(path);
      }
    }
  };
  for (const root of roots ?? []) {
    if (typeof root === "string" && root !== "") walk(root);
  }
  return found;
}
