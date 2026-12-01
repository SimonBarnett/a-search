'use strict';

/**
 * docs/mrb-5367: pin harvest-agent-skills Kelkoo #5058 closure + worktree npm ci
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const skillPath = path.join(
  __dirname,
  '..',
  '.grok',
  'skills',
  'harvest-agent-skills',
  'SKILL.md',
);

function skillText() {
  return fs.readFileSync(skillPath, 'utf8').replace(/^\uFEFF/, '');
}

describe('docs/mrb-5367 Kelkoo #5058 harvest lesson', () => {
  it('pins gitignored .env + Simon deploy before FR close and npm ci for synth', () => {
    const t = skillText();
    assert.match(t, /harvest-tip:intake-in_ens_e5e570faffb4/);
    assert.match(
      t,
      /Kelkoo FR closes only after gitignored \.env \+ Simon-authorized deploy/,
    );
    assert.match(t, /worktree synth pin needs npm ci locally/);
    assert.match(
      t,
      /gitignored \.env \+ Simon-authorized deploy[\s\S]{0,120}npm ci locally/,
    );
  });
});