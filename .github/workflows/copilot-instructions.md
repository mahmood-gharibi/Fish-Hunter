# Modern Web Guidance

When writing or refactoring web features (HTML, CSS, JS, UI components):
- Follow Chrome's Modern Web Guidance.
- Check the local guides in `.skills/` before implementing dialogs, popovers, animations, or layout logic.
- Prefer native platform APIs: `<dialog>`, Popover API, CSS Anchor Positioning, and Container Queries.
- Use `scheduler.yield()` for heavy JavaScript tasks to keep INP fast.