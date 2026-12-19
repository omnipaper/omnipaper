import type { classifyDocument } from "@omnipaper/ai/classify";

type ClassifyInput = Parameters<typeof classifyDocument>[0];

// The part of the classifier input that comes from the organization's catalog. Shared by AI
// assignment and the evaluation script, so an evaluation measures exactly what production sends.
export function buildClassifyCatalog(input: {
  types: { name: string; description: string | null; aiEligible: boolean }[];
  paths: { path: string; description: string | null; aiEligible: boolean }[];
  tags: { name: string; aiEligible: boolean }[];
  customFields?: ClassifyInput["candidates"]["customFields"];
}): Pick<ClassifyInput, "candidates" | "reservedTagNames"> {
  return {
    reservedTagNames: input.tags.filter((t) => !t.aiEligible).map((t) => t.name),
    candidates: {
      documentTypes: input.types
        .filter((t) => t.aiEligible)
        .map((t) => ({ name: t.name, description: t.description })),
      storagePaths: input.paths
        .filter((p) => p.aiEligible)
        .map((p) => ({ path: p.path, description: p.description })),
      tags: input.tags.filter((t) => t.aiEligible).map((t) => ({ name: t.name })),
      customFields: input.customFields ?? [],
    },
  };
}
