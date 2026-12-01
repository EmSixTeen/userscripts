# Userscripts repo

- Each script is `<site>/<name>.user.js` with a Tampermonkey header; auto-update uses `@version`.
- Any change to a `.user.js` MUST bump `@version` (semver: patch = fix, minor = new feature/rule).
- When asked to "update git": commit with a short imperative message, then push to `main`.
- Enable hooks once per clone: `git config core.hooksPath .githooks`
