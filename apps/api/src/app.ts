import { getConnInfo } from "@hono/bun";
import { env } from "@omnipaper/env";
import { type Context, Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { auth } from "./auth";
import type { Variables } from "./context";
import { demoReadOnly, demoRoutes } from "./demo";
import { CLIENT_IP_HEADER, createTrustedProxies, resolveClientIp } from "./lib/client-ip";
import { httpLogger } from "./logger";
import { loadSession, requestLogger, requireAuth, requireOrganization } from "./middleware";
import { aiAssignRoutes } from "./routes/ai-assign";
import { catalogDescriptionsRoutes } from "./routes/catalog-descriptions";
import { customPropertiesRoutes } from "./routes/custom-properties";
import { documentTypesRoutes } from "./routes/document-types";
import { documentsRoutes } from "./routes/documents";
import { emailIngestRoutes } from "./routes/email-ingest";
import { healthRoutes } from "./routes/health";
import { savedViewsRoutes } from "./routes/saved-views";
import { settingsRoutes } from "./routes/settings";
import { storagePathsRoutes } from "./routes/storage-paths";
import { tagsRoutes } from "./routes/tags";
import { workflowsRoutes } from "./routes/workflows";

const trustedProxies = createTrustedProxies(env.TRUSTED_PROXIES);

function withClientIp(c: Context): Request {
  const headers = new Headers(c.req.raw.headers);
  const clientIp = resolveClientIp({
    socketIp: getConnInfo(c).remote.address,
    forwardedFor: c.req.header("x-forwarded-for"),
    trustedProxies,
  });

  headers.delete(CLIENT_IP_HEADER);
  if (clientIp) {
    headers.set(CLIENT_IP_HEADER, clientIp);
  }

  return new Request(c.req.raw, { headers });
}

export function createApp() {
  const orgRoutes = new Hono<{ Variables: Variables }>()
    .use("*", requireOrganization)
    .route("/documents", documentsRoutes)
    .route("/document-types", documentTypesRoutes)
    .route("/storage-paths", storagePathsRoutes)
    .route("/saved-views", savedViewsRoutes)
    .route("/tags", tagsRoutes)
    .route("/custom-properties", customPropertiesRoutes)
    .route("/catalog-descriptions", catalogDescriptionsRoutes)
    .route("/workflows", workflowsRoutes)
    .route("/ai-assign", aiAssignRoutes)
    .route("/email-ingest", emailIngestRoutes);

  const apiRoutes = new Hono<{ Variables: Variables }>()
    .get("/me", (c) => c.json({ user: c.get("user") }))
    .use("/settings/*", requireAuth)
    .route("/settings", settingsRoutes)
    .use("/orgs/:orgId/*", requireAuth)
    .route("/orgs/:orgId", orgRoutes);

  const app = new Hono<{ Variables: Variables }>()
    // Must stay ahead of the "*" middleware below: Hono only runs middleware registered before a
    // matching handler, so this keeps probes off the session lookup.
    .route("/health", healthRoutes)
    .use("/api/*", requestLogger)
    // HSTS is left to the reverse proxy: self-hosters on plain HTTP or with HTTP subdomains would
    // otherwise get locked out.
    .use("*", secureHeaders({ strictTransportSecurity: false }))
    .use(
      "*",
      cors({
        origin: env.APP_URL
          ? [env.APP_URL, ...env.EXTRA_TRUSTED_ORIGINS]
          : env.EXTRA_TRUSTED_ORIGINS,
        allowHeaders: ["Content-Type", "Authorization"],
        allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        credentials: true,
      }),
    )
    .use("*", loadSession)
    .use("*", demoReadOnly)
    .onError((err, c) => {
      if (err instanceof HTTPException) {
        return err.getResponse();
      }

      httpLogger.error({ err, method: c.req.method, path: c.req.path }, "unhandled error");

      return c.json({ error: { code: "internal_error", message: "Internal server error" } }, 500);
    })
    .on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(withClientIp(c)))
    .route("/api/demo", demoRoutes)
    .route("/api", apiRoutes);

  return app;
}

export type AppType = ReturnType<typeof createApp>;
