import { DATE_FORMATS, formatDateParts, isDateFormat } from "@omnipaper/shared/date-formats";
import { Avatar, AvatarFallback, AvatarImage } from "@omnipaper/ui/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@omnipaper/ui/components/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@omnipaper/ui/components/sidebar";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  Building2Icon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronsUpDownIcon,
  LogOutIcon,
  PlusIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { authClient } from "@/features/auth/auth-client";
import { sessionKeys } from "@/features/auth/queries/session";
import { CreateOrgDialog } from "@/features/organization/components/create-org-dialog";
import { fullOrganizationQuery } from "@/features/organization/queries/organization";

// Radix radio items need a string value; "auto" stands for no saved format (follow the browser).
const AUTO = "auto";
const AUTO_EXAMPLE = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
// Day 31 so day-first and month-first formats read differently in the menu.
const EXAMPLE_PARTS = { year: 2026, month: 12, day: 31 };
const EXAMPLE_DATE = new Date(EXAMPLE_PARTS.year, EXAMPLE_PARTS.month - 1, EXAMPLE_PARTS.day);

type NavUserProps = {
  user: {
    name: string;
    email: string;
    image?: string | null;
    dateFormat?: string | null;
  };
  orgId: string;
  onSignOut?: () => void;
};

export function NavUser({ user, orgId, onSignOut }: NavUserProps) {
  const { isMobile } = useSidebar();
  const navigate = useNavigate();
  const { data: organizations } = authClient.useListOrganizations();
  const { data: org } = useQuery(fullOrganizationQuery(orgId));
  const [createOpen, setCreateOpen] = useState(false);
  const queryClient = useQueryClient();
  const saveDateFormat = useMutation({
    mutationFn: async (dateFormat: string | null) => {
      const { error } = await authClient.updateUser({ dateFormat });
      if (error) {
        throw new Error(error.message ?? "Failed to save date format");
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionKeys.all }),
    onError: () => toast.error("Failed to save date format"),
  });
  const initials = user.name.slice(0, 2).toUpperCase() || user.email.slice(0, 2).toUpperCase();

  function handleSelectOrg(organizationId: string) {
    navigate({ to: "/dashboard/orgs/$orgId", params: { orgId: organizationId } });
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="size-8 rounded-lg outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10">
                {user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
                <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span className="truncate text-xs">{org?.name ?? user.email}</span>
              </div>
              <ChevronsUpDownIcon className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-72 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="size-8 rounded-lg outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10">
                  {user.image ? <AvatarImage src={user.image} alt={user.name} /> : null}
                  <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{user.name}</span>
                  <span className="truncate text-xs">{user.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-muted-foreground text-xs">
              Organizations
            </DropdownMenuLabel>
            {organizations?.map((organization) => (
              <DropdownMenuItem
                key={organization.id}
                onClick={() => handleSelectOrg(organization.id)}
                className="gap-2 p-2"
              >
                <div className="flex size-6 shrink-0 items-center justify-center rounded-md border">
                  <Building2Icon className="size-3.5 shrink-0" />
                </div>
                <span className="truncate">{organization.name}</span>
                {organization.id === orgId ? (
                  <CheckIcon className="ml-auto size-4 shrink-0" />
                ) : null}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onSelect={() => setCreateOpen(true)} className="gap-2 p-2">
              <div className="flex size-6 items-center justify-center rounded-md border">
                <PlusIcon className="size-3.5 shrink-0" />
              </div>
              Create organization
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="gap-2">
                <CalendarDaysIcon className="size-4 text-muted-foreground" />
                Date format
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup
                  value={user.dateFormat ?? AUTO}
                  onValueChange={(value) =>
                    saveDateFormat.mutate(isDateFormat(value) ? value : null)
                  }
                >
                  <DropdownMenuRadioItem value={AUTO} disabled={saveDateFormat.isPending}>
                    Automatic ({AUTO_EXAMPLE.format(EXAMPLE_DATE)})
                  </DropdownMenuRadioItem>
                  {DATE_FORMATS.map((format) => (
                    <DropdownMenuRadioItem
                      key={format}
                      value={format}
                      disabled={saveDateFormat.isPending}
                    >
                      {formatDateParts(EXAMPLE_PARTS, format)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {onSignOut ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onSignOut}>
                  <LogOutIcon />
                  Log out
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>

      <CreateOrgDialog open={createOpen} onOpenChange={setCreateOpen} />
    </SidebarMenu>
  );
}
