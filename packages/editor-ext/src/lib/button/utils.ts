export type DocButtonAction = "link" | "copy";
export type DocButtonTone = "light" | "solid";
export type DocButtonAlign = "left" | "center" | "right";
export type DocButtonHue =
  | "red"
  | "orange"
  | "green"
  | "cyan"
  | "blue"
  | "magenta"
  | "purple"
  | "gray";

/** Kept so that buttons made before colours existed still render. */
export type DocButtonVariant = "primary" | "secondary";

export interface DocButtonAttributes {
  /** The label shown on the button. */
  text: string;
  /** Where a link button leads. Empty means the button is not linked yet. */
  href: string;
  /** What a click does: open a link, or copy the page. */
  action: DocButtonAction;
  color: DocButtonHue;
  tone: DocButtonTone;
  align: DocButtonAlign;
}

export interface DocButtonColor {
  id: DocButtonHue;
  /** Translation key of the colour name. */
  label: string;
  /** Pale fill, used by the light tone. */
  tint: string;
  /** Full colour, used by the solid tone and by the text of the light tone. */
  solid: string;
}

/** The two rows of swatches offered for a button. */
export const DOC_BUTTON_COLORS: DocButtonColor[] = [
  { id: "red", label: "Red", tint: "#fee2e1", solid: "#f76964" },
  { id: "orange", label: "Orange", tint: "#feead2", solid: "#ffa53d" },
  { id: "green", label: "Green", tint: "#d9f5d5", solid: "#63d256" },
  { id: "cyan", label: "Cyan", tint: "#d9f3fd", solid: "#16c0ff" },
  { id: "blue", label: "Blue", tint: "#e1eaff", solid: "#3370ff" },
  { id: "magenta", label: "Magenta", tint: "#fdddef", solid: "#f14ba9" },
  { id: "purple", label: "Purple", tint: "#ece2fe", solid: "#935af6" },
  { id: "gray", label: "Gray", tint: "#eff0f1", solid: "#2b2f36" },
];

const SAFE_SCHEME = /^(https?:|mailto:|tel:)/i;
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const DARK_TEXT = "#1f2329";

/**
 * Keeps only links a reader can safely follow: http(s), mailto, tel, and
 * site-relative or in-page targets. Anything that declares another scheme
 * (javascript:, data:, file:, vbscript: …) is dropped.
 */
export function sanitizeButtonHref(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) return trimmed;
  return SAFE_SCHEME.test(trimmed) ? trimmed : "";
}

/**
 * What a person types into the link field, turned into a usable link: a bare
 * host such as "example.com" becomes https://example.com. Returns "" when the
 * value cannot be made safe.
 */
export function normalizeButtonHref(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) return trimmed;
  if (!HAS_SCHEME.test(trimmed)) return `https://${trimmed}`;
  return sanitizeButtonHref(trimmed);
}

export function getValidButtonAction(value: unknown): DocButtonAction {
  return value === "copy" ? "copy" : "link";
}

export function getValidButtonTone(value: unknown): DocButtonTone {
  return value === "solid" ? "solid" : "light";
}

export function getValidButtonAlign(value: unknown): DocButtonAlign {
  return value === "center" || value === "right" ? value : "left";
}

export function getValidButtonHue(value: unknown): DocButtonHue {
  const found = DOC_BUTTON_COLORS.find((color) => color.id === value);
  return found ? found.id : "blue";
}

export function getDocButtonColor(value: unknown): DocButtonColor {
  return (
    DOC_BUTTON_COLORS.find((color) => color.id === value) ??
    DOC_BUTTON_COLORS.find((color) => color.id === "blue")!
  );
}

/**
 * The colour and tone to draw with. Buttons made before colours existed only
 * carry a variant: a primary one was a solid blue button, a secondary one a
 * neutral button, which the pale grey comes closest to.
 */
export function resolveDocButtonColors(attrs: {
  color?: unknown;
  tone?: unknown;
  variant?: unknown;
}): { color: DocButtonColor; tone: DocButtonTone } {
  if (attrs.variant === "primary") {
    return { color: getDocButtonColor("blue"), tone: "solid" };
  }
  if (attrs.variant === "secondary") {
    return { color: getDocButtonColor("gray"), tone: "light" };
  }
  return {
    color: getDocButtonColor(attrs.color),
    tone: getValidButtonTone(attrs.tone),
  };
}

export interface DocButtonStyle {
  backgroundColor: string;
  color: string;
}

/** Fill and text colour on a light page. */
export function getDocButtonStyle(
  color: DocButtonColor,
  tone: DocButtonTone,
): DocButtonStyle {
  if (tone === "solid") {
    return {
      backgroundColor: color.solid,
      color: contrast("#ffffff", color.solid) >= 2.9 ? "#ffffff" : DARK_TEXT,
    };
  }
  return {
    backgroundColor: color.tint,
    color: readableOn(color.tint, color.solid),
  };
}

/** Fill and text colour on a dark page. */
export function getDocButtonDarkStyle(
  color: DocButtonColor,
  tone: DocButtonTone,
): DocButtonStyle {
  if (tone === "solid") return getDocButtonStyle(color, tone);
  const [r, g, b] = hexToRgb(color.solid);
  return { backgroundColor: `rgba(${r}, ${g}, ${b}, 0.28)`, color: color.tint };
}

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(rgb: Rgb): number {
  return (
    0.2126 * channel(rgb[0]) +
    0.7152 * channel(rgb[1]) +
    0.0722 * channel(rgb[2])
  );
}

function contrast(a: string, b: string): number {
  const la = luminance(hexToRgb(a));
  const lb = luminance(hexToRgb(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * The full colour as text on its own pale fill, darkened until it is readable
 * there: a pale orange fill with orange text would otherwise be barely
 * visible.
 */
function readableOn(background: string, base: string): string {
  let rgb = hexToRgb(base);
  for (let step = 0; step < 20 && contrast(toHex(rgb), background) < 3.5; step++) {
    rgb = rgb.map((v) => Math.round(v * 0.9)) as Rgb;
  }
  return toHex(rgb);
}
