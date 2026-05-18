# Repository Guidelines

## Project Structure & Module Organization
This repository is currently in an initial state (no source tree yet). Use the layout below for new contributions so the codebase stays predictable:

- `src/`: application or library source code, organized by feature/module.
- `tests/`: automated tests mirroring `src/` paths.
- `assets/`: static files (images, fixtures, sample data).
- `docs/`: design notes, architecture decisions, and onboarding docs.

Example: `src/auth/login.ts` should have a corresponding test such as `tests/auth/login.test.ts`.

## Build, Test, and Development Commands
No build system is committed yet. When introducing tooling, expose consistent scripts via a single entry point (for example `Makefile` or `package.json` scripts) and document them here.

Recommended baseline commands:

- `npm install`: install dependencies.
- `npm run dev`: run local development mode.
- `npm test`: execute unit/integration tests.
- `npm run lint`: run static analysis and style checks.
- `npm run build`: produce production artifacts.

## Coding Style & Naming Conventions
Use 4 spaces for indentation in Python and 2 spaces for JSON/YAML/Markdown. Keep lines reasonably short (target <= 100 chars where practical).

- Files/directories: `kebab-case` (`user-profile.ts`).
- Classes/types: `PascalCase`.
- Functions/variables: `camelCase`.
- Constants/env keys: `UPPER_SNAKE_CASE`.

Adopt a formatter/linter early (for example Prettier + ESLint, or Black + Ruff) and run it before opening a PR.

## Testing Guidelines
Place tests under `tests/` with names matching module intent (`*.test.*` or `test_*.py`, depending on stack). Cover new logic and edge cases, not only happy paths.

Minimum expectation for each PR:

- tests for new behavior;
- updates to outdated tests;
- all test commands passing locally.

## Commit & Pull Request Guidelines
Git history is not available in this environment, so use Conventional Commits going forward:
`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`.

PRs should include:

- a clear summary of changes and motivation;
- linked issue/ticket (`Closes #123`) when applicable;
- test evidence (command output or checklist);
- screenshots for UI changes.

## Security & Configuration Tips
Never commit secrets. Keep local configuration in ignored files like `.env.local`, and provide safe defaults in `.env.example`.

## Documentation Discipline (Mandatory)
After any non-trivial change (feature, fix, refactor, API/data-model update, tooling update):

- update `CHANGELOG.md` with a dated entry;
- update `docs/PROJECT_MEMORY.md` with the latest state and open gaps;
- include validation status (`Validated:` or `Not run:` with reason).

Use the project skill at `skills/doc-changelog-maintainer/SKILL.md` to run this workflow
consistently.

## Session Bootstrap (Mandatory)
At the beginning of each Codex session, read these files in order before implementation:

1. `docs/PROJECT_MEMORY.md`
2. `CHANGELOG.md` (latest date block first)
3. `AGENTS.md`
4. `skills/doc-changelog-maintainer/SKILL.md`

This bootstrap replaces ad-hoc "please fully learn the project" prompts and keeps session
context consistent.
