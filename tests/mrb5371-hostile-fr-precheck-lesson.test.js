'use strict';

/**
 * docs/mrb-5371: pin harvest-agent-skills FR pre-check before re-implementing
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

describe('docs/mrb-5371 FR pre-check harvest lesson', () => {
  it('pins fetch origin/fr-N and gh pr list --head before re-implementing', () => {
    const t = skillText();
    assert.match(t, /harvest-tip:intake-in_ens_9e81f4445185/);
    assert.match(
      t,
      /Before re-implementing an FR, fetch origin\/fr-N and gh pr list --head fr-N/,
    );
    assert.match(
      t,
      /fetch origin\/fr-N and gh pr list --head fr-N[\s\S]{0,80}sibling seat may already have the PR open/,
    );
  });
});