import { zValidator } from "@hono/zod-validator";
import { db } from "@omnipaper/database/client";
import {
  getCatalogDescriptionProposals,
  resolveCatalogDescriptionProposals,
} from "@omnipaper/database/queries/catalog-descriptions";
import { hasOrgPermission, type OrgPermissions } from "@omnipaper/permissions";
import type { CatalogKind } from "@omnipaper/shared/catalog-descriptions";
import { Hono } from "hono";
import { z } from "zod";
import type { Variables } from "../context";
import { errors, onValidationError } from "../errors";
import { CATALOG_SOURCES } from "../lib/catalog-entries";

// Settling a proposal changes the entry's description, so it needs the same right as editing it.
const UPDATE_PERMISSION: Record<CatalogKind, OrgPermissions> = {
  documentType: { documentTypes: ["update"] },
  storagePath: { storagePaths: ["update"] },
  tag: { tags: ["update"] },
  customProperty: { properties: ["update"] },
};

export const catalogDescriptionsRoutes = new Hono<{ Variables: Variables }>()
  // How many AI rewrites wait for a decision, per catalog kind.
  .get("/proposals/counts", async (c) => {
    const organizationId = c.get("organizationId");
    const proposals = await getCatalogDescriptionProposals(db, { organizationId });
    const counts: Record<CatalogKind, number> = {
      documentType: 0,
      storagePath: 0,
      tag: 0,
      customProperty: 0,
    };
    for (const proposal of proposals) {
      counts[proposal.kind] += 1;
    }

    return c.json({ counts });
  })
  .post(
    "/proposals/:id",
    zValidator("json", z.object({ accept: z.boolean() }), onValidationError),
    async (c) => {
      const organizationId = c.get("organizationId");
      const id = c.req.param("id");
      const { accept } = c.req.valid("json");
      const proposals = await getCatalogDescriptionProposals(db, { organizationId });
      const proposal = proposals.find((p) => p.id === id);

      if (!proposal?.text) {
        throw errors.notFound("Proposal not found");
      }
      if (!hasOrgPermission(c.get("memberRole"), UPDATE_PERMISSION[proposal.kind])) {
        throw errors.forbidden();
      }

      if (accept) {
        await CATALOG_SOURCES[proposal.kind].save(organizationId, proposal.entryId, proposal.text);
      }
      await resolveCatalogDescriptionProposals(db, {
        organizationId,
        id,
        status: accept ? "applied" : "rejected",
        resolvedBy: c.get("user")?.id ?? null,
      });

      return c.json({ ok: true });
    },
  );
