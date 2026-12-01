import assert from 'node:assert/strict';
import test from 'node:test';
import { renderHomeHtml, renderPrivacyHtml, renderTermsHtml } from './legal.routes';

test('legal pages render store-compliant privacy policy and terms of use', () => {
  const home = renderHomeHtml();
  assert.ok(home.includes('MY LIFE OS'));
  assert.ok(home.includes('MTN Mobile Money'));
  assert.ok(home.includes('Orange Money'));
  assert.ok(home.includes('/privacy'));
  assert.ok(home.includes('/terms'));

  const privacy = renderPrivacyHtml();
  assert.ok(privacy.includes('MY LIFE OS'));
  assert.ok(privacy.includes('Accessibility Service'));
  assert.ok(privacy.includes('Delete your account'));

  const terms = renderTermsHtml();
  assert.ok(terms.includes('MY LIFE OS'));
  assert.ok(terms.includes('Terms of Use'));
});
