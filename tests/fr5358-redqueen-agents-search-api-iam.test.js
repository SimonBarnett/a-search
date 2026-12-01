'use strict';

/**
 * FR #5358: cloud shop seats using a-search-redqueen-agents must SigV4 POST /search
 * and GET|POST /selftest (same HttpIamAuthorizer grant as annotator).
 */

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

describe('FR #5358 redqueen agents execute-api Invoke', () => {
  it('CDK grants SearchHttpApiInvoke to annotator and agents principals', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'cdk', 'lib', 'a-search-stack.js'),
      'utf8',
    );
    assert.match(src, /FR #5358/);
    assert.match(src, /grantSearchHttpApiInvoke/);
    assert.match(src, /grantSearchHttpApiInvoke\(redqueenAnnotator\)/);
    assert.match(src, /grantSearchHttpApiInvoke\(redqueenAgents\)/);
    assert.match(src, /SearchHttpApiInvoke/);
    assert.match(src, /SearchApiUrlDescribeStacks/);
    assert.match(src, /execute-api:Invoke/);
    assert.match(src, /a-search-redqueen-agents/);
    assert.match(src, /a-search-redqueen-annotator/);
  });

  it('deploy.md lists both shop IAM users for /search SigV4', () => {
    const text = fs.readFileSync(
      path.join(ROOT, 'docs', 'deploy.md'),
      'utf8',
    );
    assert.match(text, /a-search-redqueen-annotator/);
    assert.match(text, /a-search-redqueen-agents/);
    assert.match(text, /execute-api:Invoke/);
  });
});