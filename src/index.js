import fs from 'node:fs';
import path from 'node:path';

const SECRET_PATTERNS = [
  { name: 'Anthropic API Key', regex: /sk-ant-[a-zA-Z0-9_-]{10,}/ },
  { name: 'OpenAI-style Secret Key', regex: /sk-[a-zA-Z0-9]{20,}/ },
  { name: 'GitHub Personal Access Token', regex: /gh[pousr]_[A-Za-z0-9_]{20,}/ },
  { name: 'GitLab Token', regex: /glpat-[A-Za-z0-9_-]{20,}/ },
  { name: 'Slack Token', regex: /xox[baprs]-[A-Za-z0-9-]{10,}/ }
];

const SKILL_NAME_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Estimates rough token count (~4 characters per token).
 */
export function estimateTokens(text) {
  return Math.ceil((text || '').length / 4);
}

/**
 * Validates a SKILL.md file against the Agent Skills YAML frontmatter spec.
 */
export function lintSkillMarkdown(content, filePath = 'SKILL.md') {
  const issues = [];
  const trimmed = content.trim();

  if (!trimmed.startsWith('---')) {
    issues.push({
      severity: 'error',
      file: filePath,
      rule: 'skill-frontmatter-missing',
      message: 'SKILL.md must begin with a YAML frontmatter block (---).'
    });
    return issues;
  }

  const endIdx = trimmed.indexOf('\n---', 3);
  if (endIdx === -1) {
    issues.push({
      severity: 'error',
      file: filePath,
      rule: 'skill-frontmatter-unclosed',
      message: 'YAML frontmatter block is missing a closing "---" delimiter.'
    });
    return issues;
  }

  const frontmatter = trimmed.slice(3, endIdx);
  const nameMatch = frontmatter.match(/^name:\s*(.+)$/m);

  if (!nameMatch || !nameMatch[1].trim()) {
    issues.push({
      severity: 'error',
      file: filePath,
      rule: 'skill-name-required',
      message: 'Frontmatter must define a non-empty "name:" field.'
    });
  } else {
    const skillName = nameMatch[1].trim().replace(/^["']|["']$/g, '');
    if (skillName.length > 64 || !SKILL_NAME_REGEX.test(skillName)) {
      issues.push({
        severity: 'error',
        file: filePath,
        rule: 'skill-name-format',
        message: `Skill name "${skillName}" must be 1-64 chars using only lowercase letters, numbers, and single hyphens.`
      });
    }
  }

  if (!/^description:\s*.+/m.test(frontmatter)) {
    issues.push({
      severity: 'error',
      file: filePath,
      rule: 'skill-description-required',
      message: 'Frontmatter must define a non-empty "description:" field.'
    });
  }

  const tokens = estimateTokens(trimmed);
  if (tokens > 5000) {
    issues.push({
      severity: 'warning',
      file: filePath,
      rule: 'skill-token-budget',
      message: `Skill is ~${tokens} tokens. Keep SKILL.md instructions under 5,000 tokens and move extra docs to references/.`
    });
  }

  return issues;
}

/**
 * Validates .mcp.json / claude_desktop_config.json for syntax, structure, and secret leaks.
 */
export function lintMcpConfig(content, filePath = '.mcp.json') {
  const issues = [];
  let parsed;

  try {
    parsed = JSON.parse(content);
  } catch (err) {
    issues.push({
      severity: 'error',
      file: filePath,
      rule: 'mcp-invalid-json',
      message: `Invalid JSON syntax: ${err.message}`
    });
    return issues;
  }

  if (!parsed || typeof parsed !== 'object' || !parsed.mcpServers || typeof parsed.mcpServers !== 'object') {
    issues.push({
      severity: 'error',
      file: filePath,
      rule: 'mcp-missing-servers',
      message: 'Configuration must contain a top-level "mcpServers" object.'
    });
    return issues;
  }

  for (const [serverName, config] of Object.entries(parsed.mcpServers)) {
    if (!config.command && !config.url) {
      issues.push({
        severity: 'error',
        file: filePath,
        rule: 'mcp-missing-entrypoint',
        message: `Server "${serverName}" must specify either "command" (stdio) or "url" (HTTP/SSE).`
      });
    }

    if (config.env && typeof config.env === 'object') {
      for (const [envKey, envVal] of Object.entries(config.env)) {
        const strVal = String(envVal);
        for (const pattern of SECRET_PATTERNS) {
          if (pattern.regex.test(strVal)) {
            issues.push({
              severity: 'error',
              file: filePath,
              rule: 'mcp-hardcoded-secret',
              message: `Possible ${pattern.name} hardcoded in "${serverName}.env.${envKey}". Use environment variable references instead.`
            });
          }
        }
      }
    }
  }

  return issues;
}

/**
 * Validates CLAUDE.md or AGENTS.md repository context files.
 */
export function lintContextMarkdown(content, filePath = 'CLAUDE.md') {
  const issues = [];
  const trimmed = content.trim();

  if (!trimmed) {
    issues.push({
      severity: 'error',
      file: filePath,
      rule: 'context-empty',
      message: `${filePath} is empty.`
    });
    return issues;
  }

  if (!/^#+\s+/m.test(trimmed)) {
    issues.push({
      severity: 'warning',
      file: filePath,
      rule: 'context-no-headings',
      message: 'Add Markdown headings (##) to structure rules clearly for AI agents.'
    });
  }

  const tokens = estimateTokens(trimmed);
  if (tokens > 3500) {
    issues.push({
      severity: 'warning',
      file: filePath,
      rule: 'context-token-bloat',
      message: `${filePath} is ~${tokens} tokens. Keep root context files concise (<3,500 tokens) to preserve context window.`
    });
  }

  return issues;
}

/**
 * Recursively scans a directory for AI agent config files and lints them.
 */
export function lintDirectory(rootDir) {
  const results = [];
  const ignoreDirs = new Set(['node_modules', '.git', 'dist', 'build', '.next']);

  function walk(currentDir) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (ignoreDirs.has(entry.name)) continue;
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(rootDir, fullPath);

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        if (entry.name === 'SKILL.md') {
          results.push(...lintSkillMarkdown(fs.readFileSync(fullPath, 'utf8'), relPath));
        } else if (entry.name === '.mcp.json' || entry.name === 'claude_desktop_config.json') {
          results.push(...lintMcpConfig(fs.readFileSync(fullPath, 'utf8'), relPath));
        } else if (entry.name === 'CLAUDE.md' || entry.name === 'AGENTS.md') {
          results.push(...lintContextMarkdown(fs.readFileSync(fullPath, 'utf8'), relPath));
        }
      }
    }
  }

  walk(rootDir);
  return results;
}
