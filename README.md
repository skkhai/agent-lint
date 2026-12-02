# agent-lint

Zero-dependency linter, token-budget auditor, and secret scanner for `CLAUDE.md`, `AGENTS.md`, `SKILL.md`, and `.mcp.json` files.

## Features
- **Zero Dependencies:** Built purely on Node.js built-in modules (`node:fs`, `node:path`) with zero third-party packages.
- **Prevents Credential Leaks:** Catches hardcoded API keys and tokens in `.mcp.json` `env` blocks before they hit Git.
- **Validates Agent Specs:** Enforces YAML frontmatter and naming rules in `SKILL.md` and flags bloated `CLAUDE.md` / `AGENTS.md` files.
- **CLI + Library API:** Run in CI pipelines or import directly into downstream developer tools.

## CLI Usage
```bash
npx agent-lint .
```

## Programmatic Library API
```javascript
import { lintDirectory, lintMcpConfig, lintSkillMarkdown } from 'agent-lint';

const issues = lintDirectory('./my-repo');
console.log(issues);
```

## Run Tests
```bash
npm test
```

## License
MIT
