import { Button } from "@omnipaper/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { PlusIcon, WorkflowIcon } from "lucide-react";
import { PageLoader } from "@/components/page-loader";
import { WorkflowCard } from "@/features/workflows/components/workflow-card";
import { orgWorkflowsQuery } from "@/features/workflows/queries/workflows";

export function WorkflowsList({ orgId }: { orgId: string }) {
  const navigate = useNavigate();
  const workflowsQuery = useQuery(orgWorkflowsQuery({ orgId }));

  const workflows = [...(workflowsQuery.data?.workflows ?? [])].sort(
    (a, b) => Number(b.systemKey !== null) - Number(a.systemKey !== null),
  );

  if (workflowsQuery.isPending) return <PageLoader />;
  if (workflowsQuery.isError)
    return (
      <div role="alert" className="flex items-center justify-between gap-4 border-t py-5 text-sm">
        Could not load workflows
        <Button variant="outline" onClick={() => workflowsQuery.refetch()}>
          Try again
        </Button>
      </div>
    );
  const createButton = (
    <Button
      onClick={() => navigate({ to: "/dashboard/orgs/$orgId/workflows/new", params: { orgId } })}
    >
      <PlusIcon />
      New workflow
    </Button>
  );
  return (
    <div className="flex flex-col gap-4 border-t pt-5">
      {workflows.length === 0 ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
          <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <WorkflowIcon className="size-6" />
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-medium text-foreground">No workflows yet</p>
            <p className="max-w-sm text-muted-foreground text-sm">
              Create a workflow to automate adding tags and metadata to incoming documents.
            </p>
          </div>
          {createButton}
        </div>
      ) : (
        <div className="flex flex-col">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="section-title">All workflows</h2>
            {createButton}
          </div>
          {workflows.map((workflow) => (
            <WorkflowCard
              key={workflow.id}
              orgId={orgId}
              workflow={workflow}
              onEdit={(w) =>
                navigate({
                  to: "/dashboard/orgs/$orgId/workflows/$workflowId",
                  params: { orgId, workflowId: w.id },
                })
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
