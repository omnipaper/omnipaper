import { OpenTelemetry } from "@ai-sdk/otel";
import { LangfuseSpanProcessor } from "@langfuse/otel";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { registerTelemetry } from "ai";

type StartTracingOptions = {
  publicKey: string;
  secretKey?: string;
  baseUrl?: string;
  // Langfuse environment label, to keep e.g. evaluation runs apart from production traces.
  environment?: string;
};

export function startTracing({ publicKey, secretKey, baseUrl, environment }: StartTracingOptions) {
  const provider = new NodeTracerProvider({
    spanProcessors: [new LangfuseSpanProcessor({ publicKey, secretKey, baseUrl, environment })],
  });
  provider.register();
  registerTelemetry(new OpenTelemetry({ runtimeContext: true }));

  return { shutdown: () => provider.shutdown() };
}
