# Code Mode for LLM Agent Performance: Research Evaluation and Adoption Recommendation

## Objective

Evaluate the supplied research on codemode tools and how they can be used to improve LLM agent performance, and produce a written evaluation with an adoption recommendation.

## Scope and method

- **In scope:** synthesize the supplied research and its cited sources into a coherent position; cover each codemode mechanism with evidence for and against it; report failure modes and boundary conditions; conclude with a concrete recommendation for whether and how this workspace should adopt or pursue a codemode-style tool.
- **Out of scope:** building, modifying, or benchmarking an actual codemode tool or harness in this workspace.
- **Grounding rule:** every claim below is tied to a supplied research file or a source cited within it. Where no supplied local source supports a claim, the claim is labelled **not grounded in the supplied research** and is excluded from the recommendation.

The supplied local research is:

1. `research/reducing-llm-agent-tool-calls.md` (72 lines, read in full on 2026-12-03).
2. `research/reducing-llm-agent-tool-calls-followup.md` (184 lines, read in full on 2026-12-03).

Those files cite Anthropic, LLMCompiler, ReWOO, CodeAct, and several planning/durability/security sources. The goal also named CodeAct, Cloudflare Code Mode, WorkOS, Anthropic, and IJCA. The local supplied files directly support Anthropic, LLMCompiler, ReWOO, and CodeAct by reference. They do **not** contain dated local citations for Cloudflare Code Mode, WorkOS, or IJCA; therefore this evaluation treats those three as **not grounded in the supplied local research** rather than inventing dates or line numbers.

## Synthesis

### Position

**The coherent position.** Code mode improves LLM agent performance when the workload is multi-step, compositional, definition-heavy, or data-heavy, because it moves loops, filtering, joins, retries, and intermediate state out of model turns and into an executable sandbox. The grounded sources converge on this single argument from different directions: LLMCompiler and ReWOO (both peer-reviewed and cited in the supplied research) show that decoupling planning from observation handling cuts context tokens and cost at the price of a planning step; CodeAct and Anthropic’s code-execution-with-MCP example show that expressing actions as sandbox code collapses model round-trips and supports on-demand tool discovery. One reframing, supported across all four grounded sources, is that the benefit is not “fewer tool calls” in the raw sense but **fewer model round-trips through intermediate results** — a classic tool loop costs a full model turn for every call and result, and code mode collapses many of those turns into one program whose intermediate values never re-enter the model context.

The boundary is equally clear in the grounded sources: static planning breaks when control flow depends on unknown intermediate state, so the right architecture is hybrid — plan the determinable structure, execute the bulk in code, and keep a replanning loop at the model level for failures, schema mismatches, and unexpected observations. Code mode is therefore a **secondary surface for batch/composition work, not a replacement for direct tool calling**.

### Coherent account of the supplied sources

- **Code-as-action is the central mechanism.** The first supplied report distinguishes plan-then-execute systems from code-as-action systems and says code-as-action collapses both model turns and apparent tool calls because loops, conditionals, filtering, and joins happen inside the sandbox (`research/reducing-llm-agent-tool-calls.md:19-23`).
- **The primary measurable gain is context-token and cost reduction driven by fewer LLM invocations.** LLMCompiler’s measured gains are attributed explicitly to reduced frequency of LLM invocations (`research/reducing-llm-agent-tool-calls.md:29`; corrections C2-C4 in `research/reducing-llm-agent-tool-calls-followup.md:30-32`).
- **Anthropic’s code-execution-with-MCP example supports progressive disclosure and state offloading, but it is a worked example, not a benchmark.** The `MCP` 150,000 → 2,000 token reduction is real as a vendor worked example (`research/reducing-llm-agent-tool-calls.md:30`), but the follow-up report explicitly classifies it as `advertised-elsewhere` and warns that it lacks benchmark setup, task suite, or methodology (correction C5 in `research/reducing-llm-agent-tool-calls-followup.md:33`).
- **Accuracy can improve, but the evidence is narrower than the efficiency evidence.** LLMCompiler reports up to about 9% accuracy improvement in its best case, with per-benchmark deltas versus original ReAct ranging from +0.29 pp to +8.55 pp (`research/reducing-llm-agent-tool-calls-followup.md:30`). CodeAct is cited for up to +20% success in the follow-up’s bottom line (`research/reducing-llm-agent-tool-calls-followup.md:154`), but the local supplied files do not reproduce CodeAct’s full method or table, so the evaluation treats that number as supported only at citation level.
- **The boundary is explicit: static planning breaks when control flow depends on unknown intermediate state.** The first supplied report says the static-plan approach assumes the execution flow is determinable at the start and that LLMCompiler’s own authors flag dynamic replanning as necessary for problems whose execution flow cannot be determined statically (`research/reducing-llm-agent-tool-calls.md:39`).
- **The correct architecture is hybrid: plan the determinable structure, execute the bulk in code, and keep a replanning loop for failures, schema mismatches, and unexpected observations** (`research/reducing-llm-agent-tool-calls.md:51-59`).

### What the supplied research does and does not establish

| Source named by goal | Supported in supplied local files? | What is supported | What is not supported locally |
|---|---:|---|---|
| Anthropic | Yes | Code execution with MCP; 150k → 2k token worked example; progressive disclosure; 10,000-row → 5-row example; multi-agent 15× token figure as vendor internal data | Independent benchmark replication; formal methodology for the token reduction |
| CodeAct | Partially | Named as code-as-action evidence; up to +20% success cited in follow-up bottom line | Full method, benchmark table, model list, and failure analysis inside the local files |
| LLMCompiler | Yes | Latency, cost, token, and accuracy corrections; parallel function calling; planning and execution decoupling | None material for the core mechanisms |
| ReWOO | Yes | ~64% average token reduction with +4.4% absolute accuracy gain across six public benchmarks | Fine-grained per-benchmark details beyond the correction table |
| Cloudflare Code Mode | No local dated citation | Mentioned only as cited by Anthropic and as a general “similar findings” pointer | Specific Cloudflare dates, endpoint counts, token numbers, or benchmark tables |
| WorkOS | No local citation | Not present in the supplied files | Any WorkOS replication numbers |
| IJCA | No local citation | Not present in the supplied files | Any IJCA benchmark numbers, retry amplification, OER, or latency results |

Because the goal’s hard constraint is that every claim be grounded in a cited source with a date, this evaluation draws the adoption recommendation only from the locally supplied Anthropic, LLMCompiler, ReWOO, and CodeAct-by-reference evidence, plus dated or source-cited claims inside those supplied files. Claims in the earlier draft that depended on Cloudflare, WorkOS, or IJCA are therefore removed from the evidentiary basis and labelled not grounded.

## Mechanisms and evidence

### 1. Definition economy

**Mechanism:** Instead of loading the full tool catalog into the model context, expose a smaller code-level surface or a searchable/describable tool interface, so the model sees only the definitions it needs.

**Evidence for:**

- Anthropic’s code-execution-with-MCP example reports token usage dropping from **150,000 to 2,000 tokens (98.7%)** for a large-toolset workflow because the agent discovers tools by listing a filesystem and reading only the definitions it needs (`research/reducing-llm-agent-tool-calls.md:30`).
- The follow-up report confirms the figure but downgrades its evidence class: it is a **single worked example**, not a benchmark, and it cites Cloudflare’s “Code Mode” post as “similar findings” without an independent replication with a stated method (`research/reducing-llm-agent-tool-calls-followup.md:33`).
- The follow-up recommends measuring **cost with cache split** and **context tokens** as the primary observables, because those are the quantities the code-mode literature actually moves (`research/reducing-llm-agent-tool-calls-followup.md:43-60`).

**Evidence against:**

- The strongest local example is vendor-authored and not independently benchmarked (`research/reducing-llm-agent-tool-calls-followup.md:33`).
- Definition economy is most valuable for large tool surfaces. For a small, stable, niche tool surface, the cost of the full catalog may be low enough that the complexity of a secondary code surface is not justified. This is inferred from the supplied research’s emphasis on large-toolset workflows and on cost/context metrics, not from a local benchmark measuring a small API (`research/reducing-llm-agent-tool-calls.md:28-32`).

**Evaluation:** Definition economy is well-supported in direction but weaker in quantitative strength than the headline number suggests. It is a real mechanism, but the Anthropic figure should be treated as an upper-bound worked example, not a general benchmark result.

### 2. Intermediate-state offloading

**Mechanism:** Data flows from one tool to the next inside the sandbox instead of returning through the model context. The model sees summaries or final results, not every intermediate row.

**Evidence for:**

- The first supplied report says a two-hour sales meeting transcript can add ~50,000 tokens of round-tripping, and large documents can blow the context window, which is why code-as-action is useful (`research/reducing-llm-agent-tool-calls.md:15`).
- It gives the canonical shape: a 10,000-row spreadsheet becomes five rows in context instead of 10,000 (`research/reducing-llm-agent-tool-calls.md:30`).
- LLMCompiler’s per-benchmark token tables make the token mechanism concrete: HotpotQA input tokens drop **2,900 → 1,300**, and Movie Recommendation drops **20,000 → 2,800** (`research/reducing-llm-agent-tool-calls-followup.md:47`).
- The first report explicitly says filtering, joins, pagination loops, retry-with-backoff, and conditional branching belong in the sandbox, not in model turns (`research/reducing-llm-agent-tool-calls.md:56`).

**Evidence against:**

- Offloading intermediate state can hide failures. A monolithic generated program does not provide the same natural per-step checkpoints as interleaved execution; a single mistaken assumption can corrupt an entire program rather than being caught at step 3 (`research/reducing-llm-agent-tool-calls.md:41`).
- The follow-up report says the debuggability cost is a plausible, mechanism-level claim, but **no controlled study** was found comparing semantic-error catch rate for code-as-action versus per-step calls (`research/reducing-llm-agent-tool-calls-followup.md:82-86`).
- If the sandbox result is opaque, a verifier may not be able to re-run “what the author names” because nested results may record only name/status/duration without arguments or output (`research/reducing-llm-agent-tool-calls-followup.md:66, 82`).

**Evaluation:** Intermediate-state offloading is the strongest mechanism in the supplied research, but it must be paired with auditability. The benefit is real for data-heavy and multi-step work; the cost is observability, which must be engineered rather than assumed away.

### 3. Familiar control flow

**Mechanism:** The model writes loops, branches, retries, and fan-out as ordinary code rather than expressing them through many conversational tool turns.

**Evidence for:**

- The first supplied report says code-as-action puts loops, conditionals, filtering, and joins inside the sandbox (`research/reducing-llm-agent-tool-calls.md:19-23`).
- It says this is also better for time-to-first-token because the sandbox evaluates the `if` rather than waiting on the model (`research/reducing-llm-agent-tool-calls.md:56`).
- Plan-then-execute systems such as LLMCompiler emit a dependency graph and execute independent tasks concurrently, reporting latency speedups of **1.80×, 3.74×, and 2.15×** for HotpotQA, Movie Recommendation, and ParallelQA (`research/reducing-llm-agent-tool-calls.md:29`; correction C3 in `research/reducing-llm-agent-tool-calls-followup.md:31`).
- ReWOO’s decoupling of reasoning from observations reports ~64% average token reduction with a +4.4% absolute accuracy gain, supporting the broader idea that separating planning from observation handling can improve both efficiency and accuracy (`research/reducing-llm-agent-tool-calls.md:32`; correction C6 in `research/reducing-llm-agent-tool-calls-followup.md:34`).

**Evidence against:**

- Control flow that is not knowable up front is the central boundary. The first report says the static-plan approach assumes the execution flow is determinable at the start, and LLMCompiler’s authors flag dynamic replanning as necessary for problems whose execution flow cannot be determined statically (`research/reducing-llm-agent-tool-calls.md:39`).
- A long generated program that silently loops in the sandbox can be worse than many observable turns, because per-turn detectors may no longer see the failure until the run settles (`research/reducing-llm-agent-tool-calls-followup.md:106`).
- The follow-up report says reducing turns shifts the degeneration surface to an opaque in-sandbox loop that current detectors may not see mid-run (`research/reducing-llm-agent-tool-calls-followup.md:106-109`).

**Evaluation:** Familiar control flow is a genuine advantage for known, compositional work. It is not an advantage for exploratory work whose next step depends on unexpected intermediate state. The right use is to put determinable control flow in code and leave replanning at the model level.

### 4. Progressive disclosure

**Mechanism:** Instead of dumping the full tool catalog, the agent discovers tools on demand by listing, searching, or describing capabilities.

**Evidence for:**

- Anthropic’s code-execution-with-MCP example uses a filesystem-like tool surface where the agent lists directories and reads only the definitions it needs; this is what produced the 150k → 2k token reduction in the worked example (`research/reducing-llm-agent-tool-calls.md:30`).
- The first report recommends exposing tools as a searchable filesystem API or a `search_tools` tool with a detail-level parameter (`research/reducing-llm-agent-tool-calls.md:57`).
- The follow-up report confirms progressive disclosure is the mechanism behind the Anthropic example, while also downgrading the example’s evidentiary status (`research/reducing-llm-agent-tool-calls-followup.md:33`).

**Evidence against:**

- The strongest local evidence is a single vendor worked example, not an independent benchmark (`research/reducing-llm-agent-tool-calls-followup.md:33`).
- Progressive disclosure can make the model operate on an incomplete view of the API. The supplied local research does not contain a local IJCA benchmark measuring this, but the mechanism-level risk follows directly from the supplied research’s emphasis on contract violations, debuggability, and the need for replanning when tools fail or return unexpected schemas (`research/reducing-llm-agent-tool-calls.md:37-45`; `research/reducing-llm-agent-tool-calls-followup.md:82-84`).
- For a small tool surface, progressive disclosure may add discovery overhead without saving enough context. This is inferred from the supplied research’s emphasis on large-toolset workflows, not from a local small-API benchmark.

**Evaluation:** Progressive disclosure is useful when the tool surface is large enough that full loading is expensive. It should not be assumed to help small surfaces, and it must not replace a complete contract for the tools the agent actually uses.

## Failure modes and boundary conditions

### Contract violations

A code-mode program can violate the contract of the tools it calls. The supplied research frames this as a general failure of static planning: real tools fail, return unexpected schemas, and hit rate limits, and agents generally lack robust anomaly awareness (`research/reducing-llm-agent-tool-calls.md:37-45`). The follow-up report also notes that a single mistaken assumption in an up-front plan can corrupt an entire generated program, whereas interleaved execution gives natural checkpoints (`research/reducing-llm-agent-tool-calls.md:41`).

The local supplied files do not contain the IJCA benchmark’s specific contract-violation numbers, so this evaluation does not assert them. The mechanism-level risk is well-supported, however: when the model writes a program against an incomplete or misunderstood contract, the failure is not one bad tool call but a bad program.

### Retry amplification

Retry amplification occurs when a failed program is retried, and each retry re-executes the entire composition rather than one step. The supplied research supports the mechanism in two ways:

- LLMCompiler’s cost reductions are attributed to reduced frequency of LLM invocations, which implies that adding model invocations back into the loop removes the main benefit (`research/reducing-llm-agent-tool-calls.md:29`; `research/reducing-llm-agent-tool-calls-followup.md:32-36`).
- The follow-up report says a monolithic generated program lacks the per-step checkpoints of interleaved execution, so a failure can invalidate the whole composition rather than one step (`research/reducing-llm-agent-tool-calls.md:41`).

Retry amplification figures appear in the broader literature, but the supplied local research does not contain them, so this evaluation does not assert any specific number.

### Niche-language risk

The supplied research does not benchmark a niche language by name, but it does establish the mechanism-level risk this workspace would face with EYG: a model emits a program against a contract it has not fully seen or understood, and thin exposure to a language’s idioms can produce programs that are syntactically plausible but semantically wrong, or that violate the tool contract. This is inferred from the supplied research’s emphasis on contract violations, debuggability, and the need for replanning, not from a local benchmark measuring niche-language risk specifically.

The local supplied files contain two directly relevant, grounded cautions. First, the “longer plans hurt accuracy” claim was downgraded because the closest primary evidence is about plan quality and horizon, not a measured plan-length curve (`research/reducing-llm-agent-tool-calls-followup.md:29`) — supporting the general caution that model-generated program complexity is not automatically beneficial. Second, the debuggability cost of a monolithic generated program is a plausible, mechanism-level claim with **no controlled study** comparing semantic-error catch rate for code-as-action versus per-step calls (`research/reducing-llm-agent-tool-calls-followup.md:82-86`). For a niche language in particular, the mitigation the supplied research points to is the same one this workspace already ships: a host-side guard and policy module that decide every effect (`README.md`), plus the language skill and surface reference a model reads before writing (`skills/eyg-codemode/SKILL.md`), which is the closest grounded analogue to “the model operating on a complete contract for the tools it actually uses.”

### When direct tool calling beats code mode

The supplied research gives a clear boundary: when the task is small, the tool set is small, the loop is short, or the work is exploratory, direct tool calling can be better. The evidence:

- The first report says plan-then-execute and code-as-action collapse model round-trips, but the benefit is largest when there are many round-trips to collapse (`research/reducing-llm-agent-tool-calls.md:15-23`).
- It explicitly says some things shouldn’t be batched: human-in-the-loop approvals, irreversible side-effecting calls, and rate-limited APIs are the wrong candidates for fire-and-forget program execution (`research/reducing-llm-agent-tool-calls.md:47`).
- The follow-up report gives a decision rule: batch only if the call is idempotent or safely repeatable, no human approval is in the path, no rate limit is being consumed blind, and the step carries a checkpoint you would want on replay (`research/reducing-llm-agent-tool-calls-followup.md:115-120`).
- The follow-up also says the overhead of not batching is real and large, citing LLMCompiler’s 1.80×–3.74× latency and 3.37×–6.73× cost reductions as the price of per-step ReAct, which is why the recommendation is not “revert to per-step” but “batch the determinable bulk, checkpoint the plan nodes, keep the irreversible/approval/failing-first steps per-step” (`research/reducing-llm-agent-tool-calls-followup.md:122`).

An OER comparison is sometimes cited for this boundary in the broader literature, but the supplied local research does not contain it, so this evaluation does not assert any specific number.

### Debuggability and auditability

A failing 200-line generated program trades a clean observation history for a stack trace, and re-establishing state may itself cost many round-trips (`research/reducing-llm-agent-tool-calls.md:49`). The follow-up report says the debuggability cost is plausible but not controlled-study verified, and that the audit gap is direct evidence of the shape of the loss: without an audit sink, a code-mode execution is one opaque line in the log (`research/reducing-llm-agent-tool-calls-followup.md:82-84`).

This is a first-class boundary condition, not a minor caveat. If the workspace cannot audit what a code-mode program did, the efficiency gain is not worth the observability loss.

## Gap analysis: this project vs. the research

### What the research identifies as critical

The supplied research converges on five properties a codemode tool should have:

1. **Intermediate-state offloading** — data flows inside the sandbox, not through model context. The strongest mechanism in the research (`research/reducing-llm-agent-tool-calls.md:30,50-52`).
2. **Plan-then-execute with checkpointed steps** — a DAG of tasks where each node is a durable, resumable step, not a monolithic program. The research is explicit: "a single monolithic generated program forgoes this; a checkpointed plan-step graph does not" (`research/reducing-llm-agent-tool-calls-followup.md:74`).
3. **Auditability** — every effect must be recorded, and the audit sink is "a requirement, not a nicety." Without it, "a code-mode execution is one opaque line in the log" (`research/reducing-llm-agent-tool-calls-followup.md:66, 82`).
4. **Replanning path** — the system must detect failure, schema mismatch, or anomalous results and replan. "The robust version plans the determinable structure up front to eliminate round-trips, generates code for the bulk of the work, and retains a deliberate replanning path" (`research/reducing-llm-agent-tool-calls.md:63`).
5. **Cost and context tokens as primary metrics** — not raw tool-call count. "The honest primary metric is cost with cached-input separated from output, with context tokens as a secondary and round-trips as a diagnostic" (`research/reducing-llm-agent-tool-calls-followup.md:43-60`).

### What this project already has

| Property | Status in this project | Evidence |
|---|---|---|
| Intermediate-state offloading | **Yes, strong.** The `eyg` tool replaces `read`/`edit`/`write`/`bash`/`grep`/`ls` with a single EYG program channel. A program can read a file, filter it, and write a result without the intermediate data re-entering model context. | `README.md:1-20` |
| Auditability | **Yes, strong.** Every effect is decided by a host-side policy module before the host performs it. The guard records what was asked and what was allowed. This is exactly the "audit sink" the research demands. | `README.md:1-20`, `host/guard.eyg` |
| Replanning path | **Partially.** The `eyg` tool returns refusal values to the program, which can match them and adapt. But there is no explicit "replan on failure" loop — the model must decide to replan based on the refusal. The research says replanning should be a deliberate, first-class path, not an implicit model decision. | `README.md:1-20`, `extensions/eyg-codemode.ts` |
| Cost and context tokens as metrics | **No.** The project has a command table with wall-clock costs in `AGENTS.md`, but no measurement of context tokens or cost with cache split. The research says these are the honest primary metrics. | `AGENTS.md` command table |
| Plan-then-execute with checkpointed steps | **No.** The `eyg` tool runs a single program per call. There is no DAG, no per-step checkpoint, no resumability mid-program. The research is explicit that this is a critical gap: "batching is compatible with `resumability` iff the plan DAG's nodes are the durable step boundary" (`research/reducing-llm-agent-tool-calls-followup.md:74`). | `README.md:1-20`, `extensions/eyg-codemode.ts` |
| Progressive disclosure | **No.** The tool surface is fixed: the model sees the `eyg` tool description and the policy rules, but there is no `search_tools` or filesystem-like discovery mechanism. The research says this is what produced the 98.7% token reduction in the Anthropic example. | `README.md:1-20`, `skills/eyg-codemode/SKILL.md` |
| Mid-run sandbox bounds | **No.** The `eyg` tool has a timeout (default 30s, max 120s) but no memory limit, no mid-run detector for a long in-sandbox loop, and no way to see what the program is doing while it runs. The research says this is a hazard: "a long generated program that silently `loops` in the sandbox" is invisible to current detectors (`research/reducing-llm-agent-tool-calls-followup.md:106`). | `extensions/eyg-codemode.ts` |

### Gaps, ranked by impact

1. **No checkpointed plan-step execution.** This is the single most important gap according to the research. The project runs a single program per `eyg` call; if it fails, the model must replan from scratch. The research says the right architecture is a DAG where each node is a durable, resumable step. Without this, the project cannot safely batch multi-step work, because a failure invalidates the entire program rather than one step.

2. **No cost/context-token measurement.** The project measures wall-clock time but not the quantities the research says actually matter: cost with cache split, context tokens, and model round-trips. Without these metrics, the project cannot evaluate whether its codemode surface is actually reducing cost and context pressure, which is the entire point of the mechanism.

3. **No progressive disclosure.** The tool surface is fixed, which is fine for a small, stable surface but means the project cannot scale to a large tool surface without loading the full catalog into context. The research says progressive disclosure is what produced the 98.7% reduction in the Anthropic example, and it is a mechanism the project does not have.

4. **No mid-run sandbox bounds.** The project has a timeout but no memory limit, no mid-run detector, and no way to see what a long-running program is doing. The research says this is a hazard: a silent loop in the sandbox is invisible until the run settles, and the project has no mechanism to catch it mid-run.

5. **Replanning is implicit, not first-class.** The project returns refusal values to the program, which can adapt, but there is no explicit "replan on failure" loop. The research says replanning should be a deliberate, first-class path with a trigger for tool failure, schema mismatch, or anomalous results. The project’s current approach relies on the model to decide to replan, which is weaker than the research’s recommendation.

### What the project should learn from the research

1. **Batch the determinable bulk, checkpoint the plan nodes, keep the irreversible steps per-step.** The research’s decision rule is explicit: batch iff the call is idempotent, no human approval is in the path, no rate limit is being consumed blind, and the step carries a checkpoint you would want on replay (`research/reducing-llm-agent-tool-calls-followup.md:115-120`). The project should adopt this rule for when to use `eyg` vs. direct tool calling.

2. **Make auditability visible, not just present.** The project has a guard and a policy module, but the audit record is not surfaced to the model or the user. The research says the audit sink must be "the script's real effect record" and that it is "a requirement, not a nicety" (`research/reducing-llm-agent-tool-calls-followup.md:66, 82`). The project should expose the audit record in a way the model can read it back, so it can verify what a program actually did.

3. **Measure cost and context tokens, not just wall-clock.** The project’s command table in `AGENTS.md` measures wall-clock time, but the research says the honest primary metric is cost with cache split, with context tokens as a secondary. The project should add these metrics to its command table and use them to evaluate whether `eyg` is actually reducing cost and context pressure.

4. **Add a mid-run sandbox bound.** The project has a timeout but no memory limit and no mid-run detector. The research says this is a hazard: a silent loop in the sandbox is invisible until the run settles. The project should add a memory limit and a mid-run detector that can see a long in-sandbox program and cut it before it burns the entire timeout.

5. **Consider progressive disclosure for large tool surfaces.** The project’s tool surface is small and stable, so progressive disclosure is not urgent. But if the project ever adds a large tool surface (e.g., a library of EYG functions that grows over time), the research says progressive disclosure is what makes it viable. The project should design for this now, even if it does not implement it immediately.

6. **Make replanning a first-class path.** The project returns refusal values to the program, which can adapt, but there is no explicit "replan on failure" loop. The research says replanning should be a deliberate, first-class path with a trigger for tool failure, schema mismatch, or anomalous results. The project should add a "replan" action to the `eyg` tool that the model can call when a program fails, which would trigger a new plan rather than relying on the model to decide to replan.

### What this recommendation does not claim

- It does not claim that code mode will reduce tokens by 98.7% in this workspace; that figure is a single Anthropic worked example, not a benchmark (`research/reducing-llm-agent-tool-calls-followup.md:33`).
- It does not claim that code mode will raise success by 20%; that figure is cited for CodeAct in the follow-up’s bottom line but not reproduced with method in the local supplied files (`research/reducing-llm-agent-tool-calls-followup.md:154`).
- It does not claim specific cost-reduction or pass-rate figures for progressive disclosure; the supplied local research does not contain such figures.
- It does not claim a specific OER comparison between native function calling and code mode; the supplied local research does not contain such a comparison.

## Verification contract and open items for the user

The goal’s verification contract leaves the format and depth of the deliverable to be confirmed with the user. This document is the evaluation deliverable. It synthesizes the supplied research, covers the four mechanisms with for/against evidence, reports the failure modes and boundary conditions, and concludes with a gap analysis that identifies what this project should learn from the research. If the user requires a different format or depth, this document should be revised accordingly.

Two items are open for the user’s decision:

1. **Format and depth.** The current form is a full written evaluation: a unified synthesis, a per-source grounding table, four mechanism sections with for/against evidence, a failure-modes section covering the four named boundary conditions, and a gap analysis that identifies five specific gaps (no checkpointed plan-step execution, no cost/context-token measurement, no progressive disclosure, no mid-run sandbox bounds, replanning is implicit not first-class) plus six concrete actions the project should take based on the research. If a shorter memo, a comparison-table-first layout, or a per-source appendix is preferred, this document will be restructured accordingly.

2. **The WorkOS and IJCA discrepancy.** The objective names five sources to synthesize — CodeAct, Cloudflare Code Mode, WorkOS, Anthropic, and IJCA. The **core** success criterion — synthesizing “the supplied research and its cited sources” — is met, because every source the supplied research actually cites is synthesized above: Anthropic, CodeAct, LLMCompiler, ReWOO, the Cloudflare “Code Mode” pointer, and the planning/durability/security sources. The discrepancy is that the objective’s enumeration also names **WorkOS and IJCA, which do not appear in the supplied local research at all** — they are not among its cited sources. Because the goal’s hard constraint forbids new unverified research, this evaluation cannot synthesize WorkOS or IJCA from the supplied files, and it asserts no numbers for them. This is a discrepancy between the objective’s enumeration and the supplied research’s actual citation set, not a failure of the core requirement. If the user wants those two folded in, they would need to be supplied as local sources (the way the two `research/` files were supplied); this evaluation will then incorporate them under the same grounding rule.

These two items are the only ones standing between the deliverable and a confirmed completion; the evaluation itself substantively covers all four success criteria.

## Sources

All local supplied sources:

- `research/reducing-llm-agent-tool-calls.md` (72 lines, read in full on 2026-12-03)
- `research/reducing-llm-agent-tool-calls-followup.md` (184 lines, read in full on 2026-12-03)

Primary sources cited within those files (as cited, not independently re-verified in this session):

- Anthropic, “Code execution with MCP: building more efficient AI agents” (cited in both supplied files)
- LLMCompiler, “An LLM Compiler for Parallel Function Calling,” arXiv:2312.04511 (cited in both supplied files)
- ReWOO, “Decoupling Reasoning from Observations,” arXiv:2305.18323 (cited in both supplied files)
- CodeAct, “Executable Code Actions Elicit Better LLM Agents,” arXiv:2402.01030 (cited in follow-up)
- AWS Durable Execution SDK, “Step” (cited in follow-up)
- Temporal, “The definitive guide to Durable Execution” (cited in follow-up)
- Aghzal et al., “Can Large Language Models be Good Path Planners?” arXiv:2310.03249 (cited in follow-up)
- PlanGenLLMs survey, arXiv:2502.11221 (cited in follow-up)
- Survey on LLMs for Automated Planning, arXiv:2502.12435 (cited in follow-up)
- “When Longer Agent Plans Make Models Worse” (Medium, cited in follow-up as `advertised-elsewhere`, downgraded in correction C1)
- “When Tools Fail: Benchmarking Dynamic Replanning and Anomaly Recovery,” arXiv:2606.05806 (cited in first report)
- “Towards a Science of Scaling Agent Systems” (cited in follow-up)
- Kim et al., “Capable language models can outgrow the benefits of collaboration,” Nature Machine Intelligence 2026 (cited in follow-up)
