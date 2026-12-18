import { db } from "@omnipaper/database/client";
import { createId } from "@omnipaper/database/id";
import {
  completeDocumentOcr,
  getDocumentById,
  markDocumentOcrFailed,
  markDocumentOcrProcessing,
} from "@omnipaper/database/queries/documents";
import { enqueue } from "@omnipaper/queue/producer";
import { defineTask } from "@omnipaper/queue/worker";
import { getStorageDriver } from "../lib/storage";
import { extractDocumentText } from "../lib/text-extract";
import { taskLogger } from "../logger";
import { PermanentTaskError, shouldRetry } from "./retry";

// Pull text out of types we can read natively (txt, docx) — no external OCR provider, no signed URL.
// Enqueued from ingestDocument() when the type isn't OCR-supported but is text-extractable. Reuses
// the document's ocr_* status columns: they track text availability regardless of how the text was
// obtained (OCR or native extraction).
export const textExtractTask = defineTask("text-extract", async ({ documentId }, helpers) => {
  const doc = await getDocumentById(db, { id: documentId });

  if (!doc) {
    return;
  }

  if (doc.ocrStatus === "completed") {
    return;
  }

  await markDocumentOcrProcessing(db, { id: documentId });

  try {
    const storage = await getStorageDriver();

    if (!storage) {
      throw new PermanentTaskError("Storage is not configured");
    }

    const original = await storage.getObject({ key: doc.storageKey });

    if (!original) {
      throw new PermanentTaskError("Original file not found in storage");
    }

    // A parse failure is deterministic (e.g. a corrupt docx), so retries would only churn.
    const text = await extractDocumentText(doc.mimeType, new Uint8Array(original.body)).catch(
      (cause: unknown) => {
        throw new PermanentTaskError("Text extraction failed", { cause });
      },
    );

    await completeDocumentOcr(db, {
      id: documentId,
      organizationId: doc.organizationId,
      title: doc.title,
      text,
    });

    try {
      await enqueue("workflow-dispatch", {
        documentId,
        trigger: "document.ocr_completed",
        triggerEventId: createId("wfe"),
      });
    } catch (dispatchErr) {
      taskLogger.error({ err: dispatchErr, documentId }, "workflow dispatch failed");
    }
  } catch (err) {
    // Storage and database hiccups go back to the queue, which retries with backoff; the document
    // stays "processing" in between.
    if (shouldRetry(err, helpers)) {
      throw err;
    }

    // Permanent, or out of attempts: mark "failed" so the document leaves "processing".
    await markDocumentOcrFailed(db, { id: documentId });
    taskLogger.error({ err, documentId }, "text extraction failed");
  }
});
