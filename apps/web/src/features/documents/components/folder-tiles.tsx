import { listChildFolders, type FolderNode } from "@omnipaper/shared/storage-paths";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { orgStoragePathsQuery } from "@/features/storage-paths/queries/storage-paths";
import { useFolderNavigate } from "./use-folder-navigate";

function FolderLabel({ name }: { name: string }) {
  return (
    <>
      <span aria-hidden className="folder-icon" />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <ChevronRightIcon className="hidden size-4 shrink-0 text-muted-foreground/70 sm:block" />
    </>
  );
}

export function HomeFolders({ orgId }: { orgId: string }) {
  const { data } = useQuery(orgStoragePathsQuery({ orgId }));
  const folders = listChildFolders(data?.storagePaths ?? [], "/").sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
  if (!folders.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="section-title">Folders</h2>
        <Link
          to="/dashboard/orgs/$orgId/documents/fileview"
          params={{ orgId }}
          className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          View all <ChevronRightIcon className="size-3.5" />
        </Link>
      </div>
      <div className="folder-grid">
        {folders.slice(0, 4).map((folder) => (
          <Link
            className="folder-tile"
            key={folder.path}
            title={folder.path}
            to="/dashboard/orgs/$orgId/documents/fileview"
            params={{ orgId }}
            search={{ path: folder.path }}
          >
            <FolderLabel name={folder.name} />
          </Link>
        ))}
      </div>
    </section>
  );
}

export function FolderTiles({ folders }: { folders: ReadonlyArray<FolderNode> }) {
  const goTo = useFolderNavigate();
  return (
    <div className="folder-grid">
      {folders.map((folder) => (
        <button
          type="button"
          className="folder-tile"
          key={folder.path}
          title={folder.path}
          onClick={() => goTo(folder.path)}
        >
          <FolderLabel name={folder.name} />
        </button>
      ))}
    </div>
  );
}
