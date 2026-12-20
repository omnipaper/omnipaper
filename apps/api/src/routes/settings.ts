import { zValidator } from "@hono/zod-validator";
import { getProviderCatalog } from "@omnipaper/ai/model-manifest";
import { testAiProvider } from "@omnipaper/ai/test";
import {
  getOcrDefinition,
  listOcrDefinitions,
  missingCredential,
  resolveModel,
} from "@omnipaper/ocr/resolve";
import { testProviderConnection } from "@omnipaper/ocr/runner";
import {
  aiProviderTestSchema,
  aiSettingsSchema,
  getAiSettings,
  getAutoDescriptions,
  setAiSettings,
  setAutoDescriptions,
} from "@omnipaper/settings/ai-settings";
import {
  getRegistrationSettings,
  registrationSettingsSchema,
  setRegistrationSettings,
} from "@omnipaper/settings/auth-settings";
import {
  getEmailIngestAllowInternalHosts,
  setEmailIngestAllowInternalHosts,
} from "@omnipaper/settings/email-settings";
import {
  getModelManifest,
  getModelManifestRemoteUpdates,
  setModelManifestRemoteUpdates,
} from "@omnipaper/settings/model-manifest";
import {
  getOcrSettings,
  ocrSettingsSchema,
  setOcrSettings,
} from "@omnipaper/settings/ocr-settings";
import {
  getAzureEndpoint,
  getProviderKeysForForm,
  providerSettingsUpdateSchema,
  providerTestSchema,
  setProviderSettings,
} from "@omnipaper/settings/provider-settings";
import { SECRET_MASK, unmaskSecret } from "@omnipaper/settings/secret";
import {
  getStorageSettingsForForm,
  resolveStorageConfig,
  setStorageSettings,
  storageSettingsSchema,
} from "@omnipaper/settings/storage-settings";
import {
  getTelemetrySettings,
  setTelemetrySettings,
  telemetrySettingsSchema,
} from "@omnipaper/settings/telemetry-settings";
import { AI_MODEL_PROVIDERS } from "@omnipaper/shared/ai-models";
import { redactSecrets } from "@omnipaper/shared/redact";
import { DEFAULT_STORAGE_ENGINE } from "@omnipaper/storage/registry";
import { listStorageDefinitions } from "@omnipaper/storage/resolve";
import { createS3Driver } from "@omnipaper/storage/s3";
import { Hono } from "hono";
import { z } from "zod";
import type { Variables } from "../context";
import { onValidationError } from "../errors";
import { type BucketPrivacy, probeBucketPrivacy } from "../lib/bucket-privacy";
import { probePreviewCors } from "../lib/preview-cors";
import { requireAdmin } from "../middleware";

// Platform-wide settings — global admin only. Auth is enforced in app.ts for /settings/*.
const adminSettings = new Hono<{ Variables: Variables }>()
  .use("*", requireAdmin)
  .get("/storage", async (c) => {
    const form = await getStorageSettingsForForm();
    const stored = form.settings;

    return c.json({
      configured: stored !== null,
      keysUnreadable: form.keysUnreadable,
      engine: form.engine ?? DEFAULT_STORAGE_ENGINE,
      bucket: form.bucket,
      region: form.region,
      endpoint: form.endpoint,
      accessKeyId: stored ? SECRET_MASK : null,
      secretAccessKey: stored ? SECRET_MASK : null,
      // Field-shaping metadata for the form: which engines exist and how each treats
      // region/endpoint. forcePathStyle stays server-side — the admin never sets it.
      engines: listStorageDefinitions().map((d) => ({
        id: d.id,
        label: d.label,
        endpoint: d.endpoint,
        region: { shown: d.region.shown, placeholder: d.region.placeholder },
      })),
    });
  })
  .put("/storage", zValidator("json", storageSettingsSchema, onValidationError), async (c) => {
    const incoming = c.req.valid("json");
    const stored = (await getStorageSettingsForForm()).settings;

    // A secret left as SECRET_MASK means the admin didn't change it → keep the stored value.
    await setStorageSettings({
      ...incoming,
      accessKeyId: unmaskSecret(incoming.accessKeyId, stored?.accessKeyId),
      secretAccessKey: unmaskSecret(incoming.secretAccessKey, stored?.secretAccessKey),
    });

    return c.json({ ok: true });
  })
  .post(
    "/storage/test",
    zValidator("json", storageSettingsSchema, onValidationError),
    async (c) => {
      const incoming = c.req.valid("json");
      const stored = (await getStorageSettingsForForm()).settings;

      // One-off driver from the admin-submitted config — destroy it after the probe so its keep-alive
      // agent doesn't linger (this is NOT the shared cached client from lib/storage.ts).
      const driver = createS3Driver(
        resolveStorageConfig({
          ...incoming,
          accessKeyId: unmaskSecret(incoming.accessKeyId, stored?.accessKeyId),
          secretAccessKey: unmaskSecret(incoming.secretAccessKey, stored?.secretAccessKey),
        }),
      );

      try {
        try {
          await driver.testConnection();
        } catch (error) {
          return c.json({
            ok: false,
            error: error instanceof Error ? error.message : "Connection failed",
            privacy: "unknown" as BucketPrivacy,
          });
        }

        let privacy: BucketPrivacy = "unknown";
        try {
          const { url } = await driver.createDownloadUrl({ key: "__omnipaper_connection_test__" });
          privacy = await probeBucketPrivacy({ url });
        } catch {
          privacy = "unknown";
        }

        return c.json({ ok: true, error: null, privacy });
      } finally {
        driver.destroy();
      }
    },
  )
  .post(
    "/storage/cors-check",
    zValidator("json", storageSettingsSchema, onValidationError),
    async (c) => {
      const incoming = c.req.valid("json");
      const stored = (await getStorageSettingsForForm()).settings;

      const driver = createS3Driver(
        resolveStorageConfig({
          ...incoming,
          accessKeyId: unmaskSecret(incoming.accessKeyId, stored?.accessKeyId),
          secretAccessKey: unmaskSecret(incoming.secretAccessKey, stored?.secretAccessKey),
        }),
      );

      // The origin the browser would preview from — sent by the SPA on this POST; fall back to the
      // forwarded host (same logic as auth) for setups where the Origin header is absent.
      const origin =
        c.req.header("origin") ??
        (() => {
          const host = c.req.header("x-forwarded-host") ?? c.req.header("host");
          return host ? `${c.req.header("x-forwarded-proto") ?? "https"}://${host}` : undefined;
        })();

      try {
        const { url } = await driver.createDownloadUrl({ key: "__omnipaper_cors_probe__" });
        return c.json(await probePreviewCors({ url, origin }));
      } finally {
        driver.destroy();
      }
    },
  )
  .get("/ocr", async (c) => {
    const ocr = await getOcrSettings();
    const { keys } = await getProviderKeysForForm();
    const definition = getOcrDefinition(ocr.definitionId);
    const azureEndpoint = await getAzureEndpoint();

    return c.json({
      configured: missingCredential(definition, { keys, azureEndpoint }) === null,
      definitionId: ocr.definitionId,
      model: resolveModel(definition, ocr.model),
      definitions: listOcrDefinitions().map((d) => ({
        id: d.id,
        label: d.label,
        provider: d.provider,
        lane: d.lane,
        modelEditable: d.modelEditable,
        defaultModel: d.defaultModel,
      })),
    });
  })
  .put("/ocr", zValidator("json", ocrSettingsSchema, onValidationError), async (c) => {
    await setOcrSettings(c.req.valid("json"));
    return c.json({ ok: true });
  })
  .get("/ai", async (c) => {
    const ai = await getAiSettings();
    const manifest = await getModelManifest();

    return c.json({
      provider: ai.provider,
      model: ai.model,
      catalogs: Object.fromEntries(
        AI_MODEL_PROVIDERS.map((p) => [p, getProviderCatalog(manifest, p)]),
      ),
    });
  })
  .put("/ai", zValidator("json", aiSettingsSchema, onValidationError), async (c) => {
    await setAiSettings(c.req.valid("json"));
    return c.json({ ok: true });
  })
  .get("/ai/model-updates", async (c) => {
    return c.json({ enabled: await getModelManifestRemoteUpdates() });
  })
  .put(
    "/ai/model-updates",
    zValidator("json", z.object({ enabled: z.boolean() }), onValidationError),
    async (c) => {
      await setModelManifestRemoteUpdates(c.req.valid("json").enabled);
      return c.json({ ok: true });
    },
  )
  .get("/ai/auto-descriptions", async (c) => {
    return c.json({ enabled: await getAutoDescriptions() });
  })
  .put(
    "/ai/auto-descriptions",
    zValidator("json", z.object({ enabled: z.boolean() }), onValidationError),
    async (c) => {
      await setAutoDescriptions(c.req.valid("json").enabled);
      return c.json({ ok: true });
    },
  )
  .post("/ai/test", zValidator("json", aiProviderTestSchema, onValidationError), async (c) => {
    const { provider, apiKey } = c.req.valid("json");
    const stored = (await getProviderKeysForForm()).keys;
    const key = unmaskSecret(apiKey, stored[provider]);

    try {
      await testAiProvider(provider, key);
      return c.json({ ok: true, error: null });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Connection failed";
      return c.json({ ok: false, error: redactSecrets(message, key) });
    }
  })
  .get("/providers", async (c) => {
    const { keys, unreadable } = await getProviderKeysForForm();

    return c.json({
      mistral: keys.mistral ? SECRET_MASK : null,
      google: keys.google ? SECRET_MASK : null,
      openai: keys.openai ? SECRET_MASK : null,
      anthropic: keys.anthropic ? SECRET_MASK : null,
      azure: keys.azure ? SECRET_MASK : null,
      azureEndpoint: (await getAzureEndpoint()) ?? null,
      unreadable,
    });
  })
  .put(
    "/providers",
    zValidator("json", providerSettingsUpdateSchema, onValidationError),
    async (c) => {
      const incoming = c.req.valid("json");
      const stored = (await getProviderKeysForForm()).keys;

      // A key left as SECRET_MASK means the admin didn't change it → keep the stored value.
      await setProviderSettings({
        mistral:
          incoming.mistral === undefined
            ? undefined
            : unmaskSecret(incoming.mistral, stored.mistral),
        google:
          incoming.google === undefined ? undefined : unmaskSecret(incoming.google, stored.google),
        openai:
          incoming.openai === undefined ? undefined : unmaskSecret(incoming.openai, stored.openai),
        anthropic:
          incoming.anthropic === undefined
            ? undefined
            : unmaskSecret(incoming.anthropic, stored.anthropic),
        azure:
          incoming.azure === undefined ? undefined : unmaskSecret(incoming.azure, stored.azure),
        azureEndpoint: incoming.azureEndpoint,
      });

      return c.json({ ok: true });
    },
  )
  .post("/providers/test", zValidator("json", providerTestSchema, onValidationError), async (c) => {
    const { provider, apiKey, endpoint } = c.req.valid("json");
    const stored = (await getProviderKeysForForm()).keys;
    const key = unmaskSecret(apiKey, stored[provider]);

    try {
      await testProviderConnection(
        provider,
        { [provider]: key },
        provider === "azure"
          ? { azureEndpoint: endpoint?.trim() || (await getAzureEndpoint()) }
          : undefined,
      );
      return c.json({ ok: true, error: null });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Connection failed";
      return c.json({ ok: false, error: redactSecrets(message, key) });
    }
  })
  .get("/email", async (c) => {
    return c.json({ allowInternalHosts: await getEmailIngestAllowInternalHosts() });
  })
  .put(
    "/email",
    zValidator("json", z.object({ allowInternalHosts: z.boolean() }), onValidationError),
    async (c) => {
      await setEmailIngestAllowInternalHosts(c.req.valid("json").allowInternalHosts);
      return c.json({ ok: true });
    },
  )
  .get("/registration", async (c) => {
    return c.json(await getRegistrationSettings());
  })
  .put(
    "/registration",
    zValidator("json", registrationSettingsSchema, onValidationError),
    async (c) => {
      await setRegistrationSettings(c.req.valid("json"));
      return c.json({ ok: true });
    },
  )
  .get("/telemetry", async (c) => {
    return c.json(await getTelemetrySettings());
  })
  .put("/telemetry", zValidator("json", telemetrySettingsSchema, onValidationError), async (c) => {
    await setTelemetrySettings(c.req.valid("json"));
    return c.json({ ok: true });
  });

export const settingsRoutes = adminSettings;
