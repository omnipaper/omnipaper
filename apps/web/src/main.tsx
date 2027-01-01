import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ClientLayout } from "./components/client-layout";
import { PageLoader } from "./components/page-loader";
import { QueryProvider } from "./components/providers/query-provider";
import { startDemoAnalytics } from "./lib/demo-analytics";
import { parseSearch, stringifySearch } from "./lib/search-params";
import { routeTree } from "./routeTree.gen";
import "./styles.css";

const router = createRouter({
  routeTree,
  parseSearch,
  stringifySearch,
  // While a page's code or data loads, its area shows a spinner instead of the previous page.
  // Only after 150 ms, so fast switches don't flash it; the router keeps it up at least 500 ms.
  defaultPendingComponent: PageLoader,
  defaultPendingMs: 150,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element #root not found");
}

void startDemoAnalytics();

createRoot(rootElement).render(
  <StrictMode>
    <QueryProvider>
      <ClientLayout>
        <RouterProvider router={router} />
      </ClientLayout>
    </QueryProvider>
  </StrictMode>,
);
