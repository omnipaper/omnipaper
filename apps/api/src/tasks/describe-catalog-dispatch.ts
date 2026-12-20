import { db } from "@omnipaper/database/client";
import { getOrganizationIds } from "@omnipaper/database/queries/organizations";
import { enqueue } from "@omnipaper/queue/producer";
import { defineTask } from "@omnipaper/queue/worker";

// Cron entry point: one describe-catalog job per organization, so a failure in one catalog never
// stops the others.
export const describeCatalogDispatchTask = defineTask("describe-catalog-dispatch", async () => {
  for (const organizationId of await getOrganizationIds(db)) {
    await enqueue("describe-catalog", { organizationId });
  }
});
