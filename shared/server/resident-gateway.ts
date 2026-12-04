import { Resolver } from "node:dns/promises";
import { isIPv4 } from "node:net";

const GATEWAY_HOST = "res.proxy-seller.com";
const MAX_CACHE_MS = 5 * 60 * 1000;
const STALE_GRACE_MS = 2 * 60 * 1000;
const RETRY_MS = 10 * 1000;

const resolver = new Resolver({ timeout: 1000, tries: 2 });
let cachedIp: string | null = null;
let refreshAfter = 0;
let staleUntil = 0;
let pendingLookup: Promise<void> | undefined;

async function refreshGatewayIp() {
  try {
    const records = await resolver.resolve4(GATEWAY_HOST, { ttl: true });
    const gateway = records.find(({ address }) => isIPv4(address));
    if (gateway) {
      refreshAfter = Date.now() + Math.min(gateway.ttl * 1000, MAX_CACHE_MS);
      cachedIp = gateway.address;
      staleUntil = refreshAfter + STALE_GRACE_MS;
      return;
    }
  } catch {
    // Keep the last address briefly if the resolver is unavailable.
  }

  refreshAfter = Date.now() + RETRY_MS;
}

export async function getResidentGatewayIp(): Promise<string | null> {
  if (Date.now() >= refreshAfter) {
    pendingLookup ??= refreshGatewayIp().finally(() => {
      pendingLookup = undefined;
    });
    await pendingLookup;
  }

  return Date.now() < staleUntil ? cachedIp : null;
}
