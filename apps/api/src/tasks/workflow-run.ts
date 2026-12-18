import { db } from "@omnipaper/database/client";
import { documentMatchesFilter } from "@omnipaper/database/queries/document-filters";
import { getDocumentById } from "@omnipaper/database/queries/documents";
import { getOrgTag } from "@omnipaper/database/queries/tags";
import {
  finishWorkflowRun,
  getWorkflowById,
  insertWorkflowRun,
} from "@omnipaper/database/queries/workflows";
import { defineTask } from "@omnipaper/queue/worker";
import { type WorkflowAction, workflowDefinitionSchema } from "@omnipaper/shared/workflows/schema";
import { runAiAssignMetadata } from "../ai/ai-assign";
import { addDocumentTags, removeDocumentTags } from "../lib/document-metadata";
import { taskLogger } from "../logger";

type ActionResult = {
  actionId: string;
  type: WorkflowAction["type"];
  status: "ok" | "failed";
  detail?: string;
};

async function runAction(
  action: WorkflowAction,
  doc: {
    id: string;
    organizationId: string;
    title: string;
    ocrText: string | null;
    documentTypeId: string | null;
    storagePathId: string | null;
    documentDate: string | null;
  },
  workflowRunId: string,
): Promise<ActionResult> {
  switch (action.type) {
    case "tag.add": {
      const tag = await getOrgTag(db, {
        organizationId: doc.organizationId,
        id: action.config.tagId,
      });
      if (!tag) {
        return {
          actionId: action.id,
          type: action.type,
          status: "failed",
          detail: "tag not found",
        };
      }
      await addDocumentTags({
        documentId: doc.id,
        tags: [tag],
        actor: { type: "workflow", workflowRunId },
      });
      return { actionId: action.id, type: action.type, status: "ok" };
    }
    case "tag.remove": {
      await removeDocumentTags({
        documentId: doc.id,
        tagIds: [action.config.tagId],
        actor: { type: "workflow", workflowRunId },
      });
      return { actionId: action.id, type: action.type, status: "ok" };
    }
    case "ai.assignMetadata": {
      const result = await runAiAssignMetadata(doc, action.config, { workflowRunId });
      return {
        actionId: action.id,
        type: action.type,
        status: result.ok ? "ok" : "failed",
        detail: result.detail,
      };
    }
    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

export const workflowRunTask = defineTask(
  "workflow-run",
  async ({ workflowId, documentId, triggerEventId }) => {
    // Loaded before the run row because the run stores a snapshot of the workflow name.
    const workflow = await getWorkflowById(db, { id: workflowId });
    if (!workflow) {
      return;
    }

    const run = await insertWorkflowRun(db, {
      workflowId,
      workflowName: workflow.name,
      documentId,
      triggerEventId,
    });
    if (!run) {
      return;
    }

    const doc = await getDocumentById(db, { id: documentId });
    if (!doc) {
      await finishWorkflowRun(db, { id: run.id, status: "skipped" });
      return;
    }

    const definition = workflowDefinitionSchema.parse(workflow.definition);

    const matches = await documentMatchesFilter(db, {
      documentId,
      organizationId: doc.organizationId,
      filter: definition.filter,
    });

    if (!matches) {
      await finishWorkflowRun(db, { id: run.id, status: "skipped" });
      return;
    }

    const results: ActionResult[] = [];
    for (const action of definition.actions) {
      try {
        results.push(await runAction(action, doc, run.id));
      } catch (err) {
        results.push({
          actionId: action.id,
          type: action.type,
          status: "failed",
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const failed = results.filter((r) => r.status === "failed");
    await finishWorkflowRun(db, {
      id: run.id,
      status: failed.length > 0 ? "failed" : "succeeded",
      actionResults: results,
    });
    if (failed.length > 0) {
      const details = failed.map((r) => `${r.type}: ${r.detail ?? "unknown error"}`).join("; ");
      taskLogger.error(
        { workflowId, workflowName: workflow.name, documentId, details },
        "workflow actions failed",
      );
    }
  },
);
