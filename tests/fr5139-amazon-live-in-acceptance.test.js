'use strict';

/**
 * FR #5139: living parent closes when live IN amazon.json has products>0
 * (redqueen live worker invoke evidence on the issue).
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const gapNote = path.join(
  root,
  'docs',
  'feature-request-working-search-gap-2026-11-12.md',
);
const skillPath = path.join(
  root,
  '.grok',
  'skills',
  'harvest-agent-skills',
  'SKILL.md',
);

function readAscii(rel) {
  const buf = fs.readFileSync(path.join(root, rel));
  assert.ok(
    !(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf),
    `${rel} must be UTF-8 without BOM`,
  );
  const text = buf.toString('utf8');
  assert.ok(!/[^\x09\x0A\x0D\x20-\x7E]/.test(text), `${rel} must be ASCII`);
  return text;
}

describe('FR #5139 Amazon live IN acceptance', () => {
  it('working-search gap note records #5139 met via live IN products>0', () => {
    const text = readAscii('docs/feature-request-working-search-gap-2026-11-12.md');
    assert.doesNotMatch(text, /#5139 stays open/);
    assert.match(text, /#5139\b/);
    assert.match(text, /products greater than 0|products>0/);
    assert.match(text, /live IN/);
  });

  it('harvest lesson: close living parent on evidenced live IN; #5317 does not', () => {
    const t = readAscii('.grok/skills/harvest-agent-skills/SKILL.md');
    assert.match(t, /a-search#5139 living parent.*products>0/);
    assert.match(t, /#5317 does not Closes #5139/);
    assert.match(t, /require_machine=redqueen/);
  });

  it('gap note file exists on disk', () => {
    assert.ok(fs.existsSync(gapNote));
    assert.ok(fs.existsSync(skillPath));
  });
});