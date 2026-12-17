import { describe, expect, test } from "bun:test";
import { createTrustedProxies, resolveClientIp } from "./client-ip";

const trustedProxies = createTrustedProxies(["10.0.0.0/8", "::1/128"]);

describe("resolveClientIp", () => {
  test("ignores X-Forwarded-For from an untrusted peer", () => {
    expect(
      resolveClientIp({ socketIp: "203.0.113.7", forwardedFor: "198.51.100.1", trustedProxies }),
    ).toBe("203.0.113.7");
  });

  test("takes the hop the trusted proxy appended, not the spoofed one before it", () => {
    expect(
      resolveClientIp({
        socketIp: "10.0.0.2",
        forwardedFor: "1.2.3.4, 203.0.113.7",
        trustedProxies,
      }),
    ).toBe("203.0.113.7");
  });

  test("skips a chain of trusted proxies", () => {
    expect(
      resolveClientIp({
        socketIp: "10.0.0.2",
        forwardedFor: "203.0.113.7, 10.0.0.9",
        trustedProxies,
      }),
    ).toBe("203.0.113.7");
  });

  test("falls back to the socket when a trusted proxy sends no header", () => {
    expect(resolveClientIp({ socketIp: "10.0.0.2", forwardedFor: undefined, trustedProxies })).toBe(
      "10.0.0.2",
    );
  });

  test("falls back to the socket on a malformed hop", () => {
    expect(resolveClientIp({ socketIp: "::1", forwardedFor: "not-an-ip", trustedProxies })).toBe(
      "::1",
    );
  });

  test("matches IPv4-mapped IPv6 peers", () => {
    expect(
      resolveClientIp({
        socketIp: "::ffff:10.0.0.2",
        forwardedFor: "203.0.113.7",
        trustedProxies,
      }),
    ).toBe("203.0.113.7");
  });
});

describe("createTrustedProxies", () => {
  test("rejects a malformed entry", () => {
    expect(() => createTrustedProxies(["10.0.0.0/33"])).toThrow();
    expect(() => createTrustedProxies(["proxy.local"])).toThrow();
  });
});
