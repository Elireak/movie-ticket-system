# CHANGELOG format

Use this structure:

```markdown
# CHANGELOG

All notable changes to this project are documented here.

## YYYY-MM-DD

### Added
- ...

### Changed
- ...

### Fixed
- ...

### Docs
- ...

Validated: npm run lint; npm run build
```

Rules:
- Keep date blocks in reverse chronological order (latest first).
- Omit empty sub-sections if there are no entries.
- Use one bullet per distinct behavior change.
- Include user-visible impact first, then technical detail.
