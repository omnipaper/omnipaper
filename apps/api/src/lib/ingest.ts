import { createHash } from "node:crypto";
import type { Database } from "@omnipaper/database/client";
import { createId } from "@omnipaper/database/id";
import { createDocument, getDocumentByHash } from "@omnipaper/database/queries/documents";
import { supportsMime } from "@omnipaper/ocr/resolve";
import { ensureQueueSchema, prepareJob } from "@omnipaper/queue/producer";
import { getOcrSettings } from "@omnipaper/settings/ocr-settings";
import { matchesFileSignature, resolveUploadMimeType } from "@omnipaper/shared/formats";
import type { StorageDriver } from "@omnipaper/storage/driver";
import { PasswordProtectedPdfError, UnsupportedFileTypeError } from "../errors";
import { isPasswordProtectedPdf } from "./pdfium";
import { isTextExtractable } from "./text-extract";

export type IngestResult = {
  status: "created" | "duplicate";
  document: { id: string; title: string };
};

export type IngestDocumentInput = {
  db: Database;
  driver: StorageDriver;
  organizationId: string;
  // null = system ingestion (email polling) — no session user behind the document.
  createdBy: string | null;
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
  title?: string;
  documentDate?: string;
  createdAt?: Date;
};

export async function ingestDocument(input: IngestDocumentInput): Promise<IngestResult> {
  const { db, driver, organizationId, createdBy, bytes, filename } = input;
  // Every ingest path stores this value and /thumb serves it, so it must come from the allow-list and
  // agree with the bytes, never from the client or the email's Content-Type.
  const mimeType = resolveUploadMimeType({ filename, mimeType: input.mimeType });

  if (!mimeType || !matchesFileSignature(mimeType, bytes)) {
    throw new UnsupportedFileTypeError();
  }

  if (mimeType === "application/pdf" && (await isPasswordProtectedPdf(bytes))) {
    throw new PasswordProtectedPdfError();
  }

  const sha256 = createHash("sha256").update(bytes).digest("hex");

  const existing = await getDocumentByHash(db, { organizationId, sha256 });
  if (existing) {
    return { status: "duplicate", document: { id: existing.id, title: existing.title } };
  }

  const id = createId("doc");
  const storageKey = `${organizationId}/${id}`;
  const title = input.title?.trim() || stripExtension(filename);

  const { definitionId } = await getOcrSettings();

  // Pick the lane that yields the document's text: OCR (PDF + images, external provider), native
  // extraction (txt, docx — no provider), or none. Genuinely text-less unsupported types fall through.
  const lane = supportsMime(definitionId, mimeType)
    ? "ocr"
    : isTextExtractable(mimeType)
      ? "text"
      : "unsupported";

  const jobs = [
    prepareJob("workflow-dispatch", {
      documentId: id,
      trigger: "document.created",
      triggerEventId: createId("wfe"),
    }),
  ];

  if (lane !== "unsupported") {
    jobs.push(prepareJob(lane === "ocr" ? "ocr-extract" : "text-extract", { documentId: id }));
  }

  // Thumbnails: PDFs get a first-page render in the background; images are their own preview (the
  // /thumb endpoint serves the original bytes for them — no render needed), so they start out
  // complete; everything else shows a generic icon. Independent of OCR above.
  const isPdf = mimeType === "application/pdf";

  if (isPdf) {
    jobs.push(prepareJob("thumbnail-generate", { documentId: id }));
  }

  await ensureQueueSchema();
  await driver.putObject({ key: storageKey, body: bytes, contentType: mimeType });

  try {
    await createDocument(db, {
      id,
      organizationId,
      createdBy,
      title,
      originalFilename: filename,
      storageKey,
      mimeType,
      sizeBytes: bytes.byteLength,
      sha256,
      documentDate: input.documentDate,
      createdAt: input.createdAt,
      ocrStatus: lane === "unsupported" ? "unsupported" : "pending",
      thumbnailStatus: isPdf
        ? "pending"
        : mimeType.startsWith("image/")
          ? "completed"
          : "unsupported",
      jobs,
    });
  } catch (err) {
    await driver.deleteObject({ key: storageKey });

    if (isUniqueViolation(err)) {
      const raced = await getDocumentByHash(db, { organizationId, sha256 });
      if (raced) {
        return { status: "duplicate", document: { id: raced.id, title: raced.title } };
      }
    }

    throw err;
  }

  return { status: "created", document: { id, title } };
}

// Postgres unique-violation SQLSTATE — distinguishes a dedup race from any other insert failure.
// drizzle wraps the pg error, so the code can sit on `.cause` rather than `.code`.
function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== "object" || err === null) {
    return false;
  }

  const e = err as { code?: string; cause?: { code?: string } };

  return e.code === "23505" || e.cause?.code === "23505";
}

// Title drops the extension (mimeType already carries it); the stored filename keeps it.
function stripExtension(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot > 0 && dot < filename.length - 1 ? filename.slice(0, dot) : filename;
}
