# Tracing, usage statistics and demo analytics

Four things in this repo sound alike. They are unrelated to each other.

| What                                  | Purpose                                                                                             | Runs in          | Name in code                                               |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------- | ---------------------------------------------------------- |
| **Tracing**                           | Records every model call (prompt, answer, tokens) in Langfuse, for whoever develops the AI features | server           | `tracing`, this package, `apps/api/src/instrumentation.ts` |
| **Usage statistics**                  | The "Share anonymous usage statistics" switch in instance settings                                  | server, settings | `telemetry` (`@omnipaper/settings/telemetry-settings`)     |
| **Demo analytics**                    | Page statistics of the public demo, through OpenPanel                                               | browser          | `apps/web/src/lib/demo-analytics.ts`                       |
| **`telemetry` option on model calls** | The AI SDK's name for the hook tracing plugs into                                                   | server           | `telemetry: { functionId }`, `registerTelemetry`           |

The word "telemetry" therefore means two things: the app's usage-statistics setting, and the AI SDK hook that belongs to tracing. Neither depends on the other.

## Tracing

Off unless both conditions hold:

1. **The image contains this package.** It is deliberately not a dependency of the API (OTel and Langfuse add about 33 MB). The Dockerfile installs it only with `--build-arg WITH_TRACING=true`.
2. **The instance has Langfuse keys** in its environment:

| Variable              | Value                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| `LANGFUSE_PUBLIC_KEY` | `pk-lf-…`                                                                                                   |
| `LANGFUSE_SECRET_KEY` | `sk-lf-…`                                                                                                   |
| `LANGFUSE_BASE_URL`   | Langfuse address, e.g. `https://cloud.langfuse.com`. The keys and the address must be from the same region. |

`apps/api/src/instrumentation.ts` starts tracing and is the first import of `apps/api/src/index.ts`. It has to stay first, so tracing is registered before the modules it observes load.

What the startup log says:

| Log line                                                               | Meaning                                               |
| ---------------------------------------------------------------------- | ----------------------------------------------------- |
| `tracing enabled`                                                      | Both conditions hold.                                 |
| `tracing disabled: LANGFUSE_PUBLIC_KEY is not set`                     | The image has tracing, the keys are missing.          |
| `LANGFUSE_PUBLIC_KEY is set but this image was built without tracing…` | The keys are there, the image is not a tracing build. |
| nothing                                                                | A regular image without keys.                         |

Environment variables are read at startup, so a changed secret needs a restart.

Each model call names itself through `telemetry: { functionId }`. Current names: `classify-document`, `field-description`.

## Usage statistics

A setting stored as `telemetry.enabled`, on unless switched off. Nothing is sent yet: any future reporter must check `isTelemetryEnabled()` first.

## Demo analytics

Compiled into the web bundle only when the image is built with `DEMO_MODE=true` and both `OPENPANEL_CLIENT_ID` and `OPENPANEL_API_URL`. Public builds leave them empty and the bundler drops the code.

## Build arguments at a glance

| Argument                                   | Affects             | Effect                         |
| ------------------------------------------ | ------------------- | ------------------------------ |
| `DEMO_MODE`                                | web bundle          | UI built as the read-only demo |
| `OPENPANEL_CLIENT_ID`, `OPENPANEL_API_URL` | web bundle          | demo analytics                 |
| `WITH_TRACING`                             | server dependencies | this package is installed      |

A build argument exists only while the image is built. Those copied to a `VITE_` variable are baked into the web bundle; `WITH_TRACING` only decides what gets installed.
