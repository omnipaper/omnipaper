import { defineTask } from "@omnipaper/queue/worker";
import { maintainCatalogDescriptions } from "../ai/auto-descriptions";

export const describeCatalogTask = defineTask("describe-catalog", async ({ organizationId }) => {
  await maintainCatalogDescriptions(organizationId);
});
