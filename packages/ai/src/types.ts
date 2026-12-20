import type { AiAssignParams } from "@omnipaper/shared/workflows/ai-assign";
import type { AiProvider } from "./model";

export type ClassifyCandidates = {
  documentTypes: { name: string; description: string | null }[];
  storagePaths: { path: string; description: string | null }[];
  tags: { name: string; description: string | null }[];
  customFields: {
    name: string;
    type: string;
    description: string | null;
    options: string[];
    allowNew: boolean;
  }[];
};

export type ClassifyResult = {
  documentType?: string | null;
  storagePath?: string | null;
  tags?: string[];
  documentDate?: string | null;
  title?: string | null;
  customFields?: { field: string; value: string | null }[];
};

export type ClassifyOutcome = "submitted" | "none";

export type ClassifyRun = {
  result: ClassifyResult;
  outcome: ClassifyOutcome;
  usage: { inputTokens: number | null; outputTokens: number | null };
  steps: number;
};

export type ClassifyInput = {
  provider: AiProvider;
  model: string;
  apiKey: string;
  fields: AiAssignParams;
  candidates: ClassifyCandidates;
  reservedTagNames: string[];
  ocrText: string;
};
