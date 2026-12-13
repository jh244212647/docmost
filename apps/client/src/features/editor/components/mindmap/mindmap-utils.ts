import { generateUUID, type MindElixirData, type NodeObj } from "mind-elixir";
// what the editor keeps of a relation and of a summary
type MapRelationStyle = { stroke?: string; labelColor?: string };
type MapArrow = {
  id: string;
  from: string;
  to: string;
  label: string;
  style?: MapRelationStyle;
};
type MapSummary = {
  id: string;
  label: string;
  parent: string;
  start: number;
  end: number;
  style?: MapRelationStyle;
};

// The map itself travels inside its picture, in a metadata element of the SVG,
// so that a block keeps one file the way the other diagram blocks do.
const METADATA = /<metadata id="docmost-mindmap">([A-Za-z0-9+/=]+)<\/metadata>/;

const MAX_NODES = 5000;
const MAX_DEPTH = 100;
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]{3,20})$/i;
const CSS_VALUE = /^[#a-z0-9\s(),.%'"-]{1,64}$/i;
const THEME_VARS = new Set([
  "--node-gap-x",
  "--node-gap-y",
  "--main-gap-x",
  "--main-gap-y",
  "--main-color",
  "--main-bgcolor",
  "--main-bgcolor-transparent",
  "--main-border",
  "--color",
  "--bgcolor",
  "--selected",
  "--accent-color",
  "--root-color",
  "--root-bgcolor",
  "--root-border-color",
  "--root-radius",
  "--main-radius",
  "--topic-padding",
  "--panel-color",
  "--panel-bgcolor",
  "--panel-border-color",
  "--map-padding",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, max: number): string | undefined {
  return typeof value === "string" ? value.slice(0, max) : undefined;
}

function color(value: unknown): string | undefined {
  const color = text(value, 40);
  return color && COLOR.test(color) ? color : undefined;
}

function link(value: unknown): string | undefined {
  const link = text(value, 2000);
  if (!link) return;
  try {
    const url = new URL(link);
    return ["http:", "https:", "mailto:"].includes(url.protocol)
      ? url.href
      : undefined;
  } catch {
    return;
  }
}

function imageUrl(value: unknown): string | undefined {
  const url = text(value, 2000);
  if (!url) return;
  if (url.startsWith("/api/files/")) return url;
  return link(url);
}

/**
 * A map that comes from a file is data from outside: only what the editor
 * draws is kept, and nothing that it would put into the page as markup, a
 * link or a style is taken on trust.
 */
function sanitizeNode(
  value: unknown,
  ids: Set<string>,
  depth: number,
  count: { nodes: number },
): NodeObj | null {
  if (!isRecord(value) || depth > MAX_DEPTH || count.nodes >= MAX_NODES)
    return null;
  count.nodes++;

  let id = text(value.id, 64);
  if (!id || ids.has(id)) id = generateUUID();
  ids.add(id);

  const node: NodeObj = { id, topic: text(value.topic, 5000) ?? "" };

  if (isRecord(value.style)) {
    const style: Record<string, string> = {};
    for (const key of [
      "fontSize",
      "fontFamily",
      "color",
      "background",
      "fontWeight",
      "width",
      "border",
      "textDecoration",
    ]) {
      const entry = text(value.style[key], 64);
      if (entry && CSS_VALUE.test(entry)) style[key] = entry;
    }
    if (Object.keys(style).length) node.style = style;
  }

  if (Array.isArray(value.tags)) {
    const tags = value.tags
      .slice(0, 10)
      .map((tag) => (isRecord(tag) ? text(tag.text, 100) : text(tag, 100)))
      .filter((tag): tag is string => !!tag);
    if (tags.length) node.tags = tags;
  }

  if (Array.isArray(value.icons)) {
    const icons = value.icons
      .slice(0, 10)
      .map((icon) => text(icon, 16))
      .filter((icon): icon is string => !!icon);
    if (icons.length) node.icons = icons;
  }

  const hyperLink = link(value.hyperLink);
  if (hyperLink) node.hyperLink = hyperLink;
  if (typeof value.expanded === "boolean") node.expanded = value.expanded;
  if (value.direction === 0 || value.direction === 1)
    node.direction = value.direction;
  const branchColor = color(value.branchColor);
  if (branchColor) node.branchColor = branchColor;
  const note = text(value.note, 5000);
  if (note) node.note = note;

  if (isRecord(value.image)) {
    const url = imageUrl(value.image.url);
    const width = Number(value.image.width);
    const height = Number(value.image.height);
    if (url && width > 0 && height > 0 && Number.isFinite(width + height)) {
      const fit = value.image.fit;
      node.image = {
        url,
        width,
        height,
        ...(fit === "fill" || fit === "contain" || fit === "cover" ? { fit } : {}),
      };
    }
  }

  if (Array.isArray(value.children)) {
    const children = value.children
      .map((child) => sanitizeNode(child, ids, depth + 1, count))
      .filter((child): child is NodeObj => !!child);
    if (children.length) node.children = children;
  }

  return node;
}

function sanitizeStyle(value: unknown) {
  if (!isRecord(value)) return;
  const style: Record<string, string> = {};
  for (const key of ["stroke", "labelColor"]) {
    const entry = color(value[key]);
    if (entry) style[key] = entry;
  }
  return Object.keys(style).length ? style : undefined;
}

/** A map from a file, or `null` when it is not one. */
export function sanitizeMindMap(value: unknown): MindElixirData | null {
  if (!isRecord(value)) return null;
  const ids = new Set<string>();
  const nodeData = sanitizeNode(value.nodeData, ids, 0, { nodes: 0 });
  if (!nodeData) return null;

  const data: MindElixirData = { nodeData };
  const direction = value.direction;
  if (direction === 0 || direction === 1 || direction === 2 || direction === 3)
    data.direction = direction;
  if (typeof value.compact === "boolean") data.compact = value.compact;

  if (isRecord(value.theme)) {
    const palette = Array.isArray(value.theme.palette)
      ? value.theme.palette
          .slice(0, 20)
          .map(color)
          .filter((entry): entry is string => !!entry)
      : [];
    const cssVar: Record<string, string> = {};
    if (isRecord(value.theme.cssVar)) {
      for (const [name, entry] of Object.entries(value.theme.cssVar)) {
        const variable = text(entry, 64);
        if (THEME_VARS.has(name) && variable && CSS_VALUE.test(variable))
          cssVar[name] = variable;
      }
    }
    data.theme = {
      name: text(value.theme.name, 60) ?? "Theme",
      ...(value.theme.type === "dark" || value.theme.type === "light"
        ? { type: value.theme.type }
        : {}),
      palette,
      cssVar,
    };
  }

  if (Array.isArray(value.arrows)) {
    const arrows = value.arrows
      .filter(isRecord)
      .filter((arrow) => ids.has(String(arrow.from)) && ids.has(String(arrow.to)))
      .slice(0, 500)
      .map((arrow) => {
        const style = sanitizeStyle(arrow.style);
        return {
          id: text(arrow.id, 64) || generateUUID(),
          from: String(arrow.from),
          to: String(arrow.to),
          label: text(arrow.label, 500) ?? "",
          ...(style ? { style } : {}),
        } as MapArrow;
      });
    if (arrows.length) data.arrows = arrows;
  }

  if (Array.isArray(value.summaries)) {
    const summaries = value.summaries
      .filter(isRecord)
      .filter((summary) => ids.has(String(summary.parent)))
      .slice(0, 500)
      .map((summary) => {
        const start = Number(summary.start);
        const end = Number(summary.end);
        const style = sanitizeStyle(summary.style);
        return {
          id: text(summary.id, 64) || generateUUID(),
          label: text(summary.label, 500) ?? "",
          parent: String(summary.parent),
          start: Number.isFinite(start) ? start : 0,
          end: Number.isFinite(end) ? end : 0,
          ...(style ? { style } : {}),
        } as MapSummary;
      });
    if (summaries.length) data.summaries = summaries;
  }

  return data;
}

function encode(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function decode(data: string) {
  const binary = atob(data);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function newMindMap(topic: string): MindElixirData {
  return { nodeData: { id: generateUUID(), topic, children: [] } };
}

/** The map a saved picture holds, or `null` when it holds none. */
export function mindMapFromSvg(svg: string): MindElixirData | null {
  const embedded = METADATA.exec(svg)?.[1];
  if (!embedded) return null;
  try {
    return sanitizeMindMap(JSON.parse(decode(embedded)));
  } catch {
    return null;
  }
}

/** The picture of a map, with the map itself in it. */
export function embedMindMap(svg: string, data: MindElixirData): string {
  const metadata = `<metadata id="docmost-mindmap">${encode(
    JSON.stringify(data),
  )}</metadata>`;
  if (!/<\/svg>\s*$/.test(svg)) throw new Error("Not an SVG picture");
  return svg.replace(/<\/svg>\s*$/, `${metadata}</svg>`);
}
