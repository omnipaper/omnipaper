import { env } from "@omnipaper/env";
import { serverLogger } from "./logger";

// Langfuse tracing: needs LANGFUSE_* env and a WITH_TRACING build (packages/tracing/README.md).
// index.ts imports this first, so tracing registers before the modules it observes load.
let shutdown: (() => Promise<void>) | null = null;

function imageHasTracing(): boolean {
  try {
    import.meta.resolve("@omnipaper/tracing/start");
    return true;
  } catch {
    return false;
  }
}

if (env.LANGFUSE_PUBLIC_KEY) {
  try {
    // Not a dependency: the image carries @omnipaper/tracing only when built WITH_TRACING=true.
    const { startTracing } = await import("@omnipaper/tracing/start");
    const tracing = startTracing({
      publicKey: env.LANGFUSE_PUBLIC_KEY,
      secretKey: env.LANGFUSE_SECRET_KEY,
      baseUrl: env.LANGFUSE_BASE_URL,
    });
    shutdown = tracing.shutdown;
    serverLogger.info("tracing enabled");
  } catch (err) {
    if ((err as { code?: string }).code !== "ERR_MODULE_NOT_FOUND") throw err;
    serverLogger.warn(
      "LANGFUSE_PUBLIC_KEY is set but this image was built without tracing, rebuild with --build-arg WITH_TRACING=true",
    );
  }
} else if (imageHasTracing()) {
  // Regular images carry no tracing code and stay quiet; a tracing build reports the missing key.
  serverLogger.info("tracing disabled: LANGFUSE_PUBLIC_KEY is not set");
}

export async function shutdownTracing() {
  await shutdown?.();
}
