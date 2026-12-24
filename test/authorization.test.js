import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadOAuthAuthority, loadOAuthDiagnostics } from '#one-mcp'

const oauth = await loadOAuthAuthority()
const diagnostics = await loadOAuthDiagnostics()

// Adapted from 1MCP v0.41.0 src/auth/oauthDiagnostics.test.ts (Apache-2.0).
// Copyright 2025 Zhipei Xu. Use node:test and the local authority helper.
test('OAuth diagnostics expose known messages and bounded metadata status codes', () => {
  const { oauthDiagnosticMessage, readOAuthDiagnostic, safeOAuthDiagnosticMessage } = diagnostics
  assert.equal(safeOAuthDiagnosticMessage(oauth.oauthAuthorityError()), oauthDiagnosticMessage('authority_mismatch'))
  for (const status of [400, 403, 404, 599]) {
    const message = oauthDiagnosticMessage('metadata_http_error', status)
    assert.equal(readOAuthDiagnostic(message).httpStatus, status)
    assert.equal(safeOAuthDiagnosticMessage(new Error(message)), message)
    assert.equal(safeOAuthDiagnosticMessage(message + ' extra'), undefined)
  }
  for (const status of [399, 600, 401.5]) {
    assert.equal(readOAuthDiagnostic(oauthDiagnosticMessage('metadata_http_error', status)).httpStatus, undefined)
  }
  assert.doesNotMatch(oauthDiagnosticMessage('private_destination_blocked'), /privateNetworkOrigins/)
})

test('OAuth diagnostics ignore arbitrary provider text and never invoke message getters', () => {
  let accessed = false
  const error = { get message() { accessed = true; return 'unexpected' } }
  assert.equal(diagnostics.safeOAuthDiagnosticMessage(error), undefined)
  assert.equal(accessed, false)
  assert.equal(diagnostics.safeOAuthDiagnosticMessage(new Error('unknown provider text')), undefined)
})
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
