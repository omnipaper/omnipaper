import { FileIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { fileTypeLabel } from "@/lib/format";
import { DocumentError } from "./document-states";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

// pdf.js does its rendering in a web worker. Vite resolves this URL at build time,
// so the worker is bundled and served alongside the app — no CDN, no public/ copy.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

// Default config works for Latin PDFs; for CJK or special fonts, set cMapUrl or standardFontDataUrl as needed.
// Render width fits an A4 page per screen, never overflowing the container.
function useFitWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>();
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window === "undefined" ? 0 : window.innerHeight,
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      if (next) {
        setContainerWidth(next);
      }
    });
    observer.observe(el);

    const onResize = () => setViewportHeight(window.innerHeight);
    window.addEventListener("resize", onResize);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, []);

  if (containerWidth === undefined) {
    return { ref, width: undefined };
  }

  // ~160px leaves room for the app header and padding. A4 aspect = √2.
  const heightBudget = Math.max(viewportHeight - 160, 360);
  const width = Math.min(containerWidth, Math.round(heightBudget / Math.SQRT2));

  return { ref, width };
}

export function PreviewSkeleton({ width }: { width?: number }) {
  return (
    <div
      role="status"
      className="mx-auto aspect-[1/1.414] w-full rounded-sm border bg-background shadow-sm"
      style={{ width, maxWidth: width ? "100%" : "max(255px, calc((100vh - 160px) / 1.414))" }}
    >
      <span className="sr-only">Loading preview</span>
      <div aria-hidden className="space-y-[4%] p-[11%] motion-safe:animate-pulse">
        <div className="mb-[10%] aspect-[12] w-1/2 rounded bg-muted" />
        {["w-full", "w-full", "w-4/5", "w-3/5", "w-full", "w-4/5", "w-2/3"].map((size, i) => (
          <div key={i} className={`aspect-[45] rounded-sm bg-muted ${size}`} />
        ))}
      </div>
    </div>
  );
}

function ImagePreview({
  url,
  title,
  onRetry,
}: {
  url: string;
  title?: string;
  onRetry?: () => void;
}) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  if (state === "error") return <DocumentError message="Could not load image" onRetry={onRetry} />;
  return (
    <>
      {state === "loading" && <PreviewSkeleton />}
      <img
        src={url}
        alt={title ? `Preview of ${title}` : "Document preview"}
        hidden={state === "loading"}
        onLoad={() => setState("ready")}
        onError={() => setState("error")}
        className="max-h-[70vh] w-full rounded-sm object-contain"
      />
    </>
  );
}

function LazyPage({ pageNumber, width }: { pageNumber: number; width: number }) {
  const ref = useRef<HTMLDivElement>(null);

  const [visible, setVisible] = useState(pageNumber === 1);

  useEffect(() => {
    if (visible) {
      return;
    }
    const el = ref.current;
    if (!el) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      // Mount well before the page is on screen so scrolling stays smooth.
      { rootMargin: "300% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div
      ref={ref}
      className="flex w-full justify-center"
      style={{ minHeight: visible ? undefined : Math.round(width * Math.SQRT2) }}
    >
      {visible ? (
        <Page
          loading={<PreviewSkeleton width={width} />}
          error={<DocumentError message={`Could not display page ${pageNumber}`} />}
          pageNumber={pageNumber}
          width={width}
          className="rounded-sm border shadow-sm"
        />
      ) : null}
    </div>
  );
}

function PdfPreview({ url, onRetry }: { url: string; onRetry?: () => void }) {
  const { ref, width } = useFitWidth();
  const [numPages, setNumPages] = useState(0);

  return (
    <div ref={ref} className="w-full">
      {/* react-pdf 11 suspends by default; with no boundary here every page load blanks the
          whole app through the router's root Suspense. Pages inherit this setting. */}
      <Document
        suspense={false}
        file={url}
        onLoadSuccess={({ numPages: total }) => setNumPages(total)}
        className="flex flex-col items-center gap-4"
        loading={<PreviewSkeleton width={width} />}
        error={<DocumentError message="Could not load PDF" onRetry={onRetry} />}
      >
        {width
          ? Array.from({ length: numPages }, (_, index) => (
              <LazyPage key={index} pageNumber={index + 1} width={width} />
            ))
          : null}
      </Document>
    </div>
  );
}

export function DocumentPreview({
  url,
  mimeType,
  title,
  onRetry,
}: {
  url?: string;
  mimeType: string;
  title?: string;
  onRetry?: () => void;
}) {
  if (!url) return <PreviewSkeleton />;
  if (mimeType === "application/pdf") return <PdfPreview key={url} url={url} onRetry={onRetry} />;
  if (mimeType.startsWith("image/"))
    return <ImagePreview key={url} url={url} title={title} onRetry={onRetry} />;
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
      <FileIcon className="mb-2 size-8" strokeWidth={1.5} />
      <p className="font-medium text-foreground">No preview for {fileTypeLabel(mimeType)} files</p>
      <p>Download the file to open it on your device.</p>
    </div>
  );
}
