import { Popover, PopoverContent, PopoverTrigger } from "@omnipaper/ui/components/popover";
import { XIcon } from "lucide-react";
import { useState } from "react";
import { TagChip } from "@/features/tags/components/tag-chip";
import { formatCalendarDate } from "@/lib/format";
import { DateFilterPicker } from "./date-filter-picker";
import { FilterValueList } from "./filter-value-list";
import type { FilterFieldDef, FilterValue } from "./types";

export function summarizeFilterValue(field: FilterFieldDef, value: FilterValue): string {
  if (value.kind === "in") {
    const options = field.picker.kind === "in" ? field.picker.options : [];
    const labels = value.values.map((v) => options.find((o) => o.value === v)?.label ?? v);
    if (labels.length <= 2) {
      return labels.join(", ");
    }
    return `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`;
  }
  if (value.kind === "dateRange") {
    if (value.gte && value.lte) {
      return `${formatCalendarDate(value.gte)} → ${formatCalendarDate(value.lte)}`;
    }
    if (value.gte) {
      return `Since ${formatCalendarDate(value.gte)}`;
    }
    if (value.lte) {
      return `Before ${formatCalendarDate(value.lte)}`;
    }
  }
  return "";
}
export function FilterSummary({ field, value }: { field: FilterFieldDef; value: FilterValue }) {
  if (field.key === "tags" && field.picker.kind === "in" && value.kind === "in") {
    const options = field.picker.options;
    return (
      <span className="flex min-w-0 items-center gap-1">
        {value.values.slice(0, 2).map((id) => {
          const tag = options.find((option) => option.value === id);
          return tag?.color ? (
            <TagChip key={id} color={tag.color} name={tag.label} className="max-w-28 shrink py-0" />
          ) : (
            <span key={id} className="truncate">
              {tag?.label ?? id}
            </span>
          );
        })}
        {value.values.length > 2 && <span>+{value.values.length - 2}</span>}
      </span>
    );
  }
  return <span className="truncate font-medium">{summarizeFilterValue(field, value)}</span>;
}

export function ActiveFilterChip({
  field,
  value,
  onChange,
  onRemove,
}: {
  field: FilterFieldDef;
  value: FilterValue;
  onChange: (value: FilterValue | undefined) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const Icon = field.icon;
  const selected = value.kind === "in" ? value.values : [];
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
    <span className="inline-flex max-w-full items-center rounded-lg border border-border bg-muted text-xs">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex min-w-0 items-center gap-1.5 rounded-l-lg py-1 pr-1.5 pl-2.5 hover:bg-accent"
          >
            <Icon className="size-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">{field.label}</span>
            <FilterSummary field={field} value={value} />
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
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${field.label} filter`}
        className="rounded-r-lg py-1 pr-2 pl-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
      >
        <XIcon className="size-3" />
      </button>
    </span>
  );
}
