import { Input } from "@omnipaper/ui/components/input";
import { Label } from "@omnipaper/ui/components/label";
import { Switch } from "@omnipaper/ui/components/switch";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDaysIcon,
  HashIcon,
  LinkIcon,
  ListIcon,
  type LucideIcon,
  ToggleLeftIcon,
  TypeIcon,
} from "lucide-react";
import { CreatableCombobox } from "@/components/creatable-combobox";
import {
  orgPropertyDefinitionsQuery,
  type PropertyDefinition,
} from "@/features/custom-properties/queries/custom-properties";
import {
  type DocumentDetail,
  useClearDocumentPropertyValue,
  useSetDocumentPropertyValue,
} from "@/features/documents/queries/documents";
import { EMPTY_LABEL } from "@/lib/format";

const propertyIcons: Record<PropertyDefinition["type"], LucideIcon> = {
  boolean: ToggleLeftIcon,
  date: CalendarDaysIcon,
  number: HashIcon,
  select: ListIcon,
  text: TypeIcon,
  url: LinkIcon,
};

type DocumentPropertyValue = DocumentDetail["customProperties"][number];

type EditorProps = {
  id: string;
  definition: PropertyDefinition;
  value: unknown;
  onSet: (value: unknown) => void;
  onClear: () => void;
};

// Edits are optimistic, so the field never disables while a save is in flight — the value updates
// instantly and reconciles on settle.
function PropertyValueEditor({ id, definition, value, onSet, onClear }: EditorProps) {
  if (definition.type === "boolean") {
    return (
      <div className="flex h-9 items-center px-2">
        <Switch
          id={id}
          checked={value === true}
          aria-label={definition.name}
          onCheckedChange={(c) => onSet(c)}
        />
      </div>
    );
  }

  if (definition.type === "select") {
    const optionId =
      value && typeof value === "object" && "id" in value
        ? String((value as { id: unknown }).id)
        : "";

    return (
      <CreatableCombobox
        triggerId={id}
        aria-label={definition.name}
        items={definition.options}
        value={optionId || null}
        placeholder={EMPTY_LABEL}
        searchPlaceholder="Search options…"
        onSelect={(next) => (next === null ? onClear() : onSet(next))}
      />
    );
  }

  if (definition.type === "number") {
    const current = typeof value === "number" ? value : undefined;
    return (
      <Input
        id={id}
        placeholder={EMPTY_LABEL}
        key={String(current ?? "")}
        type="number"
        defaultValue={current ?? ""}
        aria-label={definition.name}
        onBlur={(e) => {
          const raw = e.target.value.trim();
          if (raw === "") {
            if (current !== undefined) {
              onClear();
            }
            return;
          }
          const n = Number(raw);
          if (Number.isFinite(n) && n !== current) {
            onSet(n);
          }
        }}
      />
    );
  }

  if (definition.type === "date") {
    const current = typeof value === "string" ? value : "";
    return (
      <Input
        id={id}
        placeholder={EMPTY_LABEL}
        key={current}
        type="date"
        defaultValue={current}
        aria-label={definition.name}
        onChange={(e) => {
          const v = e.target.value;
          if (v === current) {
            return;
          }
          if (v) {
            onSet(v);
          } else {
            onClear();
          }
        }}
      />
    );
  }

  const current = typeof value === "string" ? value : "";
  return (
    <Input
      id={id}
      placeholder={EMPTY_LABEL}
      key={current}
      type={definition.type === "url" ? "url" : "text"}
      defaultValue={current}
      aria-label={definition.name}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v === current) {
          return;
        }
        if (v) {
          onSet(v);
        } else {
          onClear();
        }
      }}
    />
  );
}

type CustomPropertyFieldsProps = {
  orgId: string;
  documentId: string;
  values: DocumentPropertyValue[];
  suggestions: ReadonlyMap<string, React.ReactNode>;
};

export function CustomPropertyFields({
  orgId,
  documentId,
  values = [],
  suggestions,
}: CustomPropertyFieldsProps) {
  const { data } = useQuery(orgPropertyDefinitionsQuery({ orgId }));
  const definitions = data?.definitions ?? [];
  const valueByDefinition = new Map(values.map((v) => [v.definitionId, v.value]));

  const setValue = useSetDocumentPropertyValue(orgId, documentId);
  const clearValue = useClearDocumentPropertyValue(orgId, documentId);

  // Properties are defined in settings; with none defined there's nothing to edit here.
  if (definitions.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1">
      {definitions.map((definition) => {
        const fieldId = `doc-prop-${definition.id}`;
        const Icon = propertyIcons[definition.type];

        return (
          <div key={definition.id} className="metadata-row">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <Label
                htmlFor={fieldId}
                className="min-w-0 text-[13px] leading-snug text-muted-foreground"
              >
                <Icon className="size-4 shrink-0" />
                <span className="[overflow-wrap:anywhere]">{definition.name}</span>
              </Label>
            </div>
            <PropertyValueEditor
              id={fieldId}
              definition={definition}
              value={valueByDefinition.get(definition.id)}
              // A select sends a bare option id to the API, but the detail stores the resolved
              // { id, label, color }; resolve it here so the optimistic patch matches server shape.
              onSet={(value) => {
                const optimisticValue =
                  definition.type === "select"
                    ? (definition.options.find((o) => o.id === value) ?? null)
                    : value;
                setValue.mutate({ definitionId: definition.id, value, optimisticValue });
              }}
              onClear={() => clearValue.mutate(definition.id)}
            />
            {suggestions.get("property-" + definition.id)}
          </div>
        );
      })}
    </div>
  );
}
