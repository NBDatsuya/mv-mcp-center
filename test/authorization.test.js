import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadOAuthAuthority } from '#one-mcp'

const oauth = await loadOAuthAuthority()
const context = {
  owner: 'test-owner',
  source: 'example',
  route: { kind: 'http', connectionKey: 'example', url: 'https://example.org/mcp' },
  configuration: 'revision-1',
}
const authority = {
  ...context,
  version: 1,
  issuer: 'https://example.org',
  resource: context.route.url,
  authorizationEndpoint: 'https://example.org/authorize',
  tokenEndpoint: 'https://example.org/token',
  requireIssuer: true,
}

test('OAuth authority tracks the owner, source, route and configuration', () => {
  assert.ok(oauth.matchesAuthorityContext(authority, context))
  for (const change of [
    { owner: 'another-owner' },
    { source: 'other' },
    { route: { ...context.route, connectionKey: 'other' } },
    { configuration: 'revision-2' },
  ]) {
    assert.equal(oauth.matchesAuthorityContext(authority, { ...context, ...change }), false)
  }
  assert.ok(oauth.sameAuthority(authority, structuredClone(authority)))
  assert.equal(oauth.sameAuthority(authority, { ...authority, issuer: 'https://other.example.org' }), false)
  assert.equal(oauth.OAuthAuthoritySchema.safeParse({ ...authority, resource: 'invalid' }).success, false)
})

test('Node type stripping preserves both upstream denial codes', () => {
  for (const code of ['access_denied', 'provider_error']) {
    const error = new oauth.OAuthAuthorizationDeniedError(code)
    assert.ok(error instanceof Error)
    assert.equal(error.errorCode, code)
  }
})
