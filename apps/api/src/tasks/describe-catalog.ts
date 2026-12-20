import { defineTask } from "@omnipaper/queue/worker";
import { describeMissingCatalogEntries } from "../ai/auto-descriptions";

export const describeCatalogTask = defineTask("describe-catalog", async ({ organizationId }) => {
  await describeMissingCatalogEntries(organizationId);
});
