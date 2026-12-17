import { SidebarGroup, SidebarGroupContent, SidebarMenu } from "@omnipaper/ui/components/sidebar";
import { ChevronRightIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

export function SidebarSection({
  label,
  action,
  children,
}: {
  label: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  const id = useId();
  return (
    <SidebarGroup className="sidebar-section">
      <div className="mb-1 flex items-center gap-1">
        <button
          type="button"
          aria-controls={id}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="group/section flex h-8 flex-1 items-center gap-1.5 rounded-lg pl-2 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronRightIcon className="size-3.5 transition-transform group-aria-expanded/section:rotate-90" />
          {label}
        </button>
        {action}
      </div>
      <SidebarGroupContent id={id} hidden={!expanded}>
        <SidebarMenu>{children}</SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
