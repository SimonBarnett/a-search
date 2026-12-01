'use strict';

/**
 * docs/mrb-5372: pin harvest-agent-skills sibling-FR reuse (do not second PR)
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

describe('docs/mrb-5372 sibling FR open reuse lesson', () => {
  it('pins reset worktree, scoped test, DONE reuse URL contiguous', () => {
    const t = skillText();
    assert.match(t, /harvest-tip:intake-in_ens_e3751a6c4815/);
    assert.match(t, /reset worktree to origin\/fr-N/);
    assert.match(t, /run scoped test/);
    assert.match(t, /do not second PR/);
    assert.match(
      t,
      /reset worktree to origin\/fr-N[\s\S]{0,120}do not second PR/,
    );
  });
});