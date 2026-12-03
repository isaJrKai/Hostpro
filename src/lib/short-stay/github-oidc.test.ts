import { describe, expect, test } from 'bun:test';
import { generateKeyPairSync, sign } from 'node:crypto';
import { verifyGitHubActionsOidcToken } from './github-oidc';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const signingJwk = {
  ...publicKey.export({ format: 'jwk' }),
  kid: 'hostpro-test-key',
  alg: 'RS256',
  use: 'sig',
} as JsonWebKey & { kid: string; alg: string; use: string };

const mockGitHubFetch = (async () => new Response(JSON.stringify({ keys: [signingJwk] }), {
  status: 200,
  headers: { 'content-type': 'application/json' },
})) as typeof fetch;

function createToken(overrides: Record<string, unknown> = {}): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({ alg: 'RS256', typ: 'JWT', kid: signingJwk.kid });
  const payload = encode({
    iss: 'https://token.actions.githubusercontent.com',
    aud: 'hostpro-short-stay-sync',
    sub: 'repo:isaJrKai/Hostpro:ref:refs/heads/main',
    exp: Math.floor(Date.now() / 1000) + 300,
    nbf: Math.floor(Date.now() / 1000) - 5,
    iat: Math.floor(Date.now() / 1000) - 5,
    repository: 'isaJrKai/Hostpro',
    repository_id: '1393744739',
    ref: 'refs/heads/main',
    workflow_ref: 'isaJrKai/Hostpro/.github/workflows/short-stay-sync.yml@refs/heads/main',
    event_name: 'schedule',
    ...overrides,
  });
  const input = `${header}.${payload}`;
  return `${input}.${sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')}`;
}

describe('GitHub Actions cron identity', () => {
  test('accepts a token from the exact HostPro scheduled workflow on main', async () => {
    expect(await verifyGitHubActionsOidcToken(createToken(), Date.now(), mockGitHubFetch)).toBe(true);
  });

  test('rejects other repositories, branches, workflow files and events', async () => {
    for (const overrides of [
      { repository: 'attacker/other' },
      { repository_id: '12345' },
      { ref: 'refs/heads/feature' },
      { workflow_ref: 'isaJrKai/Hostpro/.github/workflows/quality.yml@refs/heads/main' },
      { event_name: 'pull_request' },
      { aud: 'some-other-service' },
    ]) {
      expect(await verifyGitHubActionsOidcToken(createToken(overrides), Date.now(), mockGitHubFetch)).toBe(false);
    }
  });

  test('rejects malformed tokens and invalid signatures', async () => {
    expect(await verifyGitHubActionsOidcToken('not-a-jwt', Date.now(), mockGitHubFetch)).toBe(false);
    const token = createToken();
    const parts = token.split('.');
    const replacement = parts[2][0] === 'A' ? 'B' : 'A';
    parts[2] = replacement + parts[2].slice(1);
    expect(await verifyGitHubActionsOidcToken(parts.join('.'), Date.now(), mockGitHubFetch)).toBe(false);
  });
});
