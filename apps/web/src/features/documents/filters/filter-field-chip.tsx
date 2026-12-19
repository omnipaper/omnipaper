import { Popover, PopoverContent, PopoverTrigger } from "@omnipaper/ui/components/popover";
import { cn } from "@omnipaper/ui/lib/utils";
import { ChevronDownIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { FilterSummary } from "./active-filter-chip";
import { DateFilterPicker } from "./date-filter-picker";
import { FilterValueList } from "./filter-value-list";
import type { FilterFieldDef, FilterValue } from "./types";

export function FilterFieldChip({
  field,
  value,
  onChange,
}: {
  field: FilterFieldDef;
  value: FilterValue | undefined;
  onChange: (value: FilterValue | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const Icon = field.icon;
  const active = value !== undefined;
  const selected = value?.kind === "in" ? value.values : [];

  function toggle(optValue: string) {
    const set = new Set(selected);
    if (set.has(optValue)) {
      set.delete(optValue);
    } else {
      set.add(optValue);
    }
    onChange(set.size > 0 ? { kind: "in", values: [...set] } : undefined);
  }

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-lg border text-xs",
        active ? "border-foreground/20 bg-muted" : "border-border",
      )}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex min-w-0 items-center gap-1.5 py-1.5 pl-3 hover:bg-accent max-sm:pl-2",
              active ? "rounded-l-lg pr-1.5" : "rounded-lg pr-2.5",
            )}
          >
            <Icon className="size-3.5 text-muted-foreground max-sm:hidden" />
            <span className="text-muted-foreground">{field.label}</span>
            {active ? <FilterSummary field={field} value={value} /> : null}
            <ChevronDownIcon className="size-3 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-60 rounded-xl p-0 ring-border">
          {field.picker.kind === "dateRange" ? (
            <DateFilterPicker value={value} onChange={onChange} />
          ) : (
            <FilterValueList
              isTags={field.key === "tags"}
              options={field.picker.options}
              selected={selected}
              onToggle={toggle}
            />
          )}
        </PopoverContent>
      </Popover>
      {active ? (
        <button
          type="button"
          onClick={() => onChange(undefined)}
          aria-label={`Clear ${field.label} filter`}
          className="rounded-r-lg py-1.5 pr-2.5 pl-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
        >
          <XIcon className="size-3" />
        </button>
      ) : null}
    </span>
  );
}
