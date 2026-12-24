# SKILLS_RECOMMENDED

> Optional and workflow-supporting skills recommended for projects using this template. Prefer installing them via `npx`.

## 1. Document

- **[ccc (`ccc-changelog`, `ccc-codebase`)](https://github.com/NBDatsuya/ccc)** *(by NBDatsuya, `npx skills add NBDatsuya/ccc --skill ccc-changelog ccc-codebase`)*:
  - `ccc-changelog`: Keep a Changelog 1.1.0 + `changelog-principle` linter, net-diff & breaking-change checker, and per-item audit gate.
  - `ccc-codebase`: Lightweight checklist for syncing architecture maps, registries, and decision logs.
- **[changelog-principle](https://github.com/NBDatsuya/changelog-principle):** Write `CHANGELOG` entries from the net diff against the last release rather than `git log` history (standalone skill; also integrated into `ccc-changelog`). Load it via the agent's native skill mechanism before editing `CHANGELOG`.
- **[humanizer](https://github.com/blader/humanizer)** / **[humanizer-zh](https://github.com/op7418/Humanizer-zh):** Rewrite AI-sounding prose so it reads naturally without altering facts or meaning. Use `humanizer` for English and `humanizer-zh` for Chinese; load the one matching the conversation language at session start.
- **[qu-ai-wei](https://github.com/LifelongLazyLearner/qu-ai-wei)** (去 AI 味): Humanize Simplified Chinese prose by restructuring sentences and long-form layout and clearing formulaic phrasing while preserving facts, certainty, register, and the author's voice.

## 2. Commit

- **[ccc (`ccc`, `ccc-commit`)](https://github.com/NBDatsuya/ccc)** *(by NBDatsuya, `npx skills add NBDatsuya/ccc`)*:
  - `ccc`: Top-level orchestrator for the end-to-end `CCC` / `3C` workflow (`Changelog -> Codebase -> Commit`).
  - `ccc-commit`: Conventional Commits 1.0.0 parser, configurable rule-engine & typography linter, `commit.template`, `commit-msg` hook, and interactive `ccc.toml` configurator.
