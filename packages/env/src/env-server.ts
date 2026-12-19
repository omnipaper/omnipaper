import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  server: {
    DATABASE_URL: z.string().min(1),
    ENCRYPTION_KEY: z.string().min(16, "ENCRYPTION_KEY must be at least 16 characters"),
    AUTH_SECRET: z.string().min(1),
    // NOTE: when transactional email / OAuth lands, APP_URL becomes required in prod (those links
    // must NOT be built from a spoofable request Host) — add a startup guard then.
    APP_URL: z.url().optional(),
    EXTRA_TRUSTED_ORIGINS: z
      .string()
      .default("")
      .transform((v) =>
        v
          .split(",")
          .map((o) => o.trim())
          .filter(Boolean),
      ),
    // Peers allowed to set X-Forwarded-For (your reverse proxy). Private and loopback ranges by
    // default, so a proxy in the same Docker or k8s network works and a direct client cannot spoof it.
    TRUSTED_PROXIES: z
      .string()
      .default("127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,::1/128,fc00::/7")
      .transform((v) =>
        v
          .split(",")
          .map((cidr) => cidr.trim())
          .filter(Boolean),
      ),
    PORT: z.coerce.number().default(3000),
    LOG_LEVEL: z.enum(["error", "warn", "info", "debug"]).default("info"),
    SERVICES: z
      .string()
      .default("web,worker")
      .transform((v) =>
        v
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      )
      .pipe(z.array(z.enum(["web", "worker"])).nonempty()),
    DEMO_MODE: z
      .string()
      .default("false")
      .transform((v) => v === "true"),
    DEMO_USER_EMAIL: z.email().optional(),
    DEMO_USER_PASSWORD: z.string().optional(),
    DEMO_ADMIN_EMAIL: z.email().optional(),
    DEMO_ADMIN_PASSWORD: z.string().optional(),
    LANGFUSE_SECRET_KEY: z.string().optional(),
    LANGFUSE_PUBLIC_KEY: z.string().optional(),
    LANGFUSE_BASE_URL: z.string().optional(),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
});
