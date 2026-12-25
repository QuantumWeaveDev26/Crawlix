import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, keyHex] = String(stored || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function createSessionToken() {
  return `sess_${crypto.randomBytes(24).toString('hex')}`;
}

export const PLAN_CATALOG = {
  free: { id: 'free', name: 'Free', monthlyUsd: 0, creditsUsd: 5 },
  starter: { id: 'starter', name: 'Starter', monthlyUsd: 19, creditsUsd: 19 },
  scale: { id: 'scale', name: 'Scale', monthlyUsd: 199, creditsUsd: 199 },
  business: { id: 'business', name: 'Business', monthlyUsd: 999, creditsUsd: 999 }
};

export function validateX402Header(req) {
  const header = req.headers['x-payment'] || req.headers['x-402-payment'];
  if (!header) return { present: false, valid: false };
  try {
    const decoded = JSON.parse(Buffer.from(String(header), 'base64').toString('utf8'));
    const ok = Boolean(decoded && decoded.scheme && Number(decoded.amountUsd) > 0);
    return { present: true, valid: ok, amountUsd: Number(decoded.amountUsd || 0), scheme: decoded.scheme };
  } catch {
    return { present: true, valid: false };
  }
}

export async function getRunnerCapabilities() {
  const dockerEnabled = process.env.DOCKER_ENABLED === '1';
  let dockerAvailable = false;
  if (dockerEnabled) {
    try {
      await execFileAsync('docker', ['version', '--format', '{{.Server.Version}}'], { timeout: 3000 });
      dockerAvailable = true;
    } catch {
      dockerAvailable = false;
    }
  }
  return {
    httpCrawler: true,
    dockerEnabled,
    dockerAvailable,
    proxyConfigured: Boolean(process.env.Crawlix_PROXY_URL),
    stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
    oauthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID || process.env.GITHUB_CLIENT_ID),
    x402Configured: Boolean(process.env.X402_RECEIVER_WALLET)
  };
}

export function resolveProxyConfig() {
  return {
    configured: Boolean(process.env.Crawlix_PROXY_URL),
    provider: process.env.Crawlix_PROXY_URL ? 'External Rotating Proxy' : 'Direct HTTP (Local)',
    groups: ['DATACENTER', 'RESIDENTIAL', 'GOOGLE_SERP']
  };
}
