import { SidebarMenuBadge } from "@omnipaper/ui/components/sidebar";
import { useQuery } from "@tanstack/react-query";
import { descriptionProposalCountsQuery } from "@/features/catalog-descriptions/queries/catalog-descriptions";

type ProposalCountProps = {
  orgId: string;
  kind: "documentType" | "storagePath" | "tag" | "customProperty";
};

// The number of AI description rewrites waiting for a decision, shown next to a settings link.
export function ProposalCount({ orgId, kind }: ProposalCountProps) {
  const { data } = useQuery(descriptionProposalCountsQuery({ orgId }));
  const count = data?.[kind] ?? 0;

  if (count === 0) {
    return null;
  }

  return (
    <SidebarMenuBadge aria-label={`${count} description proposals to review`}>
      {count}
    </SidebarMenuBadge>
  );
}
