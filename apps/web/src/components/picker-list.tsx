import { SearchIcon } from "lucide-react";
import type { ComponentProps, KeyboardEvent, ReactNode } from "react";

function navigateOptions(event: KeyboardEvent<HTMLDivElement>) {
  if (
    event.nativeEvent.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    (event.key !== "ArrowDown" && event.key !== "ArrowUp")
  ) {
    return;
  }
  const controls = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>("input, button:enabled"),
  );
  const index = controls.indexOf(event.target as HTMLElement);
  if (index < 0) return;
  event.preventDefault();
  const step = event.key === "ArrowDown" ? 1 : -1;
  controls[(index + step + controls.length) % controls.length]?.focus();
}

export function PickerList({
  children,
  ...input
}: ComponentProps<"input"> & { children: ReactNode }) {
  return (
    <div
      onKeyDown={navigateOptions}
      className="flex max-h-(--radix-popover-content-available-height) flex-col"
    >
      <label className="flex h-10 shrink-0 items-center gap-2 border-b px-3 text-muted-foreground focus-within:border-primary/50 focus-within:text-primary">
        <SearchIcon className="size-4 shrink-0" />
        <input
          autoFocus
          aria-label={input.placeholder}
          className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
          {...input}
        />
      </label>
      <div className="max-h-56 overflow-y-auto overscroll-contain p-1">{children}</div>
    </div>
  );
}
