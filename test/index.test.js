import test from 'node:test';
import assert from 'node:assert/strict';
import { lintSkillMarkdown, lintMcpConfig, lintContextMarkdown } from '../src/index.js';

test('lintSkillMarkdown passes valid SKILL.md', () => {
  const valid = `---\nname: code-reviewer\ndescription: Reviews pull requests for bugs and edge cases.\n---\n# Instructions\nCheck tests.`;
  assert.equal(lintSkillMarkdown(valid).length, 0);
});

test('lintSkillMarkdown catches missing frontmatter', () => {
  const invalid = `# Just Markdown\nNo YAML header here.`;
  const issues = lintSkillMarkdown(invalid);
  assert.equal(issues[0].rule, 'skill-frontmatter-missing');
});

test('lintSkillMarkdown catches invalid uppercase or spaced names', () => {
  const badName = `---\nname: My_Skill Name\ndescription: Does something.\n---\nBody`;
  const issues = lintSkillMarkdown(badName);
  assert.equal(issues.some(i => i.rule === 'skill-name-format'), true);
});

test('lintMcpConfig catches hardcoded API keys', () => {
  const leakyConfig = JSON.stringify({
    mcpServers: {
      github: {
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-github'],
        env: {
          GITHUB_TOKEN: 'ghp_1234567890abcdefghijklmnop'
        }
      }
    }
  });
  const issues = lintMcpConfig(leakyConfig);
  assert.equal(issues.some(i => i.rule === 'mcp-hardcoded-secret'), true);
});

test('lintContextMarkdown flags empty files', () => {
  const issues = lintContextMarkdown('   ');
  assert.equal(issues[0].rule, 'context-empty');
});
