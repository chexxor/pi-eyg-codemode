/**
 * EYG codemode - the agent's only channel to the outside world.
 *
 * The model calls one tool, `eyg`, with EYG source. The tool writes three files for
 * the call in a scratch directory of its own - the program, an entry that imports it,
 * and the guard this package ships at `host/guard.eyg` - and spawns the installed
 * binary as `<binary> <mode> <entry>`. The guard installs one handler per effect, so
 * the interpreter stops at every effect and the policy module decides Pass or Mock
 * before the host performs it. A denied effect resumes the program with an EYG error
 * such as `write_file denied by policy: /abs/path`, which the model can act on; the
 * filesystem is unchanged because the host never performed the write.
 *
 * A refusal is a value the program may ignore - `let _ = perform ReadFile(...)` prints
 * nothing and exits 0 - so the guard also keeps the refusals it made as its own value and
 * the entry writes them to a fourth file of the call, `refusals.txt`, as its last line. The
 * write sits outside the guarded body, so no handler and no policy decides it, which is what
 * makes the record survive the narrowest policy; the tool turns the refusals the program
 * never reported into rows of the call's result.
 *
 * The tool renders like the built-in `bash` tool: the collapsed row names the
 * effects the program performs and shows the first lines of its source, and
 * expanding it (pi's `Ctrl+O` toggle, or a click) shows the whole program and
 * the whole output. Wall time is in both the render and the model-facing text.
 * `timeout` is in seconds, as bash spells it; the cap is still 120 s and
 * `EYG_CODEMODE_TIMEOUT` is still milliseconds.
 *
 * The tool also keeps a registry of re-usable EYG functions, one module per
 * function-set, read from three scopes (workspace, home, this package's own
 * `libraries/`) and listed with its signature, description, required effects
 * and whether the policy in force can currently perform each of them. The tool
 * only ever reads those scopes; a function's own author writes the file with
 * their normal effects. See README.md for the metadata shape and the scope
 * table.
 *
 * Nothing is configured by hand. With no `policy` argument, no grant and no
 * `EYG_POLICY` the tool uses the policy the installed package ships
 * (`<package>/policies/agent-roots.eyg`) and that policy's roots default to the
 * session working directory, so a first session can read and write its own
 * workspace and nothing else. `resolvePolicy` and `resolveRoots` in
 * `lib/render-helpers.mjs` hold the one order a call's policy and roots come from,
 * and every default below is named by the file it comes from; see the README table.
 *
 * A refusal is the start of a negotiation, not a dead end: the result names the
 * refused path and the exact grant that would allow it, and `/eyg-grant` is how the
 * operator answers - a policy or module path, roots to add, and a duration of one
 * tool call, N calls or the rest of the session. The grant is a session entry the
 * human's command appends, never a tool parameter, so a program cannot widen itself
 * (`notes/pi-codemode-session-grants.md`).
 *
 * Configure the binary and the policy with environment variables to point one
 * session at one policy without editing this file:
 *
 *   EYG_CODEMODE_RUNNER   absolute path to the eyg binary a call runs in (default: `eyg` on PATH)
 *   EYG_POLICY            absolute path to the policy module (default: the package's)
 *   EYG_ALLOWED_ROOTS     comma separated absolute roots for the default policy
 *   EYG_CODEMODE_TIMEOUT  ms for one call (default 30000, capped at 120000)
 *
 * Nothing is asked of the binary beyond the mode word and a file this package wrote
 * next to it: the checks are a program this package ships, and the entry that installs
 * them is the file every call names, so there is no call that runs a program outside
 * the guard. A label the guard does not name has no handler and no host, so the program
 * is refused. A binary that is not there, or that has no such mode command, is answered
 * with one line the model can act on (`runnerFailureLine`).
 */

import { defineTool, type ExtensionAPI, type Theme } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { Text } from "@earendil-works/pi-tui";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { basename, dirname, join } from "node:path";
import {
  argumentPolicyPath,
  budgetRefusal,
  buildRegistry,
  builtinErrors,
  builtinHintRows,
  callBudget,
  callLines,
  CHILD_TOOL_ALLOWLIST,
  childAnswer,
  childArgv,
  childCalls,
  childEnvOverrides,
  childRefusalRows,
  childTools,
  checkDeclaredEffects,
  classifyProbeOutput,
  contextLiteral,
  entryCheckArguments,
  entryCheckMisshapeRows,
  misshapedAskRows,
  parseFailureRefusal,
  DEPTH_ENV,
  describeGrant,
  describeRefusal,
  grantStatusLine,
  EFFECT_ALLOWLIST_ENV,
  effectFieldsFor,
  effectLine,
  ENTRY_FILE,
  effectsUsed,
  eygCallCount,
  GUARD_FILE,
  fieldsOutside,
  findMetadata,
  formatDuration,
  grantEvents,
  GRANT_ENTRY,
  handledEffectLabels,
  handledEffectRefusal,
  hostProtectedPaths,
  LANGUAGE_DOCS,
  MAX_CALLS_ENV,
  PERSONA_ENV,
  personaDirs,
  bindingLocation,
  bindingOrder,
  effectfulBindingProblem,
  entryProgram,
  externBindings,
  libraryAliases,
  parseArguments,
  prepareCallArguments,
  probeProgram,
  programModule,
  PROGRAM_FILE,
  RECORD_FILE,
  referenceLines,
  registryScopeLegend,
  refusalHints,
  refusalRecordLines,
  recordedRefusalHint,
  replayGrants,
  replayVariables,
  referencedNames,
  resultLines,
  resolvePolicy,
  resolveRoots,
  rootsAreAbsolute,
  rootSlots,
  scopeOwner,
  policySlots,
  configLines,
  runnerCandidates,
  runnerFailureLine,
  rootsInside,
  sessionDepth,
  spawnerEffects,
  spawnerPolicy,
  spawnerRoots,
  subagentCallLines,
  subagentResultRows,
  suggestGrant,
  surfaceRows,
  swallowedRefusals,
  swallowedRows,
  SURFACE_FILE,
  topLevelBindings,
  variableDir,
  variableEvents,
  variableImportProblems,
  variableModule,
  variableName,
  variablePrelude,
  VARIABLE_ENTRY,
  VARIABLE_SCOPES,
  variableWriteOutcomes,
  variableWriteProgram,
  eygSettings,
  shippedPolicyPath,
  POLICY_FIELDS,
  NARROWEST_POLICY_FILE,
  SPAWNER_POLICY_NEVER,
  SPAWNER_POLICY_NOOP,
  UNPROBED_EFFECTS,
} from "../lib/render-helpers.mjs";
import { scanSymlinkPaths } from "../lib/symlink-scan.mjs";

/// The shape the tool reads for a registry module, after the file work.
interface RegistryEntry {
  name: string;
  scope: string;
  path: string;
  signature: string | null;
  description: string | null;
  declared: string[];
  performed: string[];
  mismatch: string[];
}

const DEFAULT_TIMEOUT_S = 30;
const MAX_TIMEOUT_S = 120;
const SUBAGENT_DEFAULT_TIMEOUT_S = 120;
const SUBAGENT_MAX_TIMEOUT_S = 300;
const MIN_TIMEOUT_MS = 100;
const PROBE_TIMEOUT_MS = 5_000;
// The handler check is one parse of the program text, which the binary answers in a tenth
// of a second; it gets its own budget so a slow parse cannot eat the call's timeout.
const PARSE_TIMEOUT_MS = 5_000;
const ENTRY_CHECK_TIMEOUT_MS = 5_000;
const ACTIONS = ["run", "eval", "effects", "config", "reference", "list_functions", "describe_function"];
/// The policy a spawner's effect allowlist is enforced by, and the policy it is a
/// narrowing of. Both live inside this package, so the two paths are resolved here
/// rather than written out.
const NARROWING_POLICY = "spawner-effects";
const BASE_POLICY = "agent-roots";

/// What a call in this session gets from everything except the call's own argument:
/// the project settings, and the grants on this session's branch. `error` names what
/// is wrong in the settings instead of running a module nobody named. Both tools read
/// the chain, so the settings are validated one way.
type PolicyChain = {
  error: string | null;
  settings: { policy: string | null; roots: string[] };
  projectPolicy: string | null;
  grants: ReturnType<typeof replayGrants>;
  depth: number;
};

function policyChain(pi: ExtensionAPI, ctx: unknown, dir: string | null): PolicyChain {
  const depth = sessionDepth(process.env);
  const settings = eygSettings(typeof pi.getSettings === "function" ? pi.getSettings() : {});
  const projectPolicy = settings.policy === null ? null : shippedPolicyPath(settings.policy, dir);
  const empty = replayGrants([]);
  if (settings.policy !== null && projectPolicy === null) {
    return { error: `eyg.policy in the project settings must name a shipped policy or an absolute module path, got ${settings.policy}`, settings, projectPolicy: null, grants: empty, depth };
  }
  const relativeRoot = settings.roots.find((root) => !root.startsWith("/"));
  if (relativeRoot !== undefined) {
    return { error: `every eyg.roots entry must be an absolute path, got ${relativeRoot}`, settings, projectPolicy, grants: empty, depth };
  }
  return { error: null, settings, projectPolicy, grants: grantState(ctx as { sessionManager?: { getBranch?: () => unknown[] } }), depth };
}

function refuseToRun(reason: string) {
  return {
    content: [{ type: "text", text: `eyg refused: ${reason}` }],
    details: { gated: true, ran: false },
  };
}

/// The directory of the package that carries this extension. An installed
/// package is loaded from its own path (`pi list` prints it), so the file this
/// module was loaded from is inside the package, and `policies/` is one level
/// up from `extensions/`. Null when the module was not loaded from a file on
/// disk, in which case the caller has to name the policy.
function packageDir(): string | null {
  const url = import.meta.url;
  if (typeof url !== "string" || !url.startsWith("file:")) {
    return null;
  }
  const module = fileURLToPath(url);
  const dir = dirname(dirname(module));
  return existsSync(join(dir, "package.json")) ? dir : null;
}

/// The shipped default policy, resolved inside the package rather than
/// hardcoded to an absolute path, so the same package works when installed
/// from npm, git or a local directory.
function defaultPolicy(): string | null {
  const dir = packageDir();
  if (dir === null) {
    return null;
  }
  const policy = join(dir, "policies", "agent-roots.eyg");
  return existsSync(policy) ? policy : null;
}

/// The policy the `EYG_PERSONA` seam names, or the problem with the value.
/// The value is a persona name - resolved against this package's `personas/`
/// directory first and the session's project second - or an absolute path to
/// a persona directory; the slot reads `policy.eyg` from the first directory
/// that holds one. A value that cannot be resolved is a refusal, not a
/// fall-through to a wider slot: the launcher asked for this boundary, and
/// answering with the project's policy instead would hide that the ask was
/// never answered (`notes/pi-codemode-persona-launcher-plan.md`).
function personaPolicy(env: Record<string, string | undefined>, dir: string | null, cwd: string): { policy: string | null; problem: string | null } {
  const value = env[PERSONA_ENV];
  if (value === undefined || value.trim() === "") {
    return { policy: null, problem: null };
  }
  const { dirs, problem } = personaDirs({ persona: value, packageDir: dir, cwd });
  if (problem !== null) {
    return { policy: null, problem };
  }
  const checked: string[] = [];
  for (const candidate of dirs) {
    const policyPath = join(candidate, "policy.eyg");
    checked.push(policyPath);
    if (existsSync(policyPath)) {
      return { policy: policyPath, problem: null };
    }
  }
  return {
    policy: null,
    problem: `EYG_PERSONA=${value} names no policy module: looked for ${checked.join(", ")}; a persona the launcher named without a policy.eyg is refused rather than skipped, because the slot below it would answer with a boundary nobody asked for`,
  };
}

/// The registry scopes, in scope order, first match wins on a name clash.
/// `workspace` is the default scope: a function the agent wrote for this
/// session. `home` is the package scope the operator described - every
/// workspace that carries this package sees it. `package` is this package's
/// own shipped libraries, so `search` is listed like any other function.
/// The tool never writes to any of these; it reads them and stops.
function registryScopes(cwd: string, dir: string | null) {
  const scopes = [{ name: "workspace", dir: join(cwd, ".pi", "eyg-functions") }];
  const home = process.env.HOME;
  if (home && home !== "") {
    scopes.push({ name: "home", dir: join(home, ".pi", "eyg-functions") });
  }
  if (dir !== null) {
    scopes.push({ name: "package", dir: join(dir, "libraries") });
  }
  return scopes.filter((scope) => existsSync(scope.dir));
}

function listModules(dir: string): string[] {
  try {
    return readdirSync(dir).filter((file) => file.endsWith(".eyg")).sort();
  } catch {
    return [];
  }
}

/// The policies this package ships, as the bare names a call may choose. A call may
/// narrow itself to one of these and may not name a module of its own: a program
/// that could write a permissive policy inside its own roots and hand the runner its
/// path would be granting itself, which is the route the grant loop closes
/// (`notes/pi-codemode-session-grants.md`).
function shippedPolicies(dir: string | null): string[] {
  if (dir === null) return [];
  return listModules(join(dir, "policies")).map((file) => file.replace(/\.eyg$/, ""));
}

/// The entries on the branch this call is being made on, in the shape `grantEvents`
/// and `eygCallCount` read. One place reads the session store, so a grant and a call
/// budget are counted off the same records.
function sessionBranch(ctx: { sessionManager?: { getBranch?: () => unknown[] } }): unknown[] {
  return ctx.sessionManager && typeof ctx.sessionManager.getBranch === "function" ? ctx.sessionManager.getBranch() : [];
}

/// The grants in force for the branch this call is being made on. There is no grant
/// variable in this file: the records `/eyg-grant` appended and the eyg calls already
/// on the branch say what is in force now, so `/tree` and a fork replay a grant and a
/// truncated branch un-spends the calls it dropped. The current call is not on the
/// branch yet, so it is not counted against its own grant.
function grantState(ctx: { sessionManager?: { getBranch?: () => unknown[] } }) {
  return replayGrants(grantEvents(sessionBranch(ctx)));
}

/// The registry scopes that exist, in scope order. The scope order is the
/// whole rule: a name defined in the workspace and in the home resolves to the
/// workspace one. `buildRegistry` in `lib/render-helpers.mjs` walks these; the
/// reading of a module is done here, with the file system, because a test can
/// then walk a scope it invented.
function scopeFiles(cwd: string, dir: string | null) {
  return registryScopes(cwd, dir).map((scope) => {
    return {
      name: scope.name,
      dir: scope.dir,
      files: listModules(scope.dir).map((file) => join(scope.dir, file)),
    };
  });
}

/// Read every scope in order. A name defined twice is a shadow, not a merge:
/// the first scope wins and the later module is reported, so an agent that
/// redefined a home-scope function in the workspace can see what happened.
/// Reading one module's text. The tool only ever reads the registry scopes;
/// it never writes, moves or creates anything in them.
function readFile(path: string): string {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

/// A library or registry function by name, resolved through the scope order so
/// `libraries: ["search"]` keeps working and a workspace module shadows the
/// package one. The entries come from `buildRegistry`, so the answer is the
/// module the listing showed the agent.
function functionSource(name: string, cwd: string, dir: string | null): string | null {
  const registry = buildRegistry(scopeFiles(cwd, dir), (path) => readFile(path));
  const byName = registry.entries.filter((entry) => entry.name === name);
  if (byName.length > 0) {
    return byName[0].path;
  }
  const byFile = registry.entries.filter((entry) => basename(entry.path).replace(/\.eyg$/, "") === name);
  return byFile.length > 0 ? byFile[0].path : null;
}

/// What a call sees of one kept binding: its name, the scope it came from, the module a
/// file scope keeps it in (null for a session binding, whose source goes into the
/// program inline), and the source text where this call has it.
interface VariableBinding {
  name: string;
  scope: string;
  path: string | null;
  source: string;
  references?: string[];
}

/// The shape the result reports for one binding an `extern` call was asked to keep:
/// whether it was written, and what stopped it if it was not.
interface VariableOutcome {
  name: string;
  scope: string;
  path: string | null;
  written: boolean;
  problem: string | null;
}

/// The directories a kept binding may live in, furthest first: the operator's home
/// directory, then this workspace's. `session` is absent here because its bindings are
/// entries on this session's branch rather than files. Like the registry scopes, these
/// are read here, in the host; the only effect is the write of a new one.
function variableScopeDirs(cwd: string): { scope: string; dir: string }[] {
  const home = process.env.HOME;
  const scopes = [
    { scope: "user", dir: variableDir("user", { cwd, home: home === undefined ? null : home }) },
    { scope: "workspace", dir: variableDir("workspace", { cwd }) },
  ];
  return scopes
    .filter((entry) => entry.dir !== null)
    .map((entry) => ({ scope: entry.scope, dir: String(entry.dir) }))
    .filter((entry) => existsSync(entry.dir));
}

/// The bindings the file scopes keep: the file's stem is its name, and its path is what
/// a call's prelude imports. A file whose name EYG could not bind is reported rather than
/// imported, because the program it would produce is one the model cannot fix. So is a file
/// whose source performs an effect, and that half closes the keep itself: a binding an older
/// session wrote, or one an operator edited by hand, is read here rather than trusted, so a
/// module that performs cannot be injected into this call's prelude.
function fileVariableBindings(cwd: string): { bindings: VariableBinding[]; problems: string[] } {
  const bindings: VariableBinding[] = [];
  const problems: string[] = [];
  for (const scope of variableScopeDirs(cwd)) {
    for (const file of listModules(scope.dir)) {
      const name = file.replace(/\.eyg$/, "");
      const checked = variableName(name);
      if (!checked.ok) {
        problems.push(`${join(scope.dir, file)}: ${checked.problem}`);
        continue;
      }
      const path = join(scope.dir, file);
      const performed = effectsUsed(readFile(path));
      if (performed.length > 0) {
        problems.push(effectfulBindingProblem(name, performed, `the file ${path}`));
        continue;
      }
      bindings.push({ name, scope: scope.scope, path, source: "" });
    }
  }
  return { bindings, problems };
}

/// Every binding this call can see, in the order the prelude defines them: the file
/// scopes furthest first, then this session's own in the order their sources refer to
/// each other. A nearer scope wins a name and the further one is reported as shadowed,
/// which is the same rule the registry scopes follow.
function keptBindings(ctx: { sessionManager?: { getBranch?: () => unknown[] } }, cwd: string) {
  const files = fileVariableBindings(cwd);
  const replayed = replayVariables(variableEvents(sessionBranch(ctx)));
  const session = replayed.filter((binding) => effectsUsed(binding.source).length === 0);
  const effectful: string[] = [];
  for (const binding of replayed) {
    const performed = effectsUsed(binding.source);
    if (performed.length > 0) {
      effectful.push(`${binding.name} in this session's records: ${effectfulBindingProblem(binding.name, performed, "this session's own records")}`);
    }
  }
  const ordered: VariableBinding[] = [];
  const shadows: string[] = [];
  const byName = new Map<string, VariableBinding>();
  for (const binding of files.bindings) {
    if (byName.has(binding.name)) {
      shadows.push(`${binding.name} in ${binding.scope} is shadowed by ${String(byName.get(binding.name)?.path)}`);
      continue;
    }
    byName.set(binding.name, binding);
    ordered.push(binding);
  }
  const inSession = bindingOrder(session.map((binding) => ({ ...binding, scope: "session", path: null, references: [] })));
  for (const binding of inSession.ordered) {
    const seen = byName.get(binding.name);
    if (seen !== undefined) shadows.push(`${binding.name} in ${seen.scope} is shadowed by this session's definition`);
    byName.set(binding.name, binding);
    ordered.push(binding);
  }
  for (const cycle of inSession.cyclic) {
    shadows.push(`this session's bindings refer to each other (${cycle}), so none of them is defined`);
  }
  return {
    bindings: ordered.filter((binding) => byName.get(binding.name) === binding),
    shadows,
    problems: files.problems.concat(effectful),
    modulePaths: files.bindings.map((binding) => String(binding.path)),
  };
}

/// The tones `callLines` and `resultLines` name, painted with the theme. Only
/// this map belongs to the renderer: the text shapes live in
/// `lib/render-helpers.mjs`, where the tests read them without a theme.
const tones = {
  title: (theme: Theme, text: string) => theme.fg("toolTitle", theme.bold(text)),
  accent: (theme: Theme, text: string) => theme.fg("accent", text),
  dim: (theme: Theme, text: string) => theme.fg("dim", text),
  muted: (theme: Theme, text: string) => theme.fg("muted", text),
  warning: (theme: Theme, text: string) => theme.fg("warning", text),
  error: (theme: Theme, text: string) => theme.fg("error", text),
  success: (theme: Theme, text: string) => theme.fg("success", text),
  code: (_theme: Theme, text: string) => text,
};

function paint(theme: Theme, segments: { tone: string; text: string }[]) {
  return segments.map((segment) => {
    const tone = tones[segment.tone] ?? tones.code;
    return tone(theme, segment.text);
  }).join("");
}

/// The binary a call runs in is the first candidate `runnerCandidates` names - the path
/// the operator named, else `eyg` on `PATH`. The candidate order lives in
/// `lib/render-helpers.mjs`, where the tests read it. Nothing is asked of the binary
/// before the run, and nothing during one except the mode word and a file: the guard this
/// package ships is what decides the effects, and a binary with no such command is
/// answered with one line (`runnerFailureLine`).

/// One call, one shape: `program.eyg` (the model's source inside one `run` function),
/// `entry.eyg` (the guard, the policy and the program, imported in that order) and one
/// argv - `[mode, entryPath]`, spawned with no shell in between. The scratch directory is
/// named for the process and the call, holds nothing between calls, and is removed when
/// the run ends, so a call leaves no file a later call could read. A binary that is not
/// there comes back as a failed spawn whose stderr names `ENOENT` (`pi.exec` does not
/// throw for it), which `runnerFailureLine` turns into the one line the model can act on.
let callSequence = 0;

async function runGuarded(
  pi: ExtensionAPI,
  { runner, mode, guard, policy, ctx, source, cwd, signal, timeoutMs, precheck = false }: {
    runner: string;
    mode: string;
    guard: string;
    policy: string;
    ctx: string;
    source: string;
    cwd: string;
    signal: AbortSignal | null;
    timeoutMs: number;
    precheck?: boolean;
  },
) {
  const scratch = join(tmpdir(), "pi-eyg-codemode", `${process.pid}-${Date.now().toString(36)}-${(callSequence += 1)}`);
  mkdirSync(scratch, { recursive: true });
  const programPath = join(scratch, PROGRAM_FILE);
  const entryPath = join(scratch, ENTRY_FILE);
  writeFileSync(programPath, programModule(source));
  // The record of the guard's refusals. `eval` gets no record file: eval mode has no host
  // for any effect, so a trailer write there would answer `unhandled effect` and buy nothing.
  const recordPath = join(scratch, RECORD_FILE);
  // In eval mode the entry is the program's own value with no guard around it: `eyg eval` performs
  // no effect, so a guard there would decide nothing and its `build` value - the refusals - is what
  // would print, which is why an eval call used to answer `[]` (`entryProgram`'s `pure` branch).
  writeFileSync(entryPath, entryProgram({ guard, policy, ctx, program: programPath, record: mode === "eval" ? null : recordPath, pure: mode === "eval" }));
  const startedAt = Date.now();
  // The entry, type-checked before the run starts. A mis-shaped ask inside the guarded body
  // prints no report at all - the CLI's error printer walks its whole interpreter state, and on
  // this entry that state is the guard and the policy imported in the body - so the run would
  // spend its whole timeout answering nothing. The check of the same file answers that mis-shape
  // in a quarter of a second (`entryCheckMisshapeRows`, `misshapedAskRows`), and it is the one
  // `check` whose errors are about the arrangement the run will use: the entry is what imports
  // the guard and the policy. Only the model's own call pays it; the probe programs and the
  // extern write program are this package's own, and their shapes are unit-tested.
  if (precheck) {
    const checked = await pi.exec(runner, entryCheckArguments(entryPath), { signal, timeout: ENTRY_CHECK_TIMEOUT_MS, cwd });
    const checkRows = entryCheckMisshapeRows([checked.stdout, checked.stderr].filter((text) => text !== "").join("\n"));
    if (checkRows.length > 0) {
      return {
        result: { code: 0, killed: false, truncated: false, stdout: "", stderr: "" },
        entryPath,
        programPath,
        recordPath,
        recordText: "",
        out: "",
        durationMs: Date.now() - startedAt,
        skipped: true,
        checkProblem: misshapedAskRows(checkRows, { policy }),
      };
    }
  }
  try {
    const result = await pi.exec(runner, [mode, entryPath], { signal, timeout: timeoutMs, cwd });
    // Read the record before the `finally` removes the scratch directory it lives in.
    const recordText = existsSync(recordPath) ? readFileSync(recordPath, "utf8") : "";
    return {
      result,
      entryPath,
      programPath,
      recordPath,
      recordText,
      out: [result.stdout, result.stderr].filter((text) => text !== "").join("\n"),
      durationMs: Date.now() - startedAt,
      skipped: false,
      checkProblem: [],
    };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export default function (pi: ExtensionAPI) {
  pi.registerTool(defineTool({
    name: "eyg",
    label: "EYG codemode",
    description: [
      "Run an EYG program. A program reaches the outside world only through EYG",
      "effects (ReadFile, WriteFile, AppendFile, DeleteFile, MakeDirectory, ReadDirectory, Search, Fetch, Env, Exit, StandardOut, ...) and the host policy module decides each one",
      "before the host performs it. A refused effect resumes the program with an EYG",
      "error such as `write_file denied by policy: /abs/path` and nothing on disk changes",
      "- treat that as a fact about the permission, not as a failure of the program.",
      "There is no shell, no package manager and no way to change the policy from inside",
      "a program, and nothing in a call stops the session when an effect is refused.",
      "A program may not handle its own effects: the tool parses the program before running it and refuses one that names a `handle` clause, because the guard is the one host for a call's effects. Perform the effect and match its answer; a refusal is a value you can match.",
      "By default the program runs under the package's policy over the session working",
      "directory: reads and writes inside that directory are performed, everything else",
      "is refused and reported. mode `eval` is pure and prints the value; mode `run`",
      "performs effects (under `eval` the CLI performs no effect at all, so a program that",
      "performs one there gets `unhandled effect`).",
      "An effect is performed with the `perform` keyword and one argument: `let text = perform ReadFile({path: \"/abs/file\", offset: 0, limit: 2000})`, `let written = perform WriteFile({path: \"/abs/file\", contents: !string_to_binary(\"text\")})`, `let found = perform ReadDirectory(\"/abs/dir\")`, `perform StandardOut(\"text\")` on the last line. A performed effect that is not the last line must be bound with `let`, otherwise the program does not parse.",
      "To find files, pass libraries: [\"search\"] and call `search_lib.search({root, pattern, limit})`: it walks the roots with the effects the policy decides, so it cannot see outside them.",
      "`perform Search({path: \"/abs/dir\", pattern: \"**/*.eyg\", limit: 20})` lists matching paths under a root: the policy decides the root once and every directory the guard lists on the way through the `read_directory` rule.",
      "EYG has no infix operators - add integers with `!int_add(a, b)`; a bare `WriteFile(...)` is a function call and fails to parse.",
      "`extern` keeps the top-level `let` bindings of this call under a name: `session`, `workspace` (<cwd>/.pi/eyg-variables/) or `user` ($HOME/.pi/eyg-variables/). Only the source text is kept, and it is evaluated again on the call that names it; a file scope is written by a program that performs WriteFile, so the policy decides that write like any other.",
      "action selects what the call does: `run` (default) performs effects, `eval` is pure,",
      "`effects` answers what the policy in force decides for every effect the CLI can name,",
      "`config` answers what the next call in this session would run under - the runner, the policy and the slot that chose it, the roots and their source, the grants in force, the registry scopes and the timeout - without spawning anything or performing an effect,",
      "`reference` prints every builtin the package's reference guide lists and the effect",
      "surface with the field that decides each one - it performs nothing and asks the policy",
      "nothing, so it answers even where no runner was found,",
      "`list_functions` lists the registry of re-usable EYG functions (pass code: \"\"), and",
      "`describe_function` describes one of them by name. Pass `timeout` in SECONDS for the wall",
      "time of one call (default 30, at most 120); every result says how long the run took",
      "in wall time.",
      "A registry function carries a description, a signature and the effects it needs;",
      "`list_functions` also says whether the policy in force can perform each of them, which",
      "is advisory only: running a function whose effect is refused is not blocked, the",
      "refusal surfaces as the ordinary Error(...) value inside the program.",
      "A refusal is a fact about one path, not a report you owe the operator: keep solving inside",
      "what the policy allows - another path, another effect, a shipped library - and do not stop to",
      "announce a refusal that does not block the task. Ask the operator only when the refusal blocks",
      "it and the other routes are spent: name the exact addition (policy field, path or root, the",
      "duration through /eyg-grant), why the task needs it, and what you would use it for.",
      "No parameter of this tool widens a policy: `policy` may name only the policy this call already runs under, or the narrowest shipped policy (`deny-all`).",
    ].join(" "),
    promptSnippet: "Run an EYG program whose every effect is decided by a host policy module",
    promptGuidelines: [
      "Use the eyg tool for every side effect in this session; it is the only channel to the outside world.",
      "When eyg returns a `denied by policy` message, treat it as a fact about that path and keep solving inside what the policy allows; do not search for another way to run a command.",
      "A refused eyg effect is a value, not a crash: bind it with a name you use (`let written = perform WriteFile(...)`) and report `written`, because `let _ =` discards the refusal and makes the call look like success when nothing was written.",
      "Use eyg mode eval for a pure computation and eyg mode run when the program performs effects.",
      "A program must not handle its own effects: a `handle` clause in the code you pass in is refused before the program runs, because the guard is the one host for a call's effects. Perform the effect and match its answer instead.",
      "Write an eyg effect as `perform Name(argument)`, bound with `let name =` or `let _ =` when another expression follows; `Name(argument)` alone is a function call and fails to parse.",
      "Every eyg path must be absolute: the policy sees absolute paths, and relative paths are resolved from the session's working directory before the policy decides.",
      "Find files with `perform Search({path, pattern, limit})` - one call, absolute paths you can hand to ReadFile; a refusal is `Error(\"search denied by policy: /abs/root\")`.",
      "A search lists names under an allowed root, including names of files a read of would be refused for, so a listed path is not permission to read it.",
      "On a runtime without the `Search` effect, ask for the package's library instead of writing a walk: `libraries: [\"search\"]` and `search_lib.search({root, pattern, limit})`.",
      "Before writing a helper, call `action: \"list_functions\"` - the registry names re-usable EYG functions with their signature, description and required effects; a function you need may already exist.",
      "When a capability question is in the air, call `action: \"effects\"` once instead of probing effects one program at a time: it runs one probe per effect under the policy in force and answers effect | policy field | decision. `guides/eyg-surface.tsv` lists every effect the CLI names and the policy field that decides it.",
      "There is no per-program dry-run: `action: \"effects\"` is the closest thing - it probes every effect the CLI can name under the policy in force, not the program's actual asks. A per-program dry-run (report what a program would perform without performing) is the language-side surface-envelope proposal (`docs/world/proposed/surface-envelope.md` in the language repository), which declares the effect surface in the CAR envelope and is not yet implemented.",
      "When a run answers `builtin undefined`, do not guess another name: the result rows name `guides/eyg-surface.tsv`, and `action: \"reference\"` prints the builtins and the effect surface in one call without performing an effect. pi's own `read` tool is not decided by a policy, so a session that has it can open that file directly; `ReadFile` reaches only the roots.",
      "Pass `timeout` in seconds when a run is longer than 30 s; the result says how long it took in wall time, so a timeout is visible rather than guessed.",
      "The effects listed for a registry function are advisory: availability is re-probed at each listing and the policy can change mid-session, and a run whose effect is refused simply gets the ordinary Error value.",
      "Ask the operator for a grant only when a refusal blocks the task and the alternatives are spent: name the exact addition (the policy field, the path or root, the duration through /eyg-grant), why the task needs it, and what you will use it for, recommending the narrowest that unblocks the work. Never write a policy module of your own and never look for another channel.",
      "Keep a binding you will need in a later call with `extern` rather than pasting its source into every program: `extern: \"session\"` for this session only, `extern: \"workspace\"` for a file this project tracks. Names are lower snake_case, the case EYG binds.",
      "A kept binding is source, not a stored value: it is re-evaluated on the call that uses it, so one that reads the clock or a file answers fresh, and it cannot use a `<name>_lib` alias, which only a `libraries` argument binds.",
    ],

    parameters: Type.Object({
      code: Type.String({
        description: "EYG source. The last expression is the value; use Exit or the record `script` field for a status. Pass \"\" for action list_functions, describe_function, config or reference.",
      }),
      action: Type.Optional(
        Type.String({
          description:
            "`run` (default, effects allowed by the policy), `eval` (pure, prints the value), `effects` (one probe per effect the CLI can name, answered by the policy in force), `config` (what the next call would run under - runner, policy and the slot that chose it, roots and their source, grants in force, registry scopes, timeout; it spawns nothing and performs nothing), `reference` (every builtin the shipped guide lists, plus the effect surface), `list_functions` (the registry of re-usable functions) or `describe_function` (one of them by name).",
        }),
      ),
      function: Type.Optional(
        Type.String({ description: "Function name for action describe_function." }),
      ),
      timeout: Type.Optional(
        Type.Number({
          description: `Wall time for the call in SECONDS, like the bash tool spells it: default ${DEFAULT_TIMEOUT_S}, at most ${MAX_TIMEOUT_S}.`,
        }),
      ),
      policy: Type.Optional(
        Type.String({
          description:
            "Name the policy this call already runs under, or `deny-all` (the narrowest policy this package ships), to narrow this call. Any other name is refused, and so is an absolute module path: a wider policy comes from the operator's /eyg-grant, the project's eyg.policy key, or EYG_POLICY.",
        }),
      ),
      libraries: Type.Optional(
        Type.Array(
          Type.String({
            description:
              "Names of modules to bind as `<name>_lib` before the program runs: library modules shipped in this package (`search`), or registry functions in the workspace, home or package scope.",
          }),
        ),
      ),
      extern: Type.Optional(
        Type.String({
          description:
            "Keep the top-level `let` bindings this program defines, in one scope: `session` (this session's own records, which a fork or a /tree jump replays), `workspace` (<cwd>/.pi/eyg-variables/, tracked by this workspace), or `user` ($HOME/.pi/eyg-variables/). A file scope is kept by running a second program that performs MakeDirectory and WriteFile, so the policy in force decides the write and a refusal is an ordinary refused effect. Only the source text of each binding is kept, so a binding whose source reads the clock, a file or the environment answers fresh on the call that uses it; a later call sees the name with no `libraries` argument. A binding name is lower snake_case (`my_web_search`, not `myWebSearch`).",
        }),
      ),
    }),

    /// `timeout` is in seconds now; `timeout_ms` is what a session resumed from an
    /// older version of this package sends, and `mode` is what it sent instead of
    /// `action`. Both are mapped here rather than added to the schema, so the
    /// model never sees a field it should not use.
    /// `timeout` is in seconds now; `timeout_ms` is what a session resumed from an
    /// older version of this package sends, and `mode` is what it sent instead of
    /// `action`. The mapping lives in `lib/render-helpers.mjs` so the tests read
    /// the same function, and no deprecated field is in the schema above.
    prepareArguments: (raw) => prepareCallArguments(raw),

    /// The collapsed row and the expanded row, in shapes `callLines` defines in
    /// `lib/render-helpers.mjs` so a test can assert them: collapsed is the effects
    /// the program performs plus the first lines of it, expanded is the whole
    /// program. Colour is applied here, per render, never cached across themes.
    renderCall: (args, theme, context) => {
      const lines = callLines(args, context.expanded);
      return new Text(lines.map((line) => paint(theme, line)).join("\n"), 0, 0);
    },

    /// The result row: the status line, the timing, and - when expanded - the
    /// whole output, in the shape `resultLines` defines. `context.durationMs` is
    /// pi's own measurement of the call and `details.durationMs` is this tool's
    /// measurement of the spawn; the two agree. A partial result answers with
    /// elapsed time so a long run is visibly long rather than silent.
    renderResult: (result, options, theme, context) => {
      const measured = context.durationMs ?? (result.details && typeof result.details.durationMs === "number" ? result.details.durationMs : undefined);
      const startedAt = context.state && typeof context.state.startedAt === "number" ? context.state.startedAt : undefined;
      const elapsed = options.isPartial && startedAt !== undefined ? Date.now() - startedAt : undefined;
      const rows = resultLines(result, options.expanded, measured, elapsed);
      return new Text(rows.map((row) => paint(theme, row)).join("\n"), 0, 0);
    },

    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      const startedAt = Date.now();
      const cwd = ctx.cwd || process.cwd();
      const dir = packageDir();
      const action = params.action ?? "run";
      if (!ACTIONS.includes(action)) {
        return refuseToRun(`action must be one of ${ACTIONS.join(", ")}, got ${action}`);
      }

      // `extern` keeps what this call defines. It is checked before anything runs, so a
      // wrong scope name costs the session nothing, and it belongs only on an action
      // that runs a program: there is nothing to keep from a probe or a listing.
      const extern = params.extern === undefined || String(params.extern).trim() === "" ? null : String(params.extern).trim();
      if (extern !== null && !VARIABLE_SCOPES.includes(extern)) {
        return refuseToRun(`extern must name one of ${VARIABLE_SCOPES.join(", ")}, got ${params.extern}`);
      }
      if (extern !== null && action !== "run" && action !== "eval") {
        return refuseToRun(`extern keeps the bindings a program defines, so it belongs on action run or eval, not ${action}`);
      }

      // The policy: the argument of this call, a grant the operator made this
      // session, the project's `eyg.policy` key, `EYG_POLICY`, the policy shipped
      // in this package - `resolvePolicy` in `lib/render-helpers.mjs` holds that
      // order and the tests read it. A program is never run without one: an
      // unchecked run performs every effect the host can reach, and a registry
      // availability probe is answered by the same policy that will run the program.
      const chain = policyChain(pi, ctx, dir);
      if (chain.error !== null) {
        return refuseToRun(chain.error);
      }

      // A child session spends the call budget the session that spawned it set. The
      // count comes from this session's own records, the same scan a grant is spent
      // by, so a call that never reached a policy spends nothing and a forked or
      // resumed session cannot forget what it already spent. The budget is the
      // spawner's to set: no parameter of a call can raise it, and a grant the
      // operator made never reaches a child session.
      const budget = callBudget(process.env, chain.depth);
      if (budget !== null) {
        const spent = eygCallCount(sessionBranch(ctx));
        if (spent >= budget) {
          return {
            content: [{ type: "text", text: `eyg refused: ${budgetRefusal(budget, spent)}` }],
            details: { gated: true, ran: false, budget, callsMade: spent, depth: chain.depth },
          };
        }
      }
      const settings = chain.settings;
      const projectPolicy = chain.projectPolicy;
      const grants = chain.grants;
      const grantDetails = { grants: grants.grants, grantId: grants.active === null ? null : grants.active.id };
      const shippedNames = shippedPolicies(dir);
      const argumentPolicy = params.policy === undefined ? null : argumentPolicyPath(params.policy, dir);
      if (params.policy !== undefined && argumentPolicy === null) {
        return refuseToRun(
          `the policy argument may only name a policy this package ships (${shippedNames.join(", ") || "none"}), not a module of its own: got ${params.policy}. ` +
            "A wider policy is the operator's to give: /eyg-grant for this session, eyg.policy in the project settings, or EYG_POLICY.",
        );
      }
      const personaSlot = personaPolicy(process.env, dir, cwd);
      if (personaSlot.problem !== null) {
        return refuseToRun(personaSlot.problem);
      }
      const chosen = resolvePolicy({
        argument: argumentPolicy,
        grant: grants.policy,
        spawner: spawnerPolicy(process.env, chain.depth),
        persona: personaSlot.policy,
        project: projectPolicy,
        env: process.env.EYG_POLICY ?? null,
        packageDefault: defaultPolicy(),
      });
      const policy = chosen.policy ?? "";
      const policySource = chosen.source;
      // The argument is the one policy slot a program controls, so it is the one slot
      // that has to be proved narrower: the module this call already runs under, or
      // `NARROWEST_POLICY_FILE`. Anything else is a widening the operator has to make,
      // and `resolvePolicy` says which name it refused rather than running the wider
      // module quietly (`notes/pi-codemode-session-grants.md`).
      if (chosen.refusedArgument !== null && chosen.refusedArgument !== undefined) {
        return refuseToRun(
          `the policy argument may only narrow: ${chosen.refusedArgument} is not the policy this call runs under (${policy} from ${policySource}) and is not the narrowest shipped policy (${NARROWEST_POLICY_FILE}), so it would widen the session. ` +
            "A wider policy is the operator's to give: /eyg-grant for this session, eyg.policy in the project settings, or EYG_POLICY.",
        );
      }
      if (policy === "") {
        return refuseToRun(
          "no policy module was configured and this package ships no policy of its own. Set eyg.policy in the project settings, set EYG_POLICY to an absolute path, or pass policy. A program is never run ungated.",
        );
      }
      if (!policy.startsWith("/")) {
        return refuseToRun(`policy must be an absolute path, got ${policy}`);
      }
      if (!existsSync(policy)) {
        return refuseToRun(`policy module not found: ${policy}`);
      }

      // The per-call timeout, resolved once for every action: `config` reports it, and
      // the action that runs a program spawns with it. `timeout` is in seconds as the
      // bash tool spells it; `EYG_CODEMODE_TIMEOUT` is still milliseconds.
      const mode = action === "eval" ? "eval" : "run";
      const wantedSeconds = params.timeout ?? Number(process.env.EYG_CODEMODE_TIMEOUT ?? DEFAULT_TIMEOUT_S * 1000) / 1000;
      const timeout = Math.min(Math.max(Math.trunc(wantedSeconds * 1000), MIN_TIMEOUT_MS), MAX_TIMEOUT_S * 1000);

      // `reference` answers the two questions a session whose only channel is effects
      // keeps asking - which builtins exist, and what the effect surface is - from the one
      // surface file this package ships and generates. It spawns no process, performs no
      // effect and asks the policy no question, so it answers on a machine with no runner
      // as well; `action: effects` is the call that asks the policy what it decides for
      // each effect, and it is offered in the last line of the answer.
      if (action === "reference") {
        const surfacePath = dir === null ? null : join(dir, SURFACE_FILE);
        const surfaceText = surfacePath !== null && existsSync(surfacePath) ? readFileSync(surfacePath, "utf8") : "";
        const lines = referenceLines(surfaceText, { policy, policySource });
        if (surfaceText === "") {
          lines.unshift(`this package carries no ${SURFACE_FILE}: <${LANGUAGE_DOCS}> does`);
        }
        const rows = surfaceRows(surfaceText);
        return {
          content: [{ type: "text", text: [`eyg reference: ${rows.filter((row) => row.kind === "builtin").length} builtins, ${rows.filter((row) => row.kind === "effect").length} effects, nothing performed`, ...lines].join("\n") }],
          details: {
            gated: true,
            ran: true,
            action,
            policy,
            policySource,
            builtinCount: rows.filter((row) => row.kind === "builtin").length,
            effectCount: rows.filter((row) => row.kind === "effect").length,
            ...grantDetails,
          },
        };
      }

      const candidates = runnerCandidates(cwd, process.env);
      const runner = candidates[0];
      // The guard is not optional: a call that could not find it is refused rather than
      // run with no handler in front of the program.
      const guard = dir === null ? null : join(dir, GUARD_FILE);
      if (guard === null || !existsSync(guard)) {
        return refuseToRun(`this package ships no guard at ${GUARD_FILE}, and every call runs inside it: a call with no guard is refused rather than run unchecked. Restore the file or reinstall the package.`);
      }

      // The roots a call gets: the project's `eyg.roots` win over an inherited
      // `EYG_ALLOWED_ROOTS`, both over the working directory, and a grant in force adds
      // roots on top of the result - `resolveRoots` holds that order. They reach the
      // policy as a value in the entry this package writes, not through the environment.
      const roots = resolveRoots({ grant: grants.roots, spawner: spawnerRoots(process.env, chain.depth), project: settings.roots, env: process.env.EYG_ALLOWED_ROOTS ?? null, cwd });

      // The tool's documented contract is that "every eyg path must be absolute" - a
      // root that is not absolute is a path the policy would resolve against the cwd,
      // which may normalize outside it. Refuse the call before the run, naming the
      // offending root, so the contract is met at the argument boundary.
      const rootCheck = rootsAreAbsolute(roots);
      if (!rootCheck.ok) {
        return {
          content: [{ type: "text", text: `eyg refused: the root ${rootCheck.bad[0]} is not absolute; every root must start with / (the tool's documented contract is that every eyg path must be absolute)` }],
          isError: true,
        };
      }

      // `config` is the question a session asks the moment a call refuses and it cannot
      // tell what it would have to change: which runner a call spawns, which policy is in
      // force and which slot chose it (with the slots above it, so a session can see why
      // its own `EYG_POLICY` had no effect), which roots it gets and from where, the grants
      // still in force on this branch, the registry scopes that exist and the timeout. It
      // spawns nothing, performs no effect and asks the policy nothing, so it costs one call
      // and answers where no runner was found; what the policy decides for a given effect is
      // the question it does not answer, and its last line names `action: effects`.
      if (action === "config") {
        const slots = policySlots({
          grant: grants.policy,
          spawner: spawnerPolicy(process.env, chain.depth),
          persona: personaSlot.policy,
          project: projectPolicy,
          env: process.env.EYG_POLICY ?? null,
          packageDefault: defaultPolicy(),
        });
        const rootInfo = rootSlots({
          spawner: spawnerRoots(process.env, chain.depth),
          project: settings.roots,
          env: process.env.EYG_ALLOWED_ROOTS ?? null,
          cwd,
        });
        const lines = configLines({
          runner,
          runnerSource: (process.env.EYG_CODEMODE_RUNNER ?? "") !== "" ? "EYG_CODEMODE_RUNNER" : "the name `eyg` on PATH",
          policy,
          policySource,
          slots,
          roots: roots.split(",").map((root) => root.trim()).filter((root) => root !== ""),
          rootSource: rootInfo.source,
          rootSlotsList: rootInfo.slots,
          grantRoots: grants.roots,
          grants: grants.grants,
          scopes: registryScopes(cwd, dir),
          guard,
          timeoutMs: timeout,
          timeoutSource: params.timeout !== undefined ? "the call's own timeout argument" : (process.env.EYG_CODEMODE_TIMEOUT ?? "") !== "" ? "EYG_CODEMODE_TIMEOUT" : "the default",
          timeoutCapMs: MAX_TIMEOUT_S * 1000,
          shipped: shippedNames,
          narrowest: NARROWEST_POLICY_FILE,
        });
        return {
          content: [{ type: "text", text: lines.join("\n") }],
          details: {
            gated: true,
            ran: true,
            action,
            policy,
            policySource,
            runner,
            roots,
            ...grantDetails,
            slots,
            rootSource: rootInfo.source,
            scopes: registryScopes(cwd, dir),
            timeoutMs: timeout,
          },
        };
      }

      const ctxRoots = roots.split(",").map((root) => root.trim()).filter((root) => root !== "");
      const ctxLiteral = contextLiteral({
        roots: ctxRoots,
        cwd,
        fields: spawnerEffects(process.env, chain.depth),
        protected: hostProtectedPaths({ packageDir: dir, policyPath: policy }),
        links: scanSymlinkPaths(ctxRoots),
      });
      const spawn = async (mode: string, source: string, timeoutMs: number, precheck: boolean) =>
        runGuarded(pi, { runner, mode, guard, policy, ctx: ctxLiteral, source, cwd, signal, timeoutMs, precheck });

      // `effects` is the capability question one session keeps asking: which effects
      // the policy in force will perform. Every probe is a whole spawned program, so
      // the answer comes from the same policy that will decide the real program rather than
      // from a copy of the policy in this file. Probes are chosen by `probeArguments`
      // to fail at the host before they could change anything.
      if (action === "effects") {
        const probeTimeoutMs = Math.min(PROBE_TIMEOUT_MS, MAX_TIMEOUT_S * 1000);
        const probeRoot = roots.split(",")[0].trim();
        const rows: string[] = [];
        let probes = 0;
        const startedAt = Date.now();
        for (const name of Object.keys(POLICY_FIELDS)) {
          const field = POLICY_FIELDS[name];
          if (field === null) {
            rows.push(effectLine(name, null, "unchecked (computes over values it was given)"));
            continue;
          }
          const unprobed = UNPROBED_EFFECTS[name];
          if (unprobed !== undefined) {
            rows.push(effectLine(name, field, `unknown (${unprobed})`));
            continue;
          }
          const program = probeProgram(name, probeRoot);
          if (program === null) {
            rows.push(effectLine(name, field, "unknown (no probe argument is defined for this effect)"));
            continue;
          }
          const outcome = await spawn("run", program, probeTimeoutMs, false);
          probes = probes + 1;
          // One probe is enough to learn the binary cannot answer the question at all, in
          // which case the other rows would be the same sentence repeated.
          const cannotAnswer = outcome.result.code === 0 ? null : runnerFailureLine({ runner, mode: "run", entry: outcome.entryPath, output: outcome.out });
          if (cannotAnswer !== null) return refuseToRun(cannotAnswer);
          const verdict = classifyProbeOutput(outcome.out);
          const answer =
            verdict === "available" ? "allowed for the probe value" :
            verdict === "refused" ? "refused by the policy in force" :
            "not implemented by this runner";
          rows.push(effectLine(name, field, answer));
        }
        const text = [
          `effects under ${policy} (${policySource}), roots ${roots}: ${probes} probes in ${formatDuration(Date.now() - startedAt)} wall. An effect decided by a path was probed with a path under the first root, so \"allowed\" means the policy let it through for that value and not for every path.`,
          ...rows,
        ].join("\n");
        return {
          content: [{ type: "text", text }],
          details: { gated: true, ran: true, action, policy, policySource, runner, roots, ...grantDetails },
        };
      }

      if (action === "list_functions" || action === "describe_function") {
        const registry = buildRegistry(scopeFiles(cwd, dir), (path) => readFile(path));
        const wanted = (params.function ?? "").trim();
        if (action === "describe_function") {
          if (wanted === "") {
            return refuseToRun("describe_function needs the function name in `function`.");
          }
        }
        // Availability is re-probed here, on every registry query, rather than
        // cached for the session: the policy in force can change between calls.
        const probeTimeoutMs = Math.min(PROBE_TIMEOUT_MS, MAX_TIMEOUT_S * 1000);
        const probeRoot = roots.split(",")[0].trim();
        const availability = new Map<string, string>();
        const effectNames: string[] = [];
        for (const entry of registry.entries) {
          for (const name of entry.declared) {
            if (!effectNames.includes(name)) {
              effectNames.push(name);
            }
          }
          for (const name of entry.performed) {
            if (!effectNames.includes(name)) {
              effectNames.push(name);
            }
          }
        }
        for (const name of effectNames) {
          if (UNPROBED_EFFECTS[name] !== undefined) {
            availability.set(name, `unknown (${UNPROBED_EFFECTS[name]})`);
            continue;
          }
          if (POLICY_FIELDS[name] === null) {
            availability.set(name, "unchecked (computes over values it was given)");
            continue;
          }
          const program = probeProgram(name, probeRoot);
          if (program === null) {
            availability.set(name, "unknown (no probe argument is defined for this effect)");
            continue;
          }
          const probed = await spawn("run", program, probeTimeoutMs, false);
          const verdict = classifyProbeOutput(probed.out);
          if (verdict === "refused") {
            availability.set(name, "refused by the policy in force");
          } else if (verdict === "unavailable") {
            availability.set(name, "not implemented by this runner");
          } else {
            availability.set(name, "available");
          }
        }
        const effectText = (entry: RegistryEntry) => {
          const names = [...entry.declared, ...entry.performed.filter((name) => !entry.declared.includes(name))];
          return names.map((name) => `${name} (${availability.get(name) ?? "unknown"})`).join(", ");
        };

        if (action === "describe_function") {
          const match = registry.entries.filter((entry) => entry.name === wanted);
          if (match.length === 0) {
            return {
              content: [
                {
                  type: "text",
                  text:
                    `eyg describe_function: ${wanted} is not in the registry in ` +
                    `${registryScopes(cwd, dir).map((scope) => scope.dir).join(", ")}`,
                },
              ],
              details: { gated: true, ran: true, action, policy, policySource, runner, roots, ...grantDetails },
            };
          }
          const entry = match[0];
          const lines = [
            `eyg describe_function: ${entry.name} in ${formatDuration(Date.now() - startedAt)} wall`,
            `  scope: ${entry.scope}`,
            `  owner: ${scopeOwner(entry.scope)}`,
            `  module: ${entry.path}`,
            `  signature: ${entry.signature ?? "(not declared)"}`,
            `  description: ${entry.description ?? "(not declared)"}`,
            `  effects: ${effectText(entry) || "(none)"}`,
            `  body performs: ${entry.performed.join(", ") || "(none)"}`,
          ];
          for (const problem of entry.mismatch) {
            lines.push(`  registry error: ${problem}`);
          }
          lines.push(
            "",
            "Bind it with libraries: [\"" + entry.name + "\"] and call `<name>_lib.<function>`;",
            "availability above is advisory - the probe just ran against " + policy + ", and a run whose effect is refused",
            "still goes ahead and gets the ordinary Error(\"... denied by policy: ...\") value.",
          );
          return {
            content: [{ type: "text", text: lines.join("\n") }],
            details: {
              gated: true,
              ran: true,
              action,
              function: wanted,
              policy,
              policySource,
              runner,
              roots,
              ...grantDetails,
              availability: Object.fromEntries(availability),
            },
          };
        }

        const header =
          `eyg list_functions: ${registry.entries.length} function${registry.entries.length === 1 ? "" : "s"}` +
          ` in ${formatDuration(Date.now() - startedAt)} wall`;
        const lines = [header];
        if (registry.entries.length > 0) {
          lines.push(
            "",
            "scopes read in order, first match wins: " +
              registryScopes(cwd, dir).map((scope) => `${scope.name} ${scope.dir}`).join(", "),
            "this tool never writes a registry scope; a function-set is one .eyg module with a",
            "`let metadata = {name, description, signature, effects}` record, written by whoever",
            "needs it with ordinary effects.",
            ...registryScopeLegend(),
            "",
          );
          for (const entry of registry.entries) {
            lines.push(`${entry.name}  [${entry.scope}] ${entry.path}`);
            if (entry.scope !== "package") {
              lines.push(`  owner: ${scopeOwner(entry.scope)}`);
            }
            lines.push(`  signature: ${entry.signature ?? "(not declared)"}`);
            lines.push(`  description: ${entry.description ?? "(not declared)"}`);
            lines.push(`  effects: ${effectText(entry) || "(none)"}`);
            for (const problem of entry.mismatch) {
              lines.push(`  registry error: ${problem}`);
            }
            lines.push("");
          }
        }
        for (const error of registry.errors) {
          lines.push(`registry error: ${error}`);
        }
        if (registry.entries.length === 0) {
          lines.push(
            "",
            "no function-set is in the registry yet. Write one as a module with a",
            "`let metadata = {name: \"...\", description: \"...\", signature: \"...\", effects: [\"...\"]}`",
            "record under <cwd>/.pi/eyg-functions/ or $HOME/.pi/eyg-functions/, then bind it",
            "with libraries: [\"<name>\"].",
          );
        }
        lines.push(
          "",
          "availability is advisory: it was re-probed against " + policy + " for this listing,",
          "and running a function whose effect is refused is not blocked - the refusal is the",
          "ordinary Error(\"<field> denied by policy: ...\") value inside the program.",
        );
        return {
          content: [{ type: "text", text: lines.join("\n") }],
          details: {
            gated: true,
            ran: true,
            action,
            policy,
            policySource,
            runner,
            roots,
            ...grantDetails,
            scopes: registryScopes(cwd, dir),
            availability: Object.fromEntries(availability),
            errors: registry.errors,
          },
        };
      }

      // Libraries and registry functions bind the same way: an `import` of the
      // module's absolute path, bound as `<name>_lib`. A name that resolves in
      // no scope is refused rather than ignored, because the program the user
      // sees would otherwise fail on an unbound name for a reason they cannot
      // act on.
      const prelude: string[] = [];
      for (const name of params.libraries ?? []) {
        const file = functionSource(name, cwd, dir);
        if (file === null) {
          return refuseToRun(
            `no module named ${name} is shipped in this package or in the registry scopes ` +
              `${registryScopes(cwd, dir).map((scope) => scope.dir).join(", ")}. ` +
              "List the registry with action list_functions, or write the program without it.",
          );
        }
        prelude.push(`let ${name}_lib = import ${JSON.stringify(file)}\n`);
      }
      // The bindings this session's branch and the two variable directories keep. Each
      // is aliased into the program by name, so a call sees it without asking: a file
      // scope's binding is its module imported and the name taken from it, a session
      // binding is its source text inline. Either way this call evaluates it, which is
      // what makes a kept binding answer with what its source computes now rather than
      // with what it computed when it was written.
      const kept = keptBindings(ctx, cwd);
      for (const binding of kept.bindings) {
        prelude.push(`${variablePrelude(binding)}\n`);
      }
      const code = `${prelude.join("")}${params.code}`;

      // One host per call. The guard names every effect, so a program that installs its own
      // `handle` clause is refused before anything runs. Such a clause cannot widen what the
      // policy allows - boundary fact 5 of `docs/world/entities/host.guard-boundary.md` - but
      // it can answer the program instead of asking the host, and that is the boundary this
      // package exists to hold. The question goes to the binary's parser rather than to a
      // text scan, so the word `handle` in a string, or a function named `handle`, is not a
      // refusal, and the refused labels come back named. A runner that cannot answer the
      // question stops the call: a program whose effects were not checked is not run.
      const parsed = await pi.exec(runner, parseArguments(code), { signal, timeout: PARSE_TIMEOUT_MS, cwd });
      if (parsed.code !== 0) {
        const why = [parsed.stdout, parsed.stderr].filter((text) => text !== "").join("\n").trim() || "no output";
        return refuseToRun(parseFailureRefusal({ code: parsed.code, output: why }));
      }
      let tree: unknown = null;
      try {
        tree = JSON.parse(parsed.stdout);
      } catch {
        return refuseToRun(`the program was not run: the parse of it came back as something that is not JSON, so its effects could not be checked.`);
      }
      const handled = handledEffectLabels(tree);
      if (handled.length > 0) {
        return refuseToRun(handledEffectRefusal(handled));
      }

      const spawnResult = await spawn(mode, code, timeout, true);
      // A mis-shaped ask never reaches the run, so it never spends the spawn cap answering
      // nothing: the check of the entry this package wrote named the mis-shape instead.
      if (spawnResult.skipped) {
        return refuseToRun(spawnResult.checkProblem.join("\n"));
      }
      const result = spawnResult.result;
      const out = spawnResult.out;
      const duration = formatDuration(spawnResult.durationMs);
      const status = result.killed ? `timed out after ${Math.round(timeout / 1000)} s in ${duration} wall` : result.code === 0 ? `ran in ${duration} wall` : `exit ${result.code} in ${duration} wall`;

      // A refusal is the ask. The model sees what was refused, where, and the exact
      // grant that would have allowed it - and that only the operator can make it,
      // because the tool has no field through which a program could widen itself.
      const refusals = refusalHints(out);
      const asks: string[] = [];
      for (const hint of refusals) {
        for (const line of suggestGrant(hint, { roots, policy })) {
          if (!asks.includes(line)) asks.push(line);
        }
      }
      // What the guard refused, whether or not the program showed it: the entry wrote the
      // record file after the guarded body, so a program that bound a refusal to `_` and
      // printed nothing still gets these refusals named back. Only the ones the program
      // never reported become rows, so a program that printed its own refusal is not asked
      // about twice.
      const recorded = refusalRecordLines(spawnResult.recordText).map((row) => recordedRefusalHint(row));
      const swallowed = swallowedRefusals(recorded, refusals);
      // An invented builtin is the other failure this tool can answer: the runner's own
      // hint says "check the builtin name against the builtins reference" and names no
      // path, which a session that cannot read outside its roots cannot act on.
      const invented = builtinErrors(out);
      const hints = builtinHintRows(invented).map((row) => row.map((segment) => segment.text).join(""));
      // A run that failed because the binary has no such command is not a program error,
      // and the fix is an install, not a rewrite of the program.
      const cannotRun = result.code === 0 ? null : runnerFailureLine({ runner, mode, entry: spawnResult.entryPath, output: out });
      // The other thing a failed eval-mode call can mean: eval performs no effect at all,
      // so the guard's own re-perform of a permitted effect has no host under it.
      const evalHint = mode === "eval" && result.code !== 0 && /unhandled effect/.test(out)
        ? "eval performs nothing: the CLI's eval mode has no host for any effect, so a program that performs one gets this error. Use action run for a program that performs an effect."
        : null;
      // A run that hit the cap and printed nothing is the other shape of a silent call: the
      // check of the entry already caught the type family, so what is left is a program that
      // prints only when it ends. Both causes are named rather than guessed at, and the effect
      // rows are the fix for one of them.
      const silentTimeout = result.killed && out.trim() === ""
        ? `the run answered nothing before the cap. Either it runs long and prints only when it ends, or its types do not line up and the CLI's error report prints nothing at all because it walks the whole interpreter state - re-check the ask against the effect row in ${SURFACE_FILE}`
        : null;

      // A kept binding whose module cannot be read aborts every later call that names
      // it, and the runner's abort names the file but not the fix.
      const broken = variableImportProblems(out, kept.modulePaths);

      // `extern`: keep this program's own bindings. Only their source text is kept, so a
      // binding that reads the clock, a file or the environment answers fresh on the call
      // that uses it. A session scope is a record on this session's branch, which is what
      // a fork or a `/tree` jump replays. A file scope is kept by a second program that
      // performs `MakeDirectory` and `WriteFile`, so the policy in force decides that
      // write exactly as it decides any other, and a refusal is reported as the refused
      // effect it is, with the grant that would have allowed it.
      const outcomes: VariableOutcome[] = [];
      const externRows: string[] = [];
      let externProgram: string | null = null;
      let externAnswer = "";
      if (extern !== null) {
        if (result.code !== 0 || result.killed) {
          externRows.push(`nothing kept: the program exited ${result.code}${result.killed ? " (timed out)" : ""}, so its bindings were not written`);
        } else {
          const existing = fileVariableBindings(cwd).bindings.filter((binding) => binding.scope === extern).map((binding) => binding.name);
          const home = process.env.HOME === undefined ? null : process.env.HOME;
          const wanted = externBindings({ source: params.code, existing, scope: extern, cwd, home });
          for (const refusal of wanted.refused) {
            externRows.push(`not kept: ${refusal.name} - ${refusal.problem}`);
          }
          for (const problem of wanted.problems) {
            externRows.push(`not kept: ${problem}`);
          }
          if (wanted.keep.length > 0 && extern === "session") {
            for (const binding of wanted.keep) {
              pi.appendEntry(VARIABLE_ENTRY, { op: "define", name: binding.name, source: binding.source });
              outcomes.push({ name: binding.name, scope: extern, path: null, written: true, problem: null });
            }
          } else if (wanted.keep.length > 0) {
            const target = variableDir(extern, { cwd, home });
            if (target === null) {
              externRows.push(`not kept: no home directory is set, so ${extern} scope has no directory to write in`);
            } else {
              const files = wanted.keep.map((binding) => ({ path: join(target, `${binding.name}.eyg`), contents: variableModule(binding) }));
              externProgram = variableWriteProgram({ dir: target, files });
              const wrote = await spawn("run", externProgram, timeout, false);
              externAnswer = wrote.out;
              const denied = refusalHints(wrote.out);
              for (const hint of denied) {
                for (const line of suggestGrant(hint, { roots, policy })) {
                  if (!asks.includes(line)) asks.push(line);
                }
              }
              // Read the scope back the way every other call reads it - in the host, with
              // no effect - because the printed rows only show what the program said, and
              // a policy that refuses the printing hides a refused write.
              const present = files.filter((file) => existsSync(file.path)).map((file) => file.path);
              outcomes.push(
                ...variableWriteOutcomes({
                  scope: extern,
                  keep: wanted.keep,
                  files,
                  output: wrote.out,
                  present,
                  code: wrote.result.code,
                  killed: wrote.result.killed,
                }),
              );
            }
          }
        }
      }
      const text = [
        `eyg ${mode}: ${status}`,
        out,
        cannotRun === null ? "" : cannotRun,
        evalHint === null ? "" : evalHint,
        silentTimeout,
        broken.join("\n"),
        kept.problems.concat(kept.shadows).join("\n"),
        swallowedRows(swallowed, { roots, policy }).join("\n"),
        asks.join("\n"),
        hints.join("\n"),
        externRows.join("\n"),
        externAnswer === "" ? "" : [`keeping ${extern} bindings answered:`, externAnswer].join("\n"),
      ].filter((part) => part !== "").join("\n");
      return {
        content: [{ type: "text", text }],
        details: {
          gated: true,
          ran: true,
          mode,
          policy,
          policySource,
          runner,
          argv: [mode, spawnResult.entryPath],
          entry: spawnResult.entryPath,
          exit: result.code,
          killed: result.killed,
          truncated: result.truncated,
          timeoutMs: timeout,
          durationMs: spawnResult.durationMs,
          duration,
          roots,
          ...grantDetails,
          refusals,
          swallowed,
          refusalRecord: spawnResult.recordText,
          builtins: invented,
          prelude: prelude.map((line) => line.trim()),
          kept: kept.bindings.map((binding) => `${binding.name} (${binding.scope})`),
          extern,
          externProgram,
          variables: outcomes,
        },
      };
    },
  }));

  // A second pi session, started by this one, that can do nothing this session could
  // not already do: the same channel, a policy this project's settings name or a
  // policy this package ships, and roots inside the roots this session has. The child
  // is started as argv with no shell in between, in this working directory, with only
  // the `eyg` tool declared, so delegating work cannot smuggle in reach or a shell.
  pi.registerTool(defineTool({
    name: "eyg_subagent",
    label: "EYG subagent",
    description: [
      "Spawn one pi subagent session in this working directory and report what it did.",
      "The child works only through the tools you name: `eyg` always, plus `read` if you",
      "give it. Every effect it performs is decided by a host policy module before the",
      "host performs it, exactly as yours are, and it has no bash, edit or write. It sees",
      "this project's files and none of this conversation, so `task` must carry the paths,",
      "what to do and what to report.",
      "You bound it in three places: `roots` to a slice of the roots this session has;",
      "`effects` to the effects it may perform, enforced by the `spawner-effects` policy,",
      "which is the agent-roots policy narrowed to those fields, so a name you omit is",
      "refused; and `max_calls` to the eyg calls it may spend, after which it is refused",
      "and told to report what it has. `policy` may only be a policy this package ships.",
      "A subagent narrows your reach and never widens it: it cannot be given a root, an",
      "effect or a tool you do not have, and a grant the operator made with /eyg-grant",
      "covers the session the operator is in, not a child session.",
      "You get back the child's final message, one line per eyg call it made, and every",
      "refusal its policy answered - the refusals are how you learn where its boundary was.",
      "A session that is itself a subagent cannot spawn one: the tree is one level deep.",
      `Pass \`timeout\` in SECONDS for the whole child session (default ${SUBAGENT_DEFAULT_TIMEOUT_S}, at most ${SUBAGENT_MAX_TIMEOUT_S}).`,
    ].join(" "),
    promptSnippet: "Spawn one pi subagent bounded in tools, effects, roots and calls",
    promptGuidelines: [
      "Use eyg_subagent for a self-contained chunk of work - a search over many files, a mechanical edit set - that you can state completely in `task`; the child sees no part of this conversation.",
      "Name the child's roots inside the roots this session has; expect the call to be refused and the outside root named back when you do not.",
      "Name `effects` as the shortest list the task needs, and include StandardOut if you want the child to print anything; a search needs `Search` named, since the guard decides that walk through its own `search` field.",
      "Do not grant the child `read` to give it reach: `read` is pi's own tool, no policy decides it, and it hands the child this session's read reach. The default child tool list is `eyg` alone.",
      "Give `max_calls` when the task is a survey rather than a task with a known end; a child stopped by its budget reports what it found.",
      "Never spawn a subagent to get past a refusal: the child is bounded by your reach, and a grant you hold does not reach it. Ask the operator for the grant and do the work yourself.",
      "Read the child's refusals in the result before deciding what to do next: each one names the field, what the policy was given (a path, or nothing when the policy refuses the effect itself) and the policy that refused it.",
      "A subagent session costs a model run of its own: one spawn per chunk of work, not one per question.",
    ],

    parameters: Type.Object({
      task: Type.String({
        description: "What the child should do, completely: the absolute paths it may touch, the work, and what to report back. It sees this project's files and none of this conversation.",
      }),
      policy: Type.Optional(
        Type.String({
          description: "Name a policy this package ships (`agent-roots`, `deny-all`) for the child. An absolute module path is refused: it must be a policy this package authored, not one you wrote. An `effects` list is enforced by the `spawner-effects` policy, which is agent-roots narrowed, so it combines only with agent-roots.",
        }),
      ),
      tools: Type.Optional(
        Type.Array(
          Type.String({
            description: "Tools the child session gets. Only `eyg` and `read` may be named and `eyg` must be among them: a child whose only tool is `read` would be a session no policy module decides. `read` is pi's own tool and is not decided by a policy, so granting it hands the child this session's read reach. Default: `eyg` alone.",
          }),
        ),
      ),
      effects: Type.Optional(
        Type.Array(
          Type.String({
            description: 'Effect names the child may perform, e.g. ["ReadFile","Search","StandardOut"]. Each must be an effect the policy in force already performs for this session, and the list is enforced by the spawner-effects policy - agent-roots narrowed to those fields - so every name you omit is refused and no name can open the network. `Search` is decided by its own `search` field, so naming `ReadFile` does not let a child search. DecodeJSON, EYGParse, Hash and Sign are not policy fields and no policy can forbid them, so naming or omitting them changes nothing. Omit the list to leave the child its policy\'s whole surface.',
          }),
        ),
      ),
      max_calls: Type.Optional(
        Type.Number({
          description: "How many eyg calls the child may make before it is refused and told to report what it has. 0 means think and report, do not call. No limit by default.",
        }),
      ),
      roots: Type.Optional(
        Type.Array(
          Type.String({
            description: "Absolute roots for the child, each one already under a root this session has. Omit to give it the roots this session has.",
          }),
        ),
      ),
      timeout: Type.Optional(
        Type.Number({
          description: `Wall time for the whole child session in SECONDS: default ${SUBAGENT_DEFAULT_TIMEOUT_S}, at most ${SUBAGENT_MAX_TIMEOUT_S}.`,
        }),
      ),
    }),

    renderCall: (args, theme, context) => {
      const lines = subagentCallLines(args, context.expanded);
      return new Text(lines.map((line) => paint(theme, line)).join("\n"), 0, 0);
    },

    renderResult: (result, options, theme, context) => {
      const measured = context.durationMs ?? (result.details && typeof result.details.durationMs === "number" ? result.details.durationMs : undefined);
      const startedAt = context.state && typeof context.state.startedAt === "number" ? context.state.startedAt : undefined;
      if (options.isPartial && startedAt !== undefined) {
        const rows = [[{ tone: "warning", text: `subagent session running, ${formatDuration(Date.now() - startedAt)} so far` }]];
        return new Text(rows.map((line) => paint(theme, line)).join("\n"), 0, 0);
      }
      const rows = subagentResultRows(result, options.expanded, measured);
      return new Text(rows.map((line) => paint(theme, line)).join("\n"), 0, 0);
    },

    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      const startedAt = Date.now();
      const cwd = ctx.cwd || process.cwd();
      const dir = packageDir();
      const chain = policyChain(pi, ctx, dir);
      if (chain.error !== null) {
        return refuseToRun(chain.error);
      }
      if (chain.depth >= 1) {
        return refuseToRun(
          `this session is itself a subagent (depth ${chain.depth}), and a subagent gets no children: the tree this package spawns is one level deep. Do the work here, or report what you found to the session that started you.`,
        );
      }
      const task = (params.task ?? "").trim();
      if (task === "") {
        return refuseToRun("task must say what the child should do and what to report: it sees this project's files and none of this conversation.");
      }

      // What the child may run under: the policy this session's settings name, or a
      // policy this package ships. A grant the operator made here is deliberately not
      // read - it covers calls in the session the operator said yes in, so a one-call
      // grant cannot be spent over and over by a child with no call limit.
      const shippedNames = shippedPolicies(dir);
      const argumentPolicy = params.policy === undefined ? null : argumentPolicyPath(params.policy, dir);
      if (params.policy !== undefined && argumentPolicy === null) {
        return refuseToRun(
          `the child's policy may only be a policy this package ships (${shippedNames.join(", ") || "none"}), not a module of your own choosing: got ${params.policy}. ` +
            "A wider policy is the operator's to give: /eyg-grant in this session, eyg.policy in the project settings, or EYG_POLICY.",
        );
      }
      // The persona the launcher of this session named, read the same way the main
      // call reads it: a value that cannot be resolved refuses the spawn rather than
      // handing the child a wider boundary nobody asked for.
      const personaSlot = personaPolicy(process.env, dir, cwd);
      if (personaSlot.problem !== null) {
        return refuseToRun(personaSlot.problem);
      }
      const child = resolvePolicy({
        argument: argumentPolicy,
        persona: personaSlot.policy,
        project: chain.projectPolicy,
        env: process.env.EYG_POLICY ?? null,
        packageDefault: defaultPolicy(),
      });
      // The same narrowing rule as a call's own `policy` argument: a spawner may send a
      // child under the policy this session's settings name or under the narrowest one
      // shipped, never under a wider one the operator did not choose.
      if (child.refusedArgument !== null && child.refusedArgument !== undefined) {
        return refuseToRun(
          `the child's policy may only narrow: ${child.refusedArgument} is not the policy this session runs under (${child.policy} from ${child.source}) and is not the narrowest shipped policy (${NARROWEST_POLICY_FILE}), so it would widen the child. ` +
            "A wider policy is the operator's to give: /eyg-grant in this session, eyg.policy in the project settings, or EYG_POLICY.",
        );
      }
      const childPolicy = child.policy ?? "";
      if (childPolicy === "") {
        return refuseToRun(
          "no policy module was configured for the child and this package ships no policy. Set eyg.policy in the project settings, set EYG_POLICY to an absolute path, or name a policy.",
        );
      }
      if (!childPolicy.startsWith("/") || !existsSync(childPolicy)) {
        return refuseToRun(`the child's policy module was not found: ${childPolicy}`);
      }

      // The boundary the child gets sits inside the boundary this session has, grant
      // roots excluded for the same reason the granted policy is.
      const parentRoots = resolveRoots({ project: chain.settings.roots, env: process.env.EYG_ALLOWED_ROOTS ?? null, cwd }).split(",");
      const requested = params.roots === undefined || params.roots.length === 0 ? parentRoots : params.roots;
      const badRoot = requested.find((root) => typeof root !== "string" || !root.startsWith("/"));
      if (badRoot !== undefined) {
        return refuseToRun(`every roots entry must be an absolute path, got ${badRoot}`);
      }
      const inside = rootsInside(requested, parentRoots);
      if (!inside.ok) {
        return refuseToRun(
          `the child's roots must be inside the roots this session has (${parentRoots.join(", ")}); these are outside: ${inside.outside.join(", ")}. ` +
            "A subagent narrows your reach, it does not widen it: a root you do not have is the operator's /eyg-grant to give, and a grant is given to this session, not to a child.",
        );
      }
      const childRoots = requested;

      // The child's tools: the allowlist, `eyg` required, and never a tool this
      // session does not have itself. `read` is pi's own tool and no policy decides it,
      // so granting it hands the child this session's read reach - which is why the
      // default is one tool and the allowlist is two names.
      const parentTools = typeof pi.getActiveTools === "function" ? pi.getActiveTools() : null;
      const given = childTools(params.tools === undefined ? ["eyg"] : params.tools, parentTools);
      if (given.unknown.length > 0) {
        return refuseToRun(
          `the child's tools may only be ${CHILD_TOOL_ALLOWLIST.join(", ")}; these are not: ${given.unknown.join(", ")}. ` +
            "A child with bash, edit or write is a session whose effects this package does not check.",
        );
      }
      if (given.withoutEyg) {
        return refuseToRun(`the child's tools must include eyg: with only ${given.tools.join(", ") || "nothing"} the child would work through tools no policy module decides.`);
      }
      if (given.parentMissing.length > 0) {
        return refuseToRun(
          `a child cannot be given a tool this session does not have: ${given.parentMissing.join(", ")} is not active here. ` +
            "A subagent narrows your reach, it does not hand out tools you were not given.",
        );
      }

      // The effect allowlist. Effect names come in; policy fields go out to the policy,
      // where they arrive as `ctx.fields`. The four unchecked effects are outside every
      // policy, and three names are refused here rather than left for the child to
      // discover, because the narrowing policy keeps the plain refusals its base policy
      // gives them.
      const requestedEffects = params.effects === undefined ? [] : params.effects;
      const mapped = effectFieldsFor(requestedEffects);
      if (mapped.unknown.length > 0) {
        return refuseToRun(
          `effects must be effects the CLI can name: not ${mapped.unknown.join(", ")}. ` +
            'The `eyg` tool\'s action "reference" prints the whole surface with the field that decides each one.',
        );
      }
      const namedNever = requestedEffects.filter((name) => SPAWNER_POLICY_NEVER.includes(name));
      if (namedNever.length > 0) {
        return refuseToRun(
          `an effect allowlist removes reach, it does not add it: policies/${NARROWING_POLICY}.eyg keeps the plain refusals ${BASE_POLICY}.eyg gives ${SPAWNER_POLICY_NEVER.join(", ")}, allowlist or not. ` +
            `Names it cannot grant: ${namedNever.join(", ")}. Ask the operator for a policy that has them (/eyg-grant, eyg.policy, EYG_POLICY) instead.`,
        );
      }
      const namedNoop = requestedEffects.filter((name) => SPAWNER_POLICY_NOOP.includes(name) || mapped.unchecked.includes(name));
      const checkedEffects = requestedEffects.filter((name) => !SPAWNER_POLICY_NOOP.includes(name) && !mapped.unchecked.includes(name));
      const effectFields = effectFieldsFor(checkedEffects).fields;

      // An allowlist is enforced by the narrowing policy this package ships, which is
      // the base policy with an allowlist over its fields. It may only replace the base
      // policy: replacing a policy this project made narrower would widen it.
      const narrowingPolicy = dir === null ? null : shippedPolicyPath(NARROWING_POLICY, dir);
      const basePolicy = dir === null ? null : shippedPolicyPath(BASE_POLICY, dir);
      if (checkedEffects.length > 0) {
        if (narrowingPolicy === null || !existsSync(narrowingPolicy)) {
          return refuseToRun(`this package ships no policies/${NARROWING_POLICY}.eyg, so an effect allowlist could not be enforced: omit effects, or restore the policy.`);
        }
        if (childPolicy !== basePolicy) {
          return refuseToRun(
            `an effect allowlist is enforced by policies/${NARROWING_POLICY}.eyg, the ${BASE_POLICY} policy with an allowlist over its fields, and this child's policy resolves to ${childPolicy} (${child.source}). ` +
              `Replacing a policy the project made narrower with the narrowing policy would widen it, so effects combines with ${BASE_POLICY} only: omit effects to let the child run under ${childPolicy}, or ask the operator for eyg.policy ${BASE_POLICY}.`,
          );
        }
      }

      // The list is then checked against the reach this session actually has, with the
      // same probe `action: effects` answers with. A field this session's own policy
      // refuses would not widen the child - the policy can only take fields away - but
      // naming it would spend the child's calls on a refusal nobody could act on.
      const effectNotes: string[] = [];
      if (checkedEffects.length > 0) {
        const parent = resolvePolicy({
          grant: chain.grants.policy,
          spawner: spawnerPolicy(process.env, chain.depth),
          persona: personaSlot.policy,
          project: chain.projectPolicy,
          env: process.env.EYG_POLICY ?? null,
          packageDefault: defaultPolicy(),
        });
        const parentPolicy = parent.policy ?? "";
        const reachableRoots = resolveRoots({ grant: chain.grants.roots, project: chain.settings.roots, env: process.env.EYG_ALLOWED_ROOTS ?? null, cwd });
        const candidates = runnerCandidates(cwd, process.env);
        const guard = dir === null ? null : join(dir, GUARD_FILE);
        if (guard === null || !existsSync(guard)) {
          return refuseToRun(`this package ships no guard at ${GUARD_FILE}, and an effect allowlist is checked by asking the policy in force what it performs inside that guard: omit effects, or restore the file.`);
        }
        // A probe is a call like any other: the guard, the policy in force, this session's
        // roots in its ctx. Probing with no roots would ask the policy what it allows with
        // nothing allowed, and answer that.
        const probeRoots = reachableRoots.split(",").map((root) => root.trim()).filter((root) => root !== "");
        const probeCtx = contextLiteral({
          roots: probeRoots,
          cwd,
          fields: [],
          protected: hostProtectedPaths({ packageDir: dir, policyPath: parentPolicy }),
          links: scanSymlinkPaths(probeRoots),
        });
        const runner = candidates[0];
        const probeRoot = probeRoots[0] ?? "";
        const performed: string[] = [];
        for (const name of checkedEffects) {
          const field = POLICY_FIELDS[name];
          if (typeof field !== "string") continue;
          if (UNPROBED_EFFECTS[name] !== undefined) {
            effectNotes.push(`${name}: not probed (${UNPROBED_EFFECTS[name]}), so the policy's own rule for it stands`);
            if (!performed.includes(field)) performed.push(field);
            continue;
          }
          const program = probeProgram(name, probeRoot);
          if (program === null) {
            effectNotes.push(`${name}: no probe argument is defined, so its availability was not checked`);
            continue;
          }
          const probed = await runGuarded(pi, { runner, mode: "run", guard, policy: parentPolicy, ctx: probeCtx, source: program, cwd, signal: null, timeoutMs: PROBE_TIMEOUT_MS });
          if (probed.result.code !== 0) {
            const cannotAnswer = runnerFailureLine({ runner, mode: "run", entry: probed.entryPath, output: probed.out });
            if (cannotAnswer !== null) {
              return refuseToRun(
                `an effect allowlist is checked by asking the policy in force what it performs, and this session cannot ask it. ${cannotAnswer} ` +
                  "Omit effects to spawn the child under its policy un-narrowed.",
              );
            }
          }
          if (classifyProbeOutput(probed.out) === "refused") continue;
          if (!performed.includes(field)) performed.push(field);
        }
        const outside = fieldsOutside(effectFields, performed);
        if (!outside.ok) {
          return refuseToRun(
            `this session's own policy (${parentPolicy}, ${parent.source}) refuses ${outside.outside.join(", ")} for the roots it has, so naming it in a child's allowlist asks the child for reach you do not have. ` +
              `Fields it performs for those roots: ${performed.join(", ") || "none"}. A wider policy is the operator's to give: /eyg-grant here, eyg.policy in the project settings, or EYG_POLICY.`,
          );
        }
      }
      if (namedNoop.length > 0) {
        effectNotes.push(`${namedNoop.join(", ")}: no policy can forbid it (DecodeJSON, EYGParse, Hash, Sign) or the answer is the same named or not (Env), so naming it changes nothing`);
      }

      // The call budget, passed to the child as a marker and spent there by the
      // child's own copy of this tool, because pi has no flag that caps a session's
      // calls and only the session knows how many it has made.
      const maxCalls = params.max_calls === undefined || params.max_calls === null ? null : params.max_calls;
      if (maxCalls !== null && (!Number.isInteger(maxCalls) || maxCalls < 0)) {
        return refuseToRun(`max_calls must be a whole number of eyg calls (0 means the child may not call at all), got ${params.max_calls}`);
      }

      // The child is a pi session like this one. `pi` on PATH is the assumption,
      // `EYG_CODEMODE_PI` names it when PATH does not carry it.
      const binary = typeof process.env.EYG_CODEMODE_PI === "string" && process.env.EYG_CODEMODE_PI !== "" ? process.env.EYG_CODEMODE_PI : "pi";
      const wantedSeconds = params.timeout ?? SUBAGENT_DEFAULT_TIMEOUT_S;
      const timeout = Math.min(Math.max(Math.trunc(wantedSeconds * 1000), MIN_TIMEOUT_MS), SUBAGENT_MAX_TIMEOUT_S * 1000);
      // The child's model is the session's model, qualified with its provider. A bare id
      // is ambiguous when two authenticated providers serve the same name, and pi answers
      // the spawn with `Model "x" is ambiguous across providers` - the child writes no
      // transcript and the parent sees `exit 1` in a second (@measured 2026-11-30 by three
      // `eyg_subagent` calls in the delegator persona pass).
      const model = ctx.model && typeof ctx.model.id === "string"
        ? (typeof ctx.model.provider === "string" && ctx.model.provider !== "" ? `${ctx.model.provider}/${ctx.model.id}` : ctx.model.id)
        : null;
      const argv = childArgv({
        task,
        model,
        trusted: typeof ctx.isProjectTrusted === "function" ? ctx.isProjectTrusted() : false,
        tools: given.tools,
      });

      // `pi.exec` takes no `env`, so the child's boundary is set on this process for
      // the spawn and restored after it, as a checked run does for the roots. The depth
      // marker is what makes the child read `EYG_SUBAGENT_POLICY`, those roots, the
      // effect allowlist and the call budget as a spawner's word rather than its
      // project's.
      const runPolicy = checkedEffects.length > 0 && narrowingPolicy !== null ? narrowingPolicy : childPolicy;
      const policySource = checkedEffects.length > 0 ? `${child.source} narrowed to the fields named` : child.source;
      const overrides: Record<string, string> = childEnvOverrides({ policy: runPolicy, roots: childRoots.join(","), depth: chain.depth + 1, effects: effectFields, maxCalls });
      const previous: Record<string, string | undefined> = {};
      for (const key of Object.keys(overrides)) {
        previous[key] = process.env[key];
        process.env[key] = overrides[key] as string;
      }
      let result;
      try {
        result = await pi.exec(binary, argv, { signal, timeout, cwd });
      } catch (error) {
        return refuseToRun(
          `could not start the child session with \`${binary}\`: ${error instanceof Error ? error.message : String(error)}. ` +
            "Set EYG_CODEMODE_PI to the absolute path of the pi CLI.",
        );
      } finally {
        for (const key of Object.keys(overrides)) {
          if (previous[key] === undefined) {
            delete process.env[key];
          } else {
            process.env[key] = previous[key] as string;
          }
        }
      }

      const calls = childCalls(result.stdout + "\n" + result.stderr);
      const answer = childAnswer(result.stdout);
      const refusals: { field: string; value: string | null }[] = [];
      for (const call of calls) {
        for (const hint of call.refusals) {
          if (!refusals.some((seen) => seen.field === hint.field && seen.value === hint.value)) refusals.push(hint);
        }
      }
      const durationMs = Date.now() - startedAt;
      const duration = formatDuration(durationMs);
      // A killed child writes no final message, so the status line is the only thing the
      // parent has: it names the two levers, since the default wall is what usually stops a
      // child that was given more calls than it could spend in it.
      const status = result.killed
        ? `timed out after ${Math.round(timeout / 1000)} s in ${duration} wall, so the child wrote no final message: name a larger timeout (at most ${SUBAGENT_MAX_TIMEOUT_S} s) or a smaller task on the next spawn`
        : result.code === 0
          ? `answered in ${duration} wall`
          : `exit ${result.code} in ${duration} wall`;
      const details = {
        gated: true,
        ran: true,
        depth: chain.depth,
        childDepth: chain.depth + 1,
        task,
        policy: runPolicy,
        policySource,
        basePolicy: checkedEffects.length > 0 ? childPolicy : null,
        tools: given.tools,
        parentTools,
        effects: checkedEffects,
        effectFields,
        effectNotes,
        maxCalls,
        roots: childRoots.join(","),
        parentRoots: parentRoots.join(","),
        binary,
        argv,
        exit: result.code,
        killed: result.killed,
        truncated: result.truncated,
        timeoutMs: timeout,
        durationMs,
        duration,
        calls,
        refusals,
        answer,
      };
      const asks = childRefusalRows(details).map((row) => row.map((segment) => segment.text).join(""));
      const stderr = (result.stderr ?? "").trim();
      const budgetLine = maxCalls === null ? "call budget: none" : `call budget: ${maxCalls}${calls.some((call) => call.budget !== null) ? ", spent" : ", not spent"}`;
      const text = [
        `eyg_subagent: ${status}`,
        `child under ${runPolicy} (${policySource}), roots ${childRoots.join(", ")}, tools ${given.tools.join(", ")}, ${budgetLine}. Its policy comes from this session's settings or a shipped policy; a grant made here does not reach it.`,
        `child's final message:\n${answer === "" ? "(the child left no final message)" : answer}`,
        `child eyg calls: ${calls.length}${calls.length === 0 && stderr !== "" ? ` (stderr: ${stderr.split("\n").slice(-5).join(" | ")})` : ""}`,
        ...calls.map((call, index) => `  ${index + 1}. under ${call.policy ?? "?"} (${call.policySource ?? "?"}) roots ${call.roots ?? "?"} exit ${call.exit ?? "?"}${call.budget !== null ? ` out of calls (budget ${call.budget})` : ""}${call.refusals.length > 0 ? ` refused ${call.refusals.map(describeRefusal).join(", ")}` : ""}`),
        ...(effectFields.length > 0 ? [`effects the child was given: ${effectFields.join(", ")}`] : []),
        ...effectNotes.map((note) => `note: ${note}`),
        ...asks,
      ].join("\n");
      return { content: [{ type: "text", text }], details };
    },
  }));

  // The operator's side of the loop. `/eyg-grant` is the only way a grant comes to
  // exist: it is a command the human types, its choices go through ctx.ui, and the
  // tool's own parameters carry no grant field, so a program cannot widen itself.
  // The grant is appended to the session as a custom entry, which does not reach the
  // model and lives on the branch, so a fork or a `/tree` jump decides what it covered.
  pi.registerCommand("eyg-grant", {
    description: "grant the eyg tool a wider policy for one call, N calls or the rest of the session (operator only)",
    handler: async (args, ctx) => {
      const dir = packageDir();
      const shippedNames = shippedPolicies(dir);
      const inForce = grantState(ctx).grants;
      const tokens = (args ?? "").trim().split(/\s+/).filter((token) => token !== "");
      const say = (message: string, kind: "info" | "warning" | "error" = "info") => ctx.ui.notify(message, kind);

      const state = () => grantStatusLine(inForce);

      // The operator's question "what is widened right now", answered without starting a
      // grant: the listing is the same line the command's own errors already carried.
      if (tokens[0] === "status") {
        return say(inForce.length === 0 ? `${state()}: the next eyg call runs under the policy the settings name` : state());
      }

      if (tokens[0] === "revoke") {
        if (inForce.length === 0) return say("no grant is in force to revoke.", "warning");
        let id = tokens[1] ?? null;
        if (id === null) {
          if (!ctx.hasUI) return say(`revoke needs the grant id: /eyg-grant revoke <${inForce.map((grant) => grant.id).join(" | ")}>`, "error");
          const labels = inForce.map((grant) => describeGrant(grant));
          const picked = await ctx.ui.select("Revoke which grant?", labels);
          if (picked === undefined) return say("revoke cancelled.");
          id = inForce[labels.indexOf(picked)].id;
        }
        pi.appendEntry(GRANT_ENTRY, { op: "revoke", id });
        return say(`grant ${id} is revoked: the next eyg call runs under the policy the settings name again.`);
      }

      // What the caller already typed is not asked for again, so the same command
      // works headless: /eyg-grant deny-all 3 roots=/tmp answers without prompting.
      let policyName: string | null = null;
      let calls: number | null = null;
      let sessionLong = false;
      let roots: string[] = [];
      for (const token of tokens) {
        if (token.startsWith("roots=")) {
          roots = token.slice("roots=".length).split(",").map((root) => root.trim()).filter((root) => root !== "");
        } else if (/^[0-9]+$/.test(token)) {
          calls = Number(token);
        } else if (token === "one" || token === "1") {
          calls = 1;
        } else if (token === "session") {
          sessionLong = true;
        } else if (policyName === null && (token.startsWith("/") || (dir !== null && shippedPolicyPath(token, dir) !== null))) {
          policyName = token;
        }
      }

      if (policyName === null) {
        if (!ctx.hasUI) {
          return say(`which policy? /eyg-grant <${shippedNames.join(" | ")} | an absolute module path> <one | N | session> [roots=/abs,/abs]. ${state()}`, "error");
        }
        const options = [...shippedNames, "an absolute module path"];
        const picked = await ctx.ui.select("Which policy do the next eyg calls run under?", options);
        if (picked === undefined) return say("grant cancelled.");
        if (picked === "an absolute module path") {
          const typed = await ctx.ui.input("Absolute path to the policy module", "/abs/path/policy.eyg");
          if (typed === undefined || typed.trim() === "") return say("grant cancelled.");
          policyName = typed.trim();
        } else {
          policyName = picked;
        }
      }
      const policy = dir === null ? (policyName.startsWith("/") ? policyName : null) : shippedPolicyPath(policyName, dir);
      if (policy === null) return say(`a policy is one this package ships (${shippedNames.join(", ")}) or an absolute module path, not ${policyName}`, "error");
      if (!existsSync(policy)) return say(`no policy module at ${policy}`, "error");

      if (calls === null && !sessionLong) {
        if (!ctx.hasUI) return say(`for how long? /eyg-grant ${policyName} <one | N | session> [roots=/abs,/abs]. ${state()}`, "error");
        const picked = await ctx.ui.select(
          "For how long?",
          ["one tool call (recommended: retry exactly the refused program)", "a number of tool calls", "the rest of the session (widest: every later call)"],
        );
        if (picked === undefined) return say("grant cancelled.");
        if (picked.startsWith("one")) {
          calls = 1;
        } else if (picked.startsWith("the rest")) {
          sessionLong = true;
        } else {
          const typed = await ctx.ui.input("How many tool calls?", "3");
          if (typed === undefined || !/^[0-9]+$/.test(typed.trim())) return say("a number of calls, or cancel.", "error");
          calls = Number(typed.trim());
        }
      }

      const badRoot = roots.find((root) => !root.startsWith("/"));
      if (badRoot !== undefined) return say(`every root must be an absolute path, got ${badRoot}`, "error");
      if (roots.length === 0 && ctx.hasUI) {
        const picked = await ctx.ui.select("Add roots for the policy that reads them?", ["no new roots (recommended)", "add absolute roots, comma separated"]);
        if (picked === undefined) return say("grant cancelled.");
        if (picked.startsWith("add")) {
          const typed = await ctx.ui.input("Roots to add, comma separated, absolute", "/abs/one,/abs/two");
          if (typed === undefined) return say("grant cancelled.");
          roots = typed.split(",").map((root) => root.trim()).filter((root) => root !== "");
          const relative = roots.find((root) => !root.startsWith("/"));
          if (relative !== undefined) return say(`every root must be an absolute path, got ${relative}`, "error");
        }
      }

      const duration = sessionLong ? "the rest of the session" : `${calls} tool call${calls === 1 ? "" : "s"}`;
      const summary =
        `${policy}\nfor ${duration}${roots.length > 0 ? `, adding roots ${roots.join(", ")}` : ""}\n${state()}\n` +
        "the policy file is not changed and the program cannot widen itself: this entry is the widening";
      if (ctx.hasUI && !(await ctx.ui.confirm("Grant this policy?", summary))) return say("grant cancelled.");

      const id = `g${Date.now().toString(36)}`;
      pi.appendEntry(GRANT_ENTRY, { op: "grant", id, policy, calls: sessionLong ? null : calls, roots });
      const next = sessionLong
        ? "Every later eyg call runs under it"
        : `The next ${calls} eyg call${calls === 1 ? "" : "s"} run${calls === 1 ? "s" : ""} under it`;
      say(
        `grant ${id}: ${policy} for ${duration}${roots.length > 0 ? ` (roots + ${roots.join(", ")})` : ""}. ` +
          `${next} - ask the model to retry the refused program.`,
      );
    },
  });
}
