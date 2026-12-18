import { db } from "@omnipaper/database/client";
import { getOrgWorkflow } from "@omnipaper/database/queries/workflows";
import type { WorkflowDefinition } from "@omnipaper/shared/workflows/schema";
import { tool } from "ai";
import { z } from "zod";
import { type AiToolContext, aiToolContextSchema } from "./context";

type WorkflowDetail = {
  id: string;
  name: string;
  enabled: boolean;
  trigger: string;
  definition: WorkflowDefinition;
  updatedAt: string;
};

const inputSchema = z.object({ id: z.string().describe("Workflow id") });

export async function executeGetWorkflow(
  ctx: AiToolContext,
  rawInput: z.input<typeof inputSchema>,
): Promise<{ error: string } | WorkflowDetail> {
  const input = inputSchema.parse(rawInput);
  const workflow = await getOrgWorkflow(db, { organizationId: ctx.organizationId, id: input.id });
  if (!workflow) {
    return { error: "Workflow not found" };
  }

  return {
    id: workflow.id,
    name: workflow.name,
    enabled: workflow.enabled,
    trigger: workflow.triggerType,
    definition: workflow.definition,
    updatedAt: workflow.updatedAt.toISOString(),
  };
}

export const getWorkflowTool = tool({
  description:
    "Current definition of a workflow: trigger, filter and actions. This is the version as of " +
    "`updatedAt`. A run that happened before `updatedAt` may have used a different definition.",
  inputSchema,
  contextSchema: aiToolContextSchema,
  execute: (input, { context }) => executeGetWorkflow(context, input),
});
