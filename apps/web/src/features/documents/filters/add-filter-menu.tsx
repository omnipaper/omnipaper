import { Button } from "@omnipaper/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@omnipaper/ui/components/dropdown-menu";
import { cn } from "@omnipaper/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { TagChip } from "@/features/tags/components/tag-chip";
import { pillControl } from "@/lib/pill";
import { DateFilterPicker } from "./date-filter-picker";
import type { FilterFieldDef, FilterState, FilterValue } from "./types";
export function AddFilterMenu({
  fields,
  filters,
  onChange,
}: {
  fields: FilterFieldDef[];
  filters: FilterState;
  onChange: (key: string, value: FilterValue | undefined) => void;
}) {
  const groups = new Map<string, FilterFieldDef[]>();
  for (const field of fields) {
    const list = groups.get(field.group) ?? [];
    list.push(field);
    groups.set(field.group, list);
  }
  function selectedFor(field: FilterFieldDef): Set<string> {
    const current = filters[field.key];
    return new Set(current?.kind === "in" ? current.values : []);
  }
  function toggle(field: FilterFieldDef, optValue: string) {
    const set = selectedFor(field);
    if (set.has(optValue)) {
      set.delete(optValue);
    } else {
      set.add(optValue);
    }
    onChange(field.key, set.size > 0 ? { kind: "in", values: [...set] } : undefined);
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className={cn(pillControl, "rounded-lg px-3")}>
          <PlusIcon />
          Filter
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 rounded-xl">
        {[...groups.entries()].map(([group, groupFields], index) => (
          <DropdownMenuGroup key={group}>
            {index > 0 ? <DropdownMenuSeparator /> : null}
            {group ? <DropdownMenuLabel>{group}</DropdownMenuLabel> : null}
            {groupFields.map((field) => {
              const Icon = field.icon;
              const selected = selectedFor(field);
              return (
                <DropdownMenuSub key={field.key}>
                  <DropdownMenuSubTrigger className="rounded-md text-[13px]">
                    <Icon className="text-muted-foreground" />
                    <span className="truncate">{field.label}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent
                    className={
                      field.picker.kind === "dateRange"
                        ? "w-56 rounded-xl"
                        : "max-h-72 w-56 overflow-y-auto rounded-xl"
                    }
                  >
                    {field.picker.kind === "dateRange" ? (
                      <DateFilterPicker
                        value={filters[field.key]}
                        onChange={(value) => onChange(field.key, value)}
                      />
                    ) : field.picker.options.length === 0 ? (
                      <DropdownMenuLabel>No options</DropdownMenuLabel>
                    ) : (
                      field.picker.options.map((opt) => (
                        <DropdownMenuCheckboxItem
                          key={opt.value}
                          className="rounded-md text-[13px] data-[state=checked]:bg-primary/10 data-[state=checked]:text-primary"
                          checked={selected.has(opt.value)}
                          onCheckedChange={() => toggle(field, opt.value)}
                          onSelect={(e) => e.preventDefault()}
                        >
                          {field.key === "tags" && opt.color ? (
                            <TagChip name={opt.label} color={opt.color} className="shrink" />
                          ) : (
                            <>
                              {" "}
                              {opt.color ? (
                                <span
                                  className="size-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: opt.color }}
                                />
                              ) : null}
                              <span className="truncate">{opt.label}</span>
                            </>
                          )}{" "}
                        </DropdownMenuCheckboxItem>
                      ))
                    )}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              );
            })}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
