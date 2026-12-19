import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { PickerList } from "@/components/picker-list";
import { TagChip } from "@/features/tags/components/tag-chip";
import type { FilterOption } from "./types";

export function FilterValueList({
  isTags,
  options,
  selected,
  onToggle,
}: {
  isTags: boolean;
  options: FilterOption[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  const filtered = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  const selectedSet = new Set(selected);

  return (
    <PickerList placeholder="Filter…" value={search} onChange={(e) => setSearch(e.target.value)}>
      {filtered.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onToggle(opt.value)}
          aria-pressed={selectedSet.has(opt.value)}
          className="picker-option"
        >
          {isTags && opt.color ? (
            <TagChip name={opt.label} color={opt.color} className="mr-auto shrink" />
          ) : (
            <>
              {" "}
              {opt.color ? (
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: opt.color }}
                />
              ) : null}
              <span className="flex-1 truncate">{opt.label}</span>
            </>
          )}{" "}
          {selectedSet.has(opt.value) ? (
            <CheckIcon className="size-3.5 shrink-0 text-primary" />
          ) : null}
        </button>
      ))}
      {filtered.length === 0 ? (
        <p className="px-2 py-1.5 text-xs text-muted-foreground">No options.</p>
      ) : null}
    </PickerList>
  );
}
