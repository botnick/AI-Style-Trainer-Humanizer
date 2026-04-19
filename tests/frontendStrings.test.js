const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

test('public/app.js passes syntax check', () => {
  const result = spawnSync(process.execPath, ['--check', path.join(ROOT, 'public', 'app.js')], {
    encoding: 'utf8',
  });

  assert.equal(result.status, 0, result.stderr || result.stdout || 'node --check failed');
});

test('public/app.js builds chat payload with canonical extraSystemPrompt only', () => {
  const source = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  assert.ok(source.includes('extraSystemPrompt: systemPromptInput.value'));
  assert.ok(!source.includes('systemPrompt: systemPromptInput.value'));
});
