import { cn } from "@omnipaper/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  FileUpIcon,
  CloudIcon,
  ScanTextIcon,
  ListChecksIcon,
  XIcon,
} from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { useOnboardingChecklist } from "../use-onboarding-checklist";

export function OnboardingChecklist({ orgId }: { orgId: string }) {
  const {
    visible,
    collapsed,
    setCollapsed,
    dismiss,
    storageConfigured,
    ocrConfigured,
    hasDocuments,
  } = useOnboardingChecklist(orgId);

  if (!visible) {
    return null;
  }

  const doneCount = Number(storageConfigured) + Number(hasDocuments) + Number(ocrConfigured);

  return (
    <div className="mx-3 mb-2 shrink-0 rounded-xl border bg-background/70">
      <div className="flex items-center gap-1.5 px-3 py-2.5">
        <ListChecksIcon className="size-4 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-[13px] leading-none">Get started</p>
          <p className="mt-1 text-muted-foreground text-xs tabular-nums">{doneCount} of 3 done</p>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand checklist" : "Collapse checklist"}
        >
          {collapsed ? (
            <ChevronUpIcon className="size-4" />
          ) : (
            <ChevronDownIcon className="size-4" />
          )}
        </button>
        <button
          type="button"
          onClick={dismiss}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Dismiss checklist"
        >
          <XIcon className="size-4" />
        </button>
      </div>

      {collapsed ? null : (
        <ul className="flex flex-col gap-1 border-t p-1.5">
          <Task done={storageConfigured} icon={CloudIcon} title="Connect storage">
            <TaskLink to="/dashboard/orgs/$orgId/settings/storage" orgId={orgId}>
              Choose an S3 bucket.
            </TaskLink>
          </Task>
          <Task done={ocrConfigured} icon={ScanTextIcon} title="Set up OCR">
            <TaskLink to="/dashboard/orgs/$orgId/settings/ocr" orgId={orgId}>
              Make scanned text searchable.
            </TaskLink>
          </Task>
          <Task done={hasDocuments} icon={FileUpIcon} title="Upload a document">
            <TaskLink to="/dashboard/orgs/$orgId/documents" orgId={orgId}>
              Add a PDF or image.
            </TaskLink>
          </Task>
        </ul>
      )}
    </div>
  );
}

function Task({
  done,
  icon: Icon,
  title,
  children,
}: {
  done: boolean;
  icon: ComponentType<{ className?: string }>;
  title: string;
  children?: ReactNode;
}) {
  return (
    <li className="flex relative gap-2 rounded-lg p-2 has-[a]:hover:bg-muted">
      {done ? (
        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-primary text-white">
          <CheckIcon className="size-3" strokeWidth={3} />
        </span>
      ) : (
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      )}
      <div className="min-w-0 flex-1">
        <span
          className={cn("font-medium text-[13px]", done && "text-muted-foreground line-through")}
        >
          {title}
        </span>
        {done ? null : children}
      </div>
    </li>
  );
}

function TaskLink({
  to,
  orgId,
  children,
}: {
  to:
    | "/dashboard/orgs/$orgId/settings/storage"
    | "/dashboard/orgs/$orgId/settings/ocr"
    | "/dashboard/orgs/$orgId/documents";
  orgId: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      params={{ orgId }}
      className="after:absolute after:inset-0 mt-0.5 block text-muted-foreground text-xs hover:text-foreground hover:underline"
    >
      {children}
    </Link>
  );
}
