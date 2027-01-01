import { canManageOrg, isInstanceAdmin } from "@omnipaper/permissions";
import { Button } from "@omnipaper/ui/components/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@omnipaper/ui/components/sidebar";
import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import {
  ArrowLeftIcon,
  ChartColumnIcon,
  Building2Icon,
  FilesIcon,
  ShapesIcon,
  FolderIcon,
  FolderTreeIcon,
  CloudIcon,
  HomeIcon,
  ScanTextIcon,
  InboxIcon,
  MailboxIcon,
  MenuIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  XIcon,
  SettingsIcon,
  SlidersHorizontalIcon,
  ListTreeIcon,
  TagIcon,
  UserRoundPlusIcon,
  UsersIcon,
  WorkflowIcon,
} from "lucide-react";
import { useEffect } from "react";
import { AiIcon } from "@/components/ai-icon";
import { signOut } from "@/features/auth/auth-client";
import { DemoBanner } from "@/features/auth/components/demo-banner";
import { sessionKeys, sessionQueryOptions } from "@/features/auth/queries/session";
import { ProposalCount } from "@/features/catalog-descriptions/components/proposal-count";
import { DocumentSearchInput } from "@/features/documents/components/document-search-input";
import { GlobalDropArea } from "@/features/documents/components/global-drop-area";
import { UploadButton } from "@/features/documents/components/upload-button";
import { useUploadDocuments } from "@/features/documents/queries/upload";
import { RecentDocuments } from "@/features/documents/recent/recent-documents";
import { OnboardingChecklist } from "@/features/onboarding/components/onboarding-checklist";
import { NavUser } from "@/features/organization/components/nav-user";
import { fullOrganizationQuery, useOrgMember } from "@/features/organization/queries/organization";
import { SavedViewsSidebar } from "@/features/saved-views/components/saved-views-sidebar";
import { config } from "@/lib/config";
import { useDemoReadOnly } from "@/lib/demo-mode";
import { setDateFormatPreference } from "@/lib/format";
import { queryClient } from "@/lib/query-client";

export const Route = createFileRoute("/dashboard/orgs/$orgId")({
  beforeLoad: async ({ params }) => {
    // Ensure the orgId in the URL is used to load the organization data and redirect users who are not members.
    try {
      await queryClient.query({ ...fullOrganizationQuery(params.orgId), staleTime: "static" });
    } catch {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: OrgLayout,
});

function NavigationToggle({ inside = false }: { inside?: boolean }) {
  const { open, isMobile, toggleSidebar } = useSidebar();
  if (!isMobile && inside !== open) return null;
  const Icon = isMobile
    ? inside
      ? XIcon
      : MenuIcon
    : inside
      ? PanelLeftCloseIcon
      : PanelLeftOpenIcon;
  const label = inside ? "Close sidebar" : "Open sidebar";
  return (
    <Button
      type="button"
      aria-label={label}
      title={label}
      variant="ghost"
      size="icon"
      onClick={toggleSidebar}
      className={
        inside ? "sidebar-close text-muted-foreground" : "shrink-0 text-muted-foreground md:ml-3"
      }
    >
      <Icon className="size-[18px]" />
    </Button>
  );
}

function CloseMobileNavigation() {
  const { setOpenMobile } = useSidebar();
  const href = useLocation({ select: (location) => location.href });
  useEffect(() => setOpenMobile(false), [href, setOpenMobile]);
  return null;
}

function OrgLayout() {
  const { orgId } = Route.useParams();
  const { upload } = useUploadDocuments(orgId);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  // A saved view lives on /documents too (just with ?savedView=id), so "Documents" stays plain
  // unless the user is on the bare collection — otherwise both rows would highlight at once.
  const onSavedView = Boolean((search as { savedView?: string }).savedView);
  const { data: session } = useQuery(sessionQueryOptions);
  const dateFormat = session?.user?.dateFormat ?? null;
  // Before the page renders, so its dates use the user's format on the first paint.
  setDateFormatPreference(dateFormat);
  const demoReadOnly = useDemoReadOnly();
  const isAdmin = isInstanceAdmin(session?.user?.role);
  const member = useOrgMember(orgId);
  const canManage = canManageOrg(member?.role);
  const settingsBase = `/dashboard/orgs/${orgId}/settings`;
  const inSettings = pathname.startsWith(settingsBase);
  const onHome = pathname === `/dashboard/orgs/${orgId}`;
  // Workflows highlights on the whole section (list, /new, /$workflowId), not just the index.
  const inWorkflows = pathname.startsWith(`/dashboard/orgs/${orgId}/workflows`);

  async function handleSignOut() {
    await signOut();
    queryClient.removeQueries({ queryKey: sessionKeys.all });
    navigate({ to: "/sign-in" });
  }

  return (
    <SidebarProvider key={inSettings ? "settings" : "app"} className="h-svh overflow-hidden">
      {!demoReadOnly && <GlobalDropArea onFilesDrop={upload} />}
      <CloseMobileNavigation />
      <Sidebar>
        {inSettings ? (
          <>
            <SidebarHeader className="h-[72px] flex-row items-center justify-between gap-0 pr-3">
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <Link to="/dashboard/orgs/$orgId" params={{ orgId }}>
                      <ArrowLeftIcon />
                      <span>Back to app</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
              <NavigationToggle inside />
            </SidebarHeader>
            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupLabel>Account</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={pathname === `${settingsBase}/preferences`}
                      >
                        <Link to="/dashboard/orgs/$orgId/settings/preferences" params={{ orgId }}>
                          <SlidersHorizontalIcon />
                          <span>Preferences</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
              {canManage ? (
                <SidebarGroup>
                  <SidebarGroupLabel>Organization</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          asChild
                          isActive={pathname === `${settingsBase}/general`}
                        >
                          <Link to="/dashboard/orgs/$orgId/settings/general" params={{ orgId }}>
                            <Building2Icon />
                            <span>General</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          asChild
                          isActive={pathname === `${settingsBase}/members`}
                        >
                          <Link to="/dashboard/orgs/$orgId/settings/members" params={{ orgId }}>
                            <UsersIcon />
                            <span>Members</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild isActive={pathname === `${settingsBase}/tags`}>
                          <Link to="/dashboard/orgs/$orgId/settings/tags" params={{ orgId }}>
                            <TagIcon />
                            <span>Tags</span>
                          </Link>
                        </SidebarMenuButton>
                        <ProposalCount orgId={orgId} kind="tag" />
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          asChild
                          isActive={pathname === `${settingsBase}/custom-properties`}
                        >
                          <Link
                            to="/dashboard/orgs/$orgId/settings/custom-properties"
                            params={{ orgId }}
                          >
                            <ListTreeIcon />
                            <span>Custom properties</span>
                          </Link>
                        </SidebarMenuButton>
                        <ProposalCount orgId={orgId} kind="customProperty" />
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          asChild
                          isActive={pathname === `${settingsBase}/document-types`}
                        >
                          <Link
                            to="/dashboard/orgs/$orgId/settings/document-types"
                            params={{ orgId }}
                          >
                            <ShapesIcon />
                            <span>Document types</span>
                          </Link>
                        </SidebarMenuButton>
                        <ProposalCount orgId={orgId} kind="documentType" />
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          asChild
                          isActive={pathname === `${settingsBase}/storage-paths`}
                        >
                          <Link
                            to="/dashboard/orgs/$orgId/settings/storage-paths"
                            params={{ orgId }}
                          >
                            <FolderTreeIcon />
                            <span>Storage paths</span>
                          </Link>
                        </SidebarMenuButton>
                        <ProposalCount orgId={orgId} kind="storagePath" />
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild isActive={pathname === `${settingsBase}/email`}>
                          <Link to="/dashboard/orgs/$orgId/settings/email" params={{ orgId }}>
                            <InboxIcon />
                            <span>Email intake</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>
              ) : null}
              {isAdmin ? (
                <SidebarGroup>
                  <SidebarGroupLabel>Configuration</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          asChild
                          isActive={pathname === `${settingsBase}/storage`}
                        >
                          <Link to="/dashboard/orgs/$orgId/settings/storage" params={{ orgId }}>
                            <CloudIcon />
                            <span>Storage</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild isActive={pathname === `${settingsBase}/ocr`}>
                          <Link to="/dashboard/orgs/$orgId/settings/ocr" params={{ orgId }}>
                            <ScanTextIcon />
                            <span>OCR</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild isActive={pathname === `${settingsBase}/ai`}>
                          <Link to="/dashboard/orgs/$orgId/settings/ai" params={{ orgId }}>
                            <AiIcon />
                            <span>AI</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          asChild
                          isActive={pathname === `${settingsBase}/email-instance`}
                        >
                          <Link
                            to="/dashboard/orgs/$orgId/settings/email-instance"
                            params={{ orgId }}
                          >
                            <MailboxIcon />
                            <span>Email</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          asChild
                          isActive={pathname === `${settingsBase}/registration`}
                        >
                          <Link
                            to="/dashboard/orgs/$orgId/settings/registration"
                            params={{ orgId }}
                          >
                            <UserRoundPlusIcon />
                            <span>Registration</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          asChild
                          isActive={pathname === `${settingsBase}/telemetry`}
                        >
                          <Link to="/dashboard/orgs/$orgId/settings/telemetry" params={{ orgId }}>
                            <ChartColumnIcon />
                            <span>Telemetry</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>
              ) : null}
              <OnboardingChecklist orgId={orgId} />
            </SidebarContent>
            <SidebarFooter>
              {demoReadOnly ? null : (
                <Button variant="outline" size="sm" onClick={handleSignOut}>
                  Sign out
                </Button>
              )}
            </SidebarFooter>
          </>
        ) : (
          <>
            <SidebarHeader className="h-[72px] flex-row items-center justify-between gap-0 pr-3">
              <Link to="/dashboard/orgs/$orgId" params={{ orgId }} className="wordmark h-14 pl-3">
                <img src="/favicon.png" alt="" width="36" height="36" />
                {config.appName}
              </Link>
              <NavigationToggle inside />
            </SidebarHeader>
            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild isActive={pathname === `/dashboard/orgs/${orgId}`}>
                        <Link to="/dashboard/orgs/$orgId" params={{ orgId }}>
                          <HomeIcon />
                          <span>Home</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={pathname.endsWith("/documents") && !onSavedView}
                      >
                        <Link to="/dashboard/orgs/$orgId/documents" params={{ orgId }}>
                          <FilesIcon />
                          <span>All documents</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={pathname.endsWith("/documents/fileview")}
                      >
                        <Link to="/dashboard/orgs/$orgId/documents/fileview" params={{ orgId }}>
                          <FolderIcon />
                          <span>Folders</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>

              <SavedViewsSidebar orgId={orgId} />

              <RecentDocuments orgId={orgId} />
              <SidebarGroup className="mt-auto">
                <SidebarGroupContent>
                  <SidebarMenu>
                    {canManage ? (
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild isActive={inWorkflows}>
                          <Link to="/dashboard/orgs/$orgId/workflows" params={{ orgId }}>
                            <WorkflowIcon />
                            <span>Workflows</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ) : null}
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild>
                        <Link to="/dashboard/orgs/$orgId/settings" params={{ orgId }}>
                          <SettingsIcon />
                          <span>Settings</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
              <OnboardingChecklist orgId={orgId} />
            </SidebarContent>
            <SidebarFooter>
              {session?.user ? (
                <NavUser
                  user={session.user}
                  orgId={orgId}
                  onSignOut={demoReadOnly ? undefined : handleSignOut}
                />
              ) : null}
            </SidebarFooter>
          </>
        )}
      </Sidebar>
      <SidebarInset className="min-w-0 bg-sidebar">
        <DemoBanner />
        <header className="app-header">
          <NavigationToggle />
          {inSettings ? (
            <>
              <span className="font-medium text-sm">Settings</span>
            </>
          ) : (
            <>
              <DocumentSearchInput
                orgId={orgId}
                local={onHome}
                className="h-10 min-w-0 flex-1 sm:h-11 sm:max-w-[660px]"
              />
              {!demoReadOnly && (
                <UploadButton orgId={orgId} className="ml-auto h-10 shrink-0 rounded-xl sm:px-5" />
              )}
            </>
          )}
        </header>
        {/* Reserved scrollbar gutter avoids sideways shift; pages marked data-fullbleed opt out via :has(). */}
        <div className="flex workspace-content min-h-0 flex-1 flex-col overflow-y-auto has-[[data-fullbleed]]:scrollbar-gutter-auto has-[[data-fullbleed]]:overflow-hidden">
          {/* Keyed so a new date format re-renders every date on the page. */}
          <Outlet key={dateFormat ?? "auto"} />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
