import type { FolderNode } from "@omnipaper/shared/storage-paths";
import { ChevronRightIcon } from "lucide-react";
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
