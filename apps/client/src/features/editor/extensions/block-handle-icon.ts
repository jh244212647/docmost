import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/**
 * The small icon a block's handle shows for the kind of block it is, as in
 * Feishu: a coloured square with a white glyph. The glyphs are our own,
 * drawn on a 24×24 grid with a round pen.
 */
interface BlockIcon {
  key: string;
  color: string;
  svg: string;
}

const SLATE = "#646a73";
const BLUE = "#3370ff";
const GREEN = "#2ea121";
const PURPLE = "#7a4bea";
const AMBER = "#f2a100";
const ORANGE = "#f27a0a";
const RED = "#e5484d";
const INDIGO = "#5b5bd6";

const glyph = (path: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

const LINES = "M9 6h11M9 12h11M9 18h11";

/** Block type name (or the list a list item is in) to its colour and glyph. */
const ICONS: Record<string, { color: string; path: string }> = {
  paragraph: { color: SLATE, path: "M5 7V5h14v2M12 5v14M9 19h6" },
  heading: { color: SLATE, path: "M6 5v14M18 5v14M6 12h12" },
  bulletList: { color: SLATE, path: `${LINES}M4.5 6h.01M4.5 12h.01M4.5 18h.01` },
  orderedList: { color: SLATE, path: `${LINES}M4 6h1.5M4 12h1.5M4 18h1.5` },
  taskList: {
    color: BLUE,
    path: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM9 12l2 2 4-4",
  },
  codeBlock: { color: SLATE, path: "M8 8l-4 4 4 4M16 8l4 4-4 4" },
  blockquote: {
    color: SLATE,
    path: "M10 8H6v4h4v1a3 3 0 0 1-3 3M19 8h-4v4h4v1a3 3 0 0 1-3 3",
  },
  horizontalRule: { color: SLATE, path: "M4 12h16" },
  pageBreak: {
    color: SLATE,
    path: "M4 12h16M8 7V4M12 7V4M16 7V4M8 20v-3M12 20v-3M16 20v-3",
  },
  image: {
    color: AMBER,
    path: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
  },
  video: {
    color: BLUE,
    path: "M4 7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM16 10l5-3v10l-5-3",
  },
  audio: {
    color: BLUE,
    path: "M9 18V6l10-2v12M9 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM19 16a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
  },
  attachment: {
    color: BLUE,
    path: "M5 11l7-7a4 4 0 0 1 6 6l-8 8a6 6 0 0 1-8-8l7-7",
  },
  pdf: { color: RED, path: "M6 4h8l4 4v12H6zM14 4v4h4M9 14h6M9 17h4" },
  table: {
    color: GREEN,
    path: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M4 15h16M10 4v16",
  },
  base: {
    color: PURPLE,
    path: "M5 5h6v6H5zM13 5h6v6h-6zM5 13h6v6H5zM13 13h6v6h-6z",
  },
  callout: {
    color: ORANGE,
    path: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 11v5M12 8h.01",
  },
  details: { color: SLATE, path: "M8 6l6 6-6 6" },
  columns: { color: INDIGO, path: "M4 5h7v14H4zM13 5h7v14h-7z" },
  docButton: { color: BLUE, path: "M5 5l5 14 2-6 6-2z" },
  mathBlock: { color: SLATE, path: "M18 5H6l6 7-6 7h12" },
  excalidraw: { color: PURPLE, path: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3" },
  drawio: { color: PURPLE, path: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3" },
  mindmap: {
    color: BLUE,
    path: "M9 9h6v6H9zM15 12h2a2 2 0 0 0 2-2V7M15 12h2a2 2 0 0 1 2 2v3M9 12H7a2 2 0 0 1-2-2V7M9 12H7a2 2 0 0 0-2 2v3M18 4h3v3h-3zM18 17h3v3h-3zM3 4h3v3H3zM3 17h3v3H3z",
  },
  mermaid: { color: PURPLE, path: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3" },
  tabs: {
    color: SLATE,
    path: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M9 6v4",
  },
  subpages: {
    color: SLATE,
    path: "M5 5h5v5H5zM5 14h5v5H5zM14 7v10M10 7h4M10 17h4",
  },
  transclusionSource: {
    color: BLUE,
    path: "M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5M18 3v4h-4M6 21v-4h4",
  },
  transclusionReference: {
    color: BLUE,
    path: "M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5M18 3v4h-4M6 21v-4h4",
  },
  status: { color: GREEN, path: "M4 12V5h7l9 9-7 7zM8 8h.01" },
  date: {
    color: BLUE,
    path: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 3v4M16 3v4",
  },
  embed: {
    color: SLATE,
    path: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  },
  other: { color: SLATE, path: "M5 5h14v14H5z" },
};

const ICON_CACHE = new Map<string, BlockIcon>();

function iconFor(key: string): BlockIcon {
  let icon = ICON_CACHE.get(key);
  if (!icon) {
    const entry = ICONS[key] ?? ICONS.other;
    icon = { key: ICONS[key] ? key : "other", color: entry.color, svg: glyph(entry.path) };
    ICON_CACHE.set(key, icon);
  }
  return icon;
}

/**
 * The icon for a block. A list item takes the icon of the list it is in,
 * which only the element it is rendered in tells.
 */
export function blockHandleIcon(
  node: ProseMirrorNode | null | undefined,
  dom?: Element | null,
): BlockIcon {
  if (!node) return iconFor("other");

  const name = node.type.name;
  if (name === "listItem" || name === "taskItem") {
    const list = dom?.closest('[data-type="taskList"]')
      ? "taskList"
      : dom?.closest("ol")
        ? "orderedList"
        : "bulletList";
    return iconFor(list);
  }
  return iconFor(name);
}
