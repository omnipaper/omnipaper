import { BlockList, isIP } from "node:net";

// better-auth reads the client IP for rate limiting from this header. The API overwrites it on every
// auth request, so a value sent by the client never reaches better-auth.
export const CLIENT_IP_HEADER = "x-omnipaper-client-ip";

export type TrustedProxies = { has: (ip: string) => boolean };

export function createTrustedProxies(cidrs: readonly string[]): TrustedProxies {
  const list = new BlockList();

  for (const cidr of cidrs) {
    const [address = "", prefix] = cidr.split("/");
    const family = isIP(address);

    if (family === 0) {
      throw new Error(`TRUSTED_PROXIES: invalid address "${cidr}"`);
    }

    const type = family === 4 ? "ipv4" : "ipv6";
    const bits = prefix === undefined ? (family === 4 ? 32 : 128) : Number(prefix);

    if (!Number.isInteger(bits) || bits < 0 || bits > (family === 4 ? 32 : 128)) {
      throw new Error(`TRUSTED_PROXIES: invalid prefix in "${cidr}"`);
    }

    list.addSubnet(address, bits, type);
  }

  return {
    has: (ip) => {
      const family = isIP(ip);

      return family !== 0 && list.check(ip, family === 4 ? "ipv4" : "ipv6");
    },
  };
}

// X-Forwarded-For is only believed when the TCP peer is a trusted proxy, and then only up to the
// first hop that is not one: everything left of it can be written by the client.
export function resolveClientIp(input: {
  socketIp: string | undefined;
  forwardedFor: string | undefined;
  trustedProxies: TrustedProxies;
}): string | undefined {
  const { socketIp, forwardedFor, trustedProxies } = input;

  if (!socketIp || !trustedProxies.has(socketIp) || !forwardedFor) {
    return socketIp;
  }

  const hops = forwardedFor
    .split(",")
    .map((hop) => hop.trim())
    .filter(Boolean);

  for (let i = hops.length - 1; i >= 0; i--) {
    const hop = hops[i] ?? "";

    if (isIP(hop) === 0) {
      return socketIp;
    }
    if (!trustedProxies.has(hop)) {
      return hop;
    }
  }

  return hops[0] ?? socketIp;
}
