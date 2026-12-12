export const CALLOUT_TYPES = [
  'default',
  'info',
  'note',
  'success',
  'warning',
  'danger',
] as const;

export type CalloutType = (typeof CALLOUT_TYPES)[number];

export function getValidCalloutType(value: string): string {
  if (value) {
    return CALLOUT_TYPES.some((type) => type === value) ? value : 'info';
  }
}

export interface CalloutColors {
  backgroundColor?: string | null;
  borderColor?: string | null;
  textColor?: string | null;
}

// Accepts hex, rgb()/rgba(), hsl()/hsla() and plain colour keywords only, so a
// stored value can never smuggle anything else into a style attribute.
const COLOR_PATTERN =
  /^(#(?:[0-9a-f]{3,8})|rgba?\(\s*[\d.%\s,/]+\)|hsla?\(\s*[\d.%\s,/]+\)|[a-z]+)$/i;

export function sanitizeCalloutColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && COLOR_PATTERN.test(trimmed) ? trimmed : null;
}

function parseRgb(color: string): [number, number, number] | null {
  const hex = color.match(/^#([0-9a-f]{3,8})$/i)?.[1];
  if (hex) {
    const full =
      hex.length === 3 || hex.length === 4
        ? hex
            .slice(0, 3)
            .split('')
            .map((c) => c + c)
            .join('')
        : hex.slice(0, 6);
    return [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
    ];
  }

  const rgb = color.match(/^rgba?\(([^)]+)\)$/i)?.[1];
  if (rgb) {
    const parts = rgb
      .split(/[\s,/]+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((part) =>
        part.endsWith('%')
          ? (parseFloat(part) / 100) * 255
          : parseFloat(part),
      );
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      return [parts[0], parts[1], parts[2]];
    }
  }

  return null;
}

/**
 * Picks black or white text for a custom fill, so a light block stays readable
 * in dark mode and the other way round. Returns null for colours we can't
 * measure, which leaves the theme's text colour in place.
 */
export function getReadableTextColor(background: string | null): string | null {
  const sanitized = sanitizeCalloutColor(background);
  if (!sanitized) return null;
  const rgb = parseRgb(sanitized);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((c) => {
    const channel = c / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4 ? '#1f2329' : '#f5f6f7';
}

/** Inline style for the static HTML form (exports, copy/paste). */
export function getCalloutStyle(colors: CalloutColors): string | null {
  const backgroundColor = sanitizeCalloutColor(colors.backgroundColor);
  const borderColor = sanitizeCalloutColor(colors.borderColor);
  const textColor =
    sanitizeCalloutColor(colors.textColor) ??
    (backgroundColor ? getReadableTextColor(backgroundColor) : null);

  const declarations = [
    backgroundColor && `background-color: ${backgroundColor}`,
    borderColor && `border: 1px solid ${borderColor}`,
    textColor && `color: ${textColor}`,
  ].filter(Boolean);

  return declarations.length ? declarations.join('; ') : null;
}
