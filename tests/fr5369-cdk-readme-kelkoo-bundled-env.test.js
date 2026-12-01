'use strict';

/**
 * FR #5369: cdk/README.md must match secrets-matrix / FR #5058 — Kelkoo bundled
 * providers/live/kelkoo/.env only (no kelkooProviderSecretArn).
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const readmePath = path.join(root, 'cdk', 'README.md');
const matrixPath = path.join(root, 'docs', 'secrets-matrix.md');

function utf8NoBom(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(
    buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf,
    false,
    `${filePath} must be UTF-8 without BOM`,
  );
  return buf.toString('utf8');
}

describe('FR #5369 cdk/README Kelkoo credentials doc', () => {
  it('Kelkoo uses bundled .env like secrets-matrix; no SM -c flag in deploy example', () => {
    const readme = utf8NoBom(readmePath);
    const matrix = utf8NoBom(matrixPath);

    assert.match(matrix, /kelkoo.*bundled `\.env`/i);
    assert.match(matrix, /KELKOO_API_KEY/);

    assert.match(
      readme,
      /providers\/live\/kelkoo\/\.env/,
      'cdk/README must document Kelkoo bundled .env path',
    );
    assert.match(readme, /Do not pass `kelkooProviderSecretArn`/);
    assert.doesNotMatch(
      readme,
      /-c kelkooProviderSecretArn/,
      'deploy example must omit kelkooProviderSecretArn',
    );
    assert.doesNotMatch(
      readme,
      /impact,\s*kelkoo\) reads credential keys from a \*\*per-source\*\* Secrets Manager/i,
      'Kelkoo must not be listed among per-source SM workers',
    );
  });
});