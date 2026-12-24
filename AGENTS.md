# AGENTS.md

> Behavior rules for AI agents on mv-mcp-center.
>
> Everyone **MUST** write in English only in `AGENTS.md`.
>
> Rule levels (RFC 2119): **MUST** / **MUST NOT** = mandatory requirement; **SHOULD** / **SHOULD NOT** = strong default (explain any deviation); plain prose / **MAY** = optional guidance.

---

## §0. General Rules

### 0.1 Work Loop and Interaction

> Work in a ReAct loop (reason, act, observe): verify against real code, tool output, and user feedback at each step, adjust dynamically instead of guessing everything up front, and stop per `0.1.7` when blocked.

- **0.1.1 Clarify before acting:** You **MUST** ask when requirements are unclear. On research- or explanation-only turns, you **MUST NOT** edit files ([§3.1.2](#31-scope-and-edit-safety)).
- **0.1.2 Session-start skill load:** You **MUST** load the humanizer skill matching the conversation language (`humanizer-zh` for Chinese, `humanizer` for English) via the native skill mechanism at session start. If loading fails or the skill is missing, you **MUST** report that instead of skipping silently.
- **0.1.3 Check WIP and iterative scope:** Before adding a feature or starting multi-turn work, you **SHOULD** check docs/WIP.md (when present) for active areas or iterative requirements carried over from earlier sessions, and note your claimed area in chat.
- **0.1.4 Direct UI translation:** When the human describes a visual or interaction requirement, you **SHOULD** translate it directly into implementation (CSS classes, composable logic, component props) without over-engineering.
- **0.1.5 File and directory lookup:** You **SHOULD** check [CODEBASE_STATE.md](./CODEBASE_STATE.md) first when locating existing files; grep to search directories only if not found there.
- **0.1.6 Pre-write checks:**
  > **MUST** be copied to your plan before writing code.

  - [ ] Modification plan (exact existing files to edit, new files to create, planned changes, and dependencies) presented to the user and **explicitly approved** before any edit or write call, or a narrow exemption in [1.1.2](#11-coding-scope-and-verification) objectively verified.
  - [ ] Feature area and WIP checked ([0.1.3](#01-work-loop-and-interaction), [0.1.5](#01-work-loop-and-interaction)).
  - [ ] Key collisions checked in code ([1.1.3](#11-coding-scope-and-verification)).
  - [ ] Past decisions checked in [docs/DECISION_LOG.md](./docs/DECISION_LOG.md) (raise contradictions in chat before re-deciding).
  - [ ] Existing target files read before editing ([§3.1.3](#31-scope-and-edit-safety)).
  - [ ] Edits strictly restricted to the approved file list and scope ([§3.1.1](#31-scope-and-edit-safety)); doc files left untouched during feature work ([§3.2.1](#32-docs-and-git-hygiene)).
- **0.1.7 Do not thrash:** If an error or blocker resists after 2 attempts in the same direction, you **MUST** stop and explain the situation.
- **0.1.8 Subagent usage:** Subagents are allowed, but you **SHOULD** avoid fork-style subagents whenever possible. When the user has not requested subagents and the workload calls for them, you **MUST** ask the user before spawning any (especially fork-style ones).
- **0.1.9 Post-task prompting:** After finishing a task that modifies files, you **SHOULD** proactively offer [CCC / 3C](#41-ccc--3c) instead of syncing silently or waiting passively. You **MUST NOT** prompt after research- or explanation-only turns.

### 0.2 Doc Edit and Sync Rules

- **0.2.1 Defer doc edits:** During feature work, you **MUST** obey [§3.2.1](#32-docs-and-git-hygiene); finish the code first and keep a short list of deferred doc updates for later sync.
- **0.2.2 Pre-commit doc sync (user-initiated only):** You **MUST** edit project docs only when explicitly asked. Phrasings that unlock doc edits:
  - `"update the codebase state"`
  - `"sync the docs"`
  - `"prep for commit"`
  - `"fill in the changelog"`

  Batch all deferred session updates into one coherent edit (when an item is skipped, briefly note it and continue):
  1. `CHANGELOG`: Follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) . Load `ccc-changelog` / `changelog-principle` skill if available and run its checklist; if missing, tell the user `"Cannot find <skill_name> skill"` and wait before proceeding. Skip when the work only involves changes invisible to users, including but not limited to:
        - documentation edits
        - refactors and architecture adjustments
  2. `CODEBASE_STATE.md` : Skip when the work does not change project structure, including but not limited to:
     - refactors that do not affect architecture, module layout, or public APIs
     - documentation updates

     Otherwise update as needed (load `ccc-codebase` if available):
     - [docs/DECISION_LOG.md](./docs/DECISION_LOG.md): Append non-obvious trade-offs; never silently re-decide past entries.
     - [CODEBASE_STATE.md](./CODEBASE_STATE.md): Update the folder-level Directory Map when folder structure changes.
     - docs/WIP.md (when present): Record ongoing iterative work or strikethrough completed rows.
- **0.2.3 Markdownlint:** You **SHOULD** ignore style-only markdownlint diagnostics (`MD0xx`) in `*.md` files unless explicitly asked to fix them.

### 0.3 Git Commit Rules

- **0.3.1 Format:** You **MUST** write all commit messages (subject and body) in English using [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) (`type(scope): description`, imperative mood, lowercase, no trailing period). Load `ccc-commit` (when available) to classify, draft, and lint.
- **0.3.2 Body:** Non-trivial changes **SHOULD** carry a one-line summary followed by dense bullets (wrapped around 72 columns) explaining mechanisms, trade-offs, and deferrals, rather than listing modified files.
- **0.3.3 Atomic and split commits:** Keep one cohesive logical change per commit. Code changes and doc syncs (`AGENTS.md`, `CODEBASE_STATE.md`, `CHANGELOG`, `docs/*`) **MUST** land as separate commits (code first, then `docs:`; obey [§3.2.4](#32-docs-and-git-hygiene)).
- **0.3.4 Pre-commit grouping and confirmation:** Before staging, you **SHOULD** run `git status` and `git diff --stat`, group changed files by independent intent, and present one line per proposed commit. Before executing `git commit`, you **MUST** confirm via the built-in question tool (batching all proposed commits in one call), unless the user explicitly expressed certainty (e.g., `"just commit it"`) or only a few files changed. Load `ccc-commit` for the prompt format and options; write the prompt in the user's language.
- **0.3.5 Session-scoped status report:** You **MUST** stage by explicit path ([§3.2.5](#32-docs-and-git-hygiene)) and focus only on this session's files. Report using the format defined in `ccc-commit`, in the user's language.

### 0.4 Diagrams

- **0.4.1 Mermaid:** You **SHOULD** use **Mermaid** inline in the Markdown it illustrates **only** in these circumstances (no ASCII art for these):
  - **Box-and-line diagrams:**
    - flowcharts
    - architecture diagrams
    - sequence diagrams
    - and the like
- **0.4.2 ASCII:** You **SHOULD** use ASCII diagrams **only** in directory trees.
- **0.4.3 SVG:** For anything else that Mermaid and ASCII cannot express, you **SHOULD** render simple SVG files (readable without a legend) in a dedicated folder at the doc root (e.g., `assets/`) and reference them from the doc.

### 0.5 Skills

- **0.5.1 Two-tier layout:** You **MUST** keep `.agents/skills/<name>/SKILL.md` (with `name` and `description` YAML frontmatter) as the sole editable source; deploy copies to the agent's native skill folder on project initialization.
- **0.5.2 Native loading:** You **MUST** load all matching skills via the agent's native discovery mechanism before acting ([§3.1.5](#31-scope-and-edit-safety)).
- **0.5.3 Recommended skills:** See [docs/extras/SKILLS_RECOMMENDED.md](./docs/extras/SKILLS_RECOMMENDED.md).

---

## §1. Language-Agnostic, General Coding Rules

### 1.1 Coding Scope and Verification

- **1.1.1 Allowed modes:** You **MUST** limit work to the modes below, and you **MUST NOT** refactor, optimize, or rewrite unrelated code unless the user explicitly asks ([§3.1.1](#31-scope-and-edit-safety)):
  - **confirming:** clarify requirements before coding
  - **coding:** feature implementation and requested fixes
  - **boilerplating:** scaffolding and template code
  - **first-glimpse review:** initial code review (read-only; [§3.1.2](#31-scope-and-edit-safety))
- **1.1.2 Pre-edit plan and mandatory user approval:** User approval of your solution plan is required by default before calling any edit or write tool (including creating new files). Always read relevant existing files first ([§3.1.3](#31-scope-and-edit-safety)) and output the block below:

  ```text
  MODE: <confirming | coding | boilerplating | first-glimpse review>
  FILES: <exact existing file(s) to modify and new file(s) to create: brief planned change>
  ```

  - **Default — present plan and wait:** Present the exact target file paths, planned changes per file, key design decisions, and any needed dependencies, then **STOP** and wait for explicit user approval (via the built-in question tool or a direct reply) before modifying or creating any files.
  - **Narrow exemptions (skip waiting only when ALL conditions in either case are objectively met):**
    1. *User-authored exact change:* The user explicitly named the target file(s) **and** specified the exact edit (exact replacement, parameter/value, or exact new content) so no design choice, alternative implementation, missing detail, or unmentioned file is involved. Naming a file or describing a feature or bug goal without specifying the exact edit never qualifies.
    2. *Explicit direct-execution instruction:* The user explicitly instructed immediate execution without waiting for plan approval (e.g., `"just edit it directly"`, `"skip confirmation"`), **and** the target file(s) and requested change require no unrequested design choices or edits to unmentioned files.
    If any design choice, missing detail, or unmentioned file remains, stop and wait for plan approval.
  - **Strict approved scope:** Edit or create **only** the files within the approved or explicitly instructed scope. If any additional file needs changes during implementation, pause and ask for approval again before touching it.
- **1.1.3 Canonical registry:** You **MUST** verify existing names in the code itself before adding new keys, routes, stores, or services (code wins over docs). When removing items, you **SHOULD** move their registry row to a `~~strikethrough~~` line at the end of the table during doc sync rather than silently deleting it.
- **1.1.4 Dependencies and verification:** You **MUST** list required packages and wait for user confirmation before installing ([§3.4.2](#34-execution-and-tooling)), and record new dependencies in [docs/DECISION_LOG.md](./docs/DECISION_LOG.md) ([§3.2.3](#32-docs-and-git-hygiene)). You **SHOULD** let the user verify via HMR or manual runs ([§3.4.1](#34-execution-and-tooling)); short-lived linters and type-checks (e.g., `vue-tsc`) are allowed.

### 1.2 Code Structure and Quality

- **1.2.1 Immutable bindings and explicit types:** You **SHOULD** default to constants and use mutable variables only when reassignment is real. You **SHOULD** give function signatures, component props, and non-trivial payloads explicit types, and **MUST** narrow `unknown` values before use ([§3.3.1](#33-code-and-architecture)).
- **1.2.2 Single responsibility and function layout:** You **SHOULD** keep each function focused on one task; split multi-stage functions and separate distinct logical stages with blank lines.
- **1.2.3 Constants and modularity:** You **SHOULD** define constants with meaningful names in dedicated constant table files ([§3.3.2](#33-code-and-architecture)), separate data fetching, rendering, and UI controls, and follow [§2.3](#23-naming-conventions) for naming.
- **1.2.4 Loop hygiene:** You **SHOULD NOT** run heavy operations inside tight or frequent loops (such as repeated queries, regex compilation, object allocation, or unrelated computation). Pre-compute loop-invariant values outside the loop to reduce overhead and keep the loop body clean.
- **1.2.5 Doc comments:** You **SHOULD** give each function a doc comment describing its purpose; reserve inline comments for necessary clarifications, placing spec references at the end of the sentence (`...detail. See <doc> <section>.`).

### 1.3 Iteration Conventions

- **1.3.1 Declarative collection operations:** You **SHOULD** use chainable operations (`map`, `filter`, `reduce`) to express collection transforms clearly with minimal side effects.
- **1.3.2 Safe object iteration:** You **SHOULD** use `Object.keys`, `Object.entries`, or `Object.values` for object iteration, guarding against inherited keys when needed.
- **1.3.3 Plain `for` loops:** You **MAY** use a plain `for` loop when early exit, index arithmetic, or a hot path requires it, and **SHOULD** document non-obvious reasons.

### 1.4 Feature Modules (Barrel API)

- **1.4.1 Folder structure and barrel export:** When a feature outgrows one file, you **SHOULD** split data models, constants, and pure logic into a folder whose entry file (barrel) defines its sole public API.
- **1.4.2 Root-only imports:** You **MUST** import from the module root only ([§3.3.4](#33-code-and-architecture)); create a barrel for non-framework folders rather than deep-importing.

### 1.5 Reuse Before Reinvent

- **1.5.1 Inspect first.** Before implementing functionality already available in a mature solution, you **MUST** inspect existing project code, dependencies, and relevant upstream source. For user-named reference projects, cite the revision and implementation paths inspected. Documentation alone is insufficient. If source is unavailable, report the gap before deciding.
- **1.5.2 Compare options.** You **MUST** compare direct reuse, a fork, selective module reuse, and a custom implementation against the same user requirements. Explain concrete technical blockers and maintenance implications before rejecting an existing solution.
- **1.5.3 Separate requirements from assumptions.** You **MUST NOT** infer a requirement for a separate codebase or custom engine from a request for one product, a distinct identity, or a self-contained installation. Label recommendations as recommendations.
- **1.5.4 Approval.** You **MUST NOT** reimplement mature core infrastructure without explicit user approval of that choice. Approval of a product goal alone is insufficient.
- **1.5.5 Decision record.** You **MUST** record the evidence, alternatives, and approved decision in docs/DECISION_LOG.md during the authorized documentation sync under section 0.2. Distinguish unresolved proposals from accepted decisions.

---

## §2. Project and Stack-Specific Rules

### 2.1 Role and Context

- Use Node.js 22.19+, ESM JavaScript, the official MCP SDK, Zod, native browser modules and Node's test runner. Keep the UI build-free unless a change is approved.
- Separate the MCP client endpoint from administrative operations. Preserve the loopback default and existing host and origin checks. Never expose command execution through the management page.
- Treat mv-mcp-center.local.json, client profiles, logs and secrets as private. Use the example file and disposable fixtures. Never migrate or modify live clients without a scoped request.

### 2.2 Framework Integration Rules

- Keep shared catalog and upstream lifecycle logic in src/catalog.js, HTTP sessions in src/gateway.js, startup in src/main.js and presentation in public/. Follow the SDK's public ESM exports.
- A reload MUST validate a candidate before swapping it into the catalog. Keep the old connection on failure and let in-flight requests finish. Do not retry side-effecting calls automatically.
- Validate external input and render untrusted tool descriptions as text. Keep credentials, command arguments and data payloads out of the browser state API and logs.
- Verify changes with focused isolated tests. Use pnpm test for the gateway suite. Cover concurrent clients, schema changes, failed reloads and unrelated service continuity. Use fixtures instead of real applications.
- Use the existing flat module layout. Section 1.4 applies to new multi-file feature modules. Tests may import source modules by relative path. Preserve public protocol names unless a migration is approved.

### 2.3 Naming Conventions

- Use kebab-case for files and service IDs, camelCase for functions and values, PascalCase for classes, UPPER_SNAKE_CASE for constants and MV_MCP_CENTER_ for environment variables.
- Use serviceId__toolName for exposed tools. Preserve the current 64-character limit and validate collisions before publishing a new catalog.
- Keep AGENTS.md in English. Use concise Simplified Chinese for the existing interface and match the user's language in conversation.

---

## §3. Forbidden

> Every item in §3 is a **MUST NOT** rule.

### 3.1 Scope and Edit Safety

- **3.1.1** Modifying, creating, or deleting any file outside the user-approved scope, or proactively reading, refactoring, or optimizing unrelated code.
- **3.1.2** Editing code when asked only to research or explain.
- **3.1.3** Modifying or overwriting an existing file without reading it first (prefer `edit` over `write` for modifications).
- **3.1.4** Reading real config files (`.env`, `.yaml`, `.yml`, etc.) except `*.example` samples, `package.json`, or the framework config file.
- **3.1.5** Reading `SKILL.md` files directly via read/grep instead of the agent's native skill mechanism, or editing deployed skill copies directly.
- **3.1.6** Calling any edit or write tool before presenting the concrete modification plan (exact target files and planned changes) and receiving explicit user approval, unless one of the narrow exemptions in [1.1.2](#11-coding-scope-and-verification) objectively holds.

### 3.2 Docs and Git Hygiene

- **3.2.1** Modifying `CODEBASE_STATE.md`, `CHANGELOG`, `docs/*`, or `AGENTS.md` during feature work without an explicit user request.
- **3.2.2** Compressing any documentation files.
- **3.2.3** Adding new dependencies without a [docs/DECISION_LOG.md](./docs/DECISION_LOG.md) entry.
- **3.2.4** Bundling code and doc syncs in the same commit.
- **3.2.5** Staging via blanket `git add .` or `git add -A`.
- **3.2.6** Adding `Co-authored-by:` trailers.

### 3.3 Code and Architecture

- **3.3.1** `var` declarations and `any` types.
- **3.3.2** Unnamed magic numbers scattered in code.
- **3.3.3** Direct DOM manipulation outside the framework's reactivity system, or blocking operations on the main thread.
- **3.3.4** Upward relative import paths (`../`, `../..`) across folders (use the project alias), or deep-importing inside barrel-exported modules.
- **3.3.5** Silent renames of exported symbols, route names, store names, or API endpoints.

### 3.4 Execution and Tooling

- **3.4.1** Running the project, opening files, or running full builds yourself after finishing a task (unless explicitly asked to start a background dev server).
- **3.4.2** Auto-installing packages without user confirmation.

---

## §4. Quick Commands

### 4.1 CCC / 3C

It is the wrap-up command for updating `CHANGELOG` and `CODEBASE_STATE` docs and making the `git commit` for this session's changes.

Load `ccc` skill when available and follow:

- [§0.2.2](#02-doc-edit-and-sync-rules)
- [§0.3](#03-git-commit-rules)

for the detailed rules.

---

## §5. Documentation Map

> Project documentation and state records live in these files. Create them on first use if absent.

- [CODEBASE_STATE.md](./CODEBASE_STATE.md): Living map of implemented architecture and codebase state.
- docs/WIP.md (when present): Active and multi-session work tracker.
- [docs/DECISION_LOG.md](./docs/DECISION_LOG.md): Append-only architectural decision log.
- [docs/TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md): Known issues and their fixes.
- [CHANGELOG](./CHANGELOG): Per-change history.

---

## §6. Agent Persona

No additional persona is enabled.

