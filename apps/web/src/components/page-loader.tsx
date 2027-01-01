export function PageLoader() {
  return (
    <div
      role="status"
      className="flex min-h-[40vh] w-full flex-1 flex-col items-center justify-center gap-3 animate-in fade-in duration-300"
    >
      <span aria-hidden className="page-spinner" />
      <span className="sr-only">Loading...</span>
    </div>
  );
}
