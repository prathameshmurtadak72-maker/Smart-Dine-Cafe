import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenRole } from './tokenRole.js';

function storageWith(token) {
  return { getItem: key => key === 'token' ? token : null };
}
function jwt(payload) {
  return 'header.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.signature';
}

test('reads the restaurant owner role', () => {
  assert.equal(tokenRole(storageWith(jwt({ role: 'RESTAURANT_OWNER' }))), 'RESTAURANT_OWNER');
});
test('reads staff roles without changing them', () => {
  assert.equal(tokenRole(storageWith(jwt({ role: 'KITCHEN' }))), 'KITCHEN');
});
test('treats missing tokens as unauthenticated', () => {
  assert.equal(tokenRole(storageWith(null)), null);
});
test('rejects malformed tokens and invalid JSON', () => {
  assert.equal(tokenRole(storageWith('not-a-jwt')), null);
  assert.equal(tokenRole(storageWith('header.%%%bad.signature')), null);
});
test('rejects tokens without a role claim', () => {
  assert.equal(tokenRole(storageWith(jwt({ sub: 'owner@example.test' }))), null);
});
test('handles unavailable session storage', () => {
  assert.equal(tokenRole(null), null);
});
