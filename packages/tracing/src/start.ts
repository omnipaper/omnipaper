import { OpenTelemetry } from "@ai-sdk/otel";
import { LangfuseSpanProcessor } from "@langfuse/otel";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { registerTelemetry } from "ai";

type StartTracingOptions = {
  publicKey: string;
  secretKey?: string;
  baseUrl?: string;
};

export function startTracing({ publicKey, secretKey, baseUrl }: StartTracingOptions) {
  const provider = new NodeTracerProvider({
    spanProcessors: [new LangfuseSpanProcessor({ publicKey, secretKey, baseUrl })],
  });
  provider.register();
  // "Telemetry" is the AI SDK's name for its tracing hook (also the `telemetry` option on model
  // calls). It has nothing to do with the app's usage-statistics setting.
  registerTelemetry(new OpenTelemetry());

  return { shutdown: () => provider.shutdown() };
}
