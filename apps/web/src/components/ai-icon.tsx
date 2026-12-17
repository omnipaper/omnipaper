import type { ComponentProps } from "react";

// Custom glyph drawn on lucide's 24px grid and stroke so it sits next to lucide icons.
export const AiIcon = (props: ComponentProps<"svg">) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    <path d="M4 6h16" />
    <path d="M4 11h9" />
    <path d="M4 16h5" />
    <path d="M17.5 12.5Q18.2 15.8 21.5 16.5Q18.2 17.2 17.5 20.5Q16.8 17.2 13.5 16.5Q16.8 15.8 17.5 12.5Z" />
  </svg>
);
