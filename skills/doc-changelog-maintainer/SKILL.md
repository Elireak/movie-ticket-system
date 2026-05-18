---
name: doc-changelog-maintainer
description: Keep project documentation and CHANGELOG in sync with every code/config/data-model change. Use when Codex finishes any repository modification and must record what changed, why it changed, validation status, and open follow-up items by updating CHANGELOG.md and docs/PROJECT_MEMORY.md.
---

# Doc Changelog Maintainer

Apply this workflow after every non-trivial repository change (feature, fix, refactor,
schema/data-model update, API behavior update, build/tooling change).

## Required outputs

1. Update `CHANGELOG.md` in the repository root.
2. Update `docs/PROJECT_MEMORY.md` with the latest system snapshot and decisions.

Do not skip these outputs unless the user explicitly says not to update docs/changelog.

## Workflow

1. Gather delta
- List the changed files.
- Identify behavior impact, API impact, data impact, and compatibility risk.
- Note executed validation (lint/build/test/manual checks) and results.

2. Update `CHANGELOG.md`
- Use date heading `## YYYY-MM-DD`.
- Add entries under one of: `Added`, `Changed`, `Fixed`, `Docs`.
- Keep each bullet concrete and traceable to affected modules/files.
- Mention validation status in the same date block.

3. Update `docs/PROJECT_MEMORY.md`
- Refresh these sections when impacted:
  - `Current Architecture`
  - `Key Workflows`
  - `Recent Decisions`
  - `Known Gaps`
  - `Next Priority Items`
- Record what is now true about the system, not the implementation journey.
- Keep this file concise enough to be the first file read in future sessions.

4. Consistency check
- Ensure `CHANGELOG.md` and `docs/PROJECT_MEMORY.md` do not conflict.
- Ensure new features/fixes in changelog are reflected in project memory.
- Ensure pending items are listed only in `Known Gaps` or `Next Priority Items`.

## Entry quality bar

- Prefer short, high-signal bullets over narratives.
- Always include impacted domain (auth, profile, reviews, orders, movies, data seeding, etc.).
- Always include validation status: `Validated: ...` or `Not run: ...`.
- If validation was not run, explicitly state why.

## Templates

- Changelog format: `references/changelog-format.md`
- Project memory format: `references/project-memory-format.md`
