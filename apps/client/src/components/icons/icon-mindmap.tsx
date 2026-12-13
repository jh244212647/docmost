import { rem } from "@mantine/core";

interface Props {
  size?: number | string;
}

/** A mind map: a topic in the middle, branches to both sides. */
function IconMindMap({ size }: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
      style={{ width: rem(size), height: rem(size) }}
    >
      <rect x="9" y="9" width="6" height="6" rx="1.2" />
      <path d="M15 12h1.5a2 2 0 0 0 2-2V7.5M15 12h1.5a2 2 0 0 1 2 2v2.5M9 12H7.5a2 2 0 0 1-2-2V7.5M9 12H7.5a2 2 0 0 0-2 2v2.5" />
      <rect x="17" y="4.5" width="3.5" height="3" rx="0.8" />
      <rect x="17" y="16.5" width="3.5" height="3" rx="0.8" />
      <rect x="3.5" y="4.5" width="3.5" height="3" rx="0.8" />
      <rect x="3.5" y="16.5" width="3.5" height="3" rx="0.8" />
    </svg>
  );
}

export default IconMindMap;
