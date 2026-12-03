import { createPublicKey, verify as verifySignature } from 'node:crypto';

const GITHUB_ISSUER = 'https://token.actions.githubusercontent.com';
const GITHUB_JWKS_URL = 'https://token.actions.githubusercontent.com/.well-known/jwks';
const EXPECTED_AUDIENCE = 'hostpro-short-stay-sync';
const EXPECTED_REPOSITORY = 'isaJrKai/Hostpro';
const EXPECTED_REPOSITORY_ID = '1393744739';
const EXPECTED_REF = 'refs/heads/main';
const EXPECTED_SUBJECT = `repo:${EXPECTED_REPOSITORY}:ref:${EXPECTED_REF}`;
const EXPECTED_WORKFLOW = `${EXPECTED_REPOSITORY}/.github/workflows/short-stay-sync.yml@${EXPECTED_REF}`;

type GitHubSigningKey = JsonWebKey & {
  kid?: string;
  alg?: string;
  use?: string;
};

let cachedKeys: { keys: GitHubSigningKey[]; expiresAt: number } | null = null;

async function getGitHubSigningKeys(now: number, fetcher: typeof fetch): Promise<GitHubSigningKey[]> {
  if (cachedKeys && cachedKeys.expiresAt > now) return cachedKeys.keys;

  const response = await fetcher(GITHUB_JWKS_URL, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error('Unable to load GitHub signing keys');

  const body = await response.json() as { keys?: GitHubSigningKey[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error('GitHub signing keys are unavailable');
  }

  cachedKeys = {
    keys: body.keys.filter((key) => key.kty === 'RSA' && key.kid && (!key.alg || key.alg === 'RS256')),
    expiresAt: now + 5 * 60_000,
  };
  return cachedKeys.keys;
}

function decodeJsonSegment<T>(segment: string): T {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as T;
}

/**
 * Validates a short-lived GitHub Actions OIDC token scoped to this repository,
 * the protected main ref, and this exact scheduled workflow. This avoids
 * storing a second copy of a cron credential in GitHub Actions secrets.
 */
export async function verifyGitHubActionsOidcToken(token: string, now = Date.now(), fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    if (!token || token.length > 20_000) return false;
    const parts = token.split('.');
    if (parts.length !== 3 || parts.some((part) => !part)) return false;

    const header = decodeJsonSegment<{ alg?: string; kid?: string }>(parts[0]);
    if (header.alg !== 'RS256' || !header.kid) return false;

    const claims = decodeJsonSegment<{
      iss?: string;
      aud?: string | string[];
      sub?: string;
      exp?: number;
      nbf?: number;
      iat?: number;
      repository?: string;
      repository_id?: string | number;
      ref?: string;
      workflow_ref?: string;
      event_name?: string;
    }>(parts[1]);

    const nowSeconds = Math.floor(now / 1000);
    const audienceMatches = claims.aud === EXPECTED_AUDIENCE ||
      (Array.isArray(claims.aud) && claims.aud.includes(EXPECTED_AUDIENCE));

    if (
      claims.iss !== GITHUB_ISSUER ||
      !audienceMatches ||
      claims.sub !== EXPECTED_SUBJECT ||
      claims.repository !== EXPECTED_REPOSITORY ||
      String(claims.repository_id) !== EXPECTED_REPOSITORY_ID ||
      claims.ref !== EXPECTED_REF ||
      claims.workflow_ref !== EXPECTED_WORKFLOW ||
      !['schedule', 'workflow_dispatch'].includes(claims.event_name ?? '') ||
      typeof claims.exp !== 'number' ||
      claims.exp <= nowSeconds ||
      (typeof claims.nbf === 'number' && claims.nbf > nowSeconds + 30) ||
      (typeof claims.iat === 'number' && claims.iat > nowSeconds + 30)
    ) return false;

    const key = (await getGitHubSigningKeys(now, fetcher)).find((candidate) => candidate.kid === header.kid);
    if (!key || key.use && key.use !== 'sig') return false;

    const publicKey = createPublicKey({ key, format: 'jwk' });
    const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`);
    const signature = Buffer.from(parts[2], 'base64url');
    return verifySignature('RSA-SHA256', signingInput, publicKey, signature);
  } catch {
    // Fail closed: invalid tokens, failed key fetches and malformed claims
    // must never authorize a sync run.
    return false;
  }
}
