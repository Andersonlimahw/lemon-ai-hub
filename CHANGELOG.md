# Changelog

## [Unreleased]

### Added
- **device-showcase plugin**: Product page around real devices, for apps pages, portfolios and showcases. An endless shelf of iPhone 18 Pro Max and MacBook Pro 16 renders, then one full field of colour per product, with parallax, fields that slide over each other and a laptop that opens and scrolls its site. Ships the renders, one stylesheet, one dependency-free script, and tools to capture the real screens, mount them, check the page in a browser and film it. Works in plain HTML and React, with reduced motion covered. Includes an example page with four invented products.
- **unslop-ui plugin**: Cross-harness UI anti-slop skill vendored from [felipebasurto/unslop-ui](https://github.com/felipebasurto/unslop-ui) (MIT). Cuts AI tells from interface copy, charts and dashboards (rules U1–U16) and, with `--surface`, gradients/glows, off-scale spacing, heavy weights and decorative motion (U17–U20). Includes `references/` (tokens, examples, fallback) and `scripts/` (`count_tells.py`, `load_unslop.py`). Integrated into `design-expert` as the eighth companion (`design-expert:unslop-ui`), wired into its anti-AI-slop gate and verification gate.
- **ai-benchmark-expert plugin**: Multi-provider LLM benchmark. Gives the same task to many models as headless CLI subagents (Claude Code, Codex, Gemini CLI, OpenCode/MiniMax, mm-run or any command) in isolated git workdirs, runs hidden deterministic checks, scores anonymised output with a blind LLM judge on an 8-dimension weighted rubric (tiers A/B/C/D), and renders one self-contained interactive HTML report (leaderboard, quality-vs-cost Pareto, efficiency, rubric heatmap, sortable table, per-run evidence, methodology). Includes `ai-benchmark-runner` agent, example suite and offline tests.
- **motion-movie-expert plugin**: Cross-harness orchestrator for creating and editing motion videos — master-prompt template (PT-BR) and storyboard contract, seam-law choreography, motion-graphics shots, HyperFrames/`seek(t)` production, voice↔video sync (`scripts/build_timeline.py`: timestamps → timeline, SRT/VTT, dwell/readability warnings), UI motion patterns, FFmpeg edit recipes and render QC (`scripts/qc.sh`). Includes `motion-director` and `motion-qc` agents. Upstream skills curated with prompt-injection/supply-chain gating (no runtime self-updates, confirmed installs/uploads/publishing).
- **smart-handoff plugin**: Runtime-agnostic session handoff protocol. Pauses long-running AI coding sessions when context/token budget is nearly exhausted (~90-95%), writes a self-contained handoff file, commits, pushes, and stops — enabling any runtime (Claude Code, Codex, Antigravity/Agy, OpenCode, Gemini CLI) to cleanly resume. Includes `handoff-writer` and `handoff-resumer` agents plus a handoff template.

## [1.2.0] - 2026-07-11

### Added
- **git-expert**: 23 new skills (merge, worktree, rebase, stash, revert, cherry-pick, tag, remote, log, blame, reflog, clean, reset, config, hooks, push, pull, fetch, diff, branch, switch, clone, submodule) — total 25 skills.
- **gh-expert**: 17 new skills (issue, release, repo, codespace, gist, project, workflow, search, label, secret, discussion, org, ruleset, copilot, config, browse, auth) — total 18 skills.
- All skills documented with full CLI capabilities, usage triggers, and safety warnings.

## [1.1.0] - 2026-07-11

### Added
- **git-expert plugin**: Advanced version control with semantic commits (`git-commit`) and AI-guided bisect (`git-bisect-ai`) skills.
- **gh-expert plugin**: GitHub CLI automation with PR management, issue tracking, and workflow skills (`gh-pr`).
- `git-bisect-ai` migrated from standalone plugin to skill inside `git-expert`.

### Changed
- README: added `git-expert` and `gh-expert` to plugin table.
- Marketplace: registered `git-expert` and `gh-expert` plugins.
