import type { BaseChoice } from "@/features/bases/types";

/**
 * The colours a select option can take: ten families in five shades each,
 * with the empty shade as the family's base colour (`blue`, `blueBright`,
 * `blueLight1`, `blueLight2`, `blueDark1`).
 */
export type ChoiceFamily =
  | "gray"
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "teal"
  | "blue"
  | "purple"
  | "pink"
  | "cyan";

export type ChoiceShade = "Light2" | "Light1" | "Bright" | "" | "Dark1";

export interface ChoicePalette {
  bg: string;
  text: string;
}

export const CHOICE_FAMILIES: ChoiceFamily[] = [
  "gray",
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "purple",
  "pink",
  "cyan",
];

/** Lightest to darkest. */
export const CHOICE_SHADES: ChoiceShade[] = [
  "Light2",
  "Light1",
  "Bright",
  "",
  "Dark1",
];

type ShadeMap = Record<ChoiceShade, string>;

const LIGHT: Record<ChoiceFamily, ShadeMap> = {
  gray: {
    Light2: "rgb(242 243 245)",
    Light1: "rgb(229 230 235)",
    Bright: "rgb(201 205 212)",
    "": "rgb(134 144 156)",
    Dark1: "rgb(78 89 105)",
  },
  red: {
    Light2: "rgb(254 227 226)",
    Light1: "rgb(253 198 196)",
    Bright: "rgb(255 117 112)",
    "": "rgb(226 46 40)",
    Dark1: "rgb(161 28 23)",
  },
  orange: {
    Light2: "rgb(254 231 205)",
    Light1: "rgb(254 196 139)",
    Bright: "rgb(255 129 26)",
    "": "rgb(194 87 5)",
    Dark1: "rgb(133 58 5)",
  },
  yellow: {
    Light2: "rgb(250 237 194)",
    Light1: "rgb(252 223 126)",
    Bright: "rgb(255 198 10)",
    "": "rgb(173 122 3)",
    Dark1: "rgb(111 74 1)",
  },
  green: {
    Light2: "rgb(208 245 206)",
    Light1: "rgb(149 229 153)",
    Bright: "rgb(53 189 75)",
    "": "rgb(37 136 50)",
    Dark1: "rgb(11 96 23)",
  },
  teal: {
    Light2: "rgb(196 242 236)",
    Light1: "rgb(111 232 216)",
    Bright: "rgb(43 190 171)",
    "": "rgb(7 133 117)",
    Dark1: "rgb(4 93 81)",
  },
  blue: {
    Light2: "rgb(224 233 255)",
    Light1: "rgb(194 212 255)",
    Bright: "rgb(122 162 255)",
    "": "rgb(51 109 244)",
    Dark1: "rgb(4 66 210)",
  },
  purple: {
    Light2: "rgb(239 230 254)",
    Light1: "rgb(220 201 253)",
    Bright: "rgb(183 145 250)",
    "": "rgb(141 85 237)",
    Dark1: "rgb(97 31 214)",
  },
  pink: {
    Light2: "rgb(254 226 242)",
    Light1: "rgb(248 196 225)",
    Bright: "rgb(235 120 184)",
    "": "rgb(204 57 140)",
    Dark1: "rgb(157 21 98)",
  },
  cyan: {
    Light2: "rgb(202 239 252)",
    Light1: "rgb(151 220 252)",
    Bright: "rgb(37 176 231)",
    "": "rgb(4 127 176)",
    Dark1: "rgb(1 88 122)",
  },
};

const DARK: Record<ChoiceFamily, ShadeMap> = {
  gray: {
    Light2: "rgb(50 53 58)",
    Light1: "rgb(77 82 89)",
    Bright: "rgb(94 101 110)",
    "": "rgb(112 120 130)",
    Dark1: "rgb(134 144 156)",
  },
  red: {
    Light2: "rgb(72 29 30)",
    Light1: "rgb(121 35 33)",
    Bright: "rgb(153 38 35)",
    "": "rgb(186 42 37)",
    Dark1: "rgb(226 46 40)",
  },
  orange: {
    Light2: "rgb(65 39 22)",
    Light1: "rgb(106 54 16)",
    Bright: "rgb(133 64 13)",
    "": "rgb(160 74 9)",
    Dark1: "rgb(194 87 5)",
  },
  yellow: {
    Light2: "rgb(60 48 21)",
    Light1: "rgb(96 71 15)",
    Bright: "rgb(119 87 12)",
    "": "rgb(143 102 8)",
    Dark1: "rgb(173 122 3)",
  },
  green: {
    Light2: "rgb(27 51 33)",
    Light1: "rgb(30 78 38)",
    Bright: "rgb(32 96 42)",
    "": "rgb(34 114 45)",
    Dark1: "rgb(37 136 50)",
  },
  teal: {
    Light2: "rgb(20 50 49)",
    Light1: "rgb(16 76 70)",
    Bright: "rgb(13 94 85)",
    "": "rgb(10 111 99)",
    Dark1: "rgb(7 133 117)",
  },
  blue: {
    Light2: "rgb(30 44 79)",
    Light1: "rgb(37 65 131)",
    Bright: "rgb(41 78 166)",
    "": "rgb(46 92 201)",
    Dark1: "rgb(51 109 244)",
  },
  purple: {
    Light2: "rgb(52 39 77)",
    Light1: "rgb(80 53 128)",
    Bright: "rgb(99 63 161)",
    "": "rgb(118 73 195)",
    Dark1: "rgb(141 85 237)",
  },
  pink: {
    Light2: "rgb(67 32 54)",
    Light1: "rgb(110 40 81)",
    Bright: "rgb(139 45 99)",
    "": "rgb(168 50 117)",
    Dark1: "rgb(204 57 140)",
  },
  cyan: {
    Light2: "rgb(19 49 63)",
    Light1: "rgb(14 73 99)",
    Bright: "rgb(11 90 122)",
    "": "rgb(8 106 146)",
    Dark1: "rgb(4 127 176)",
  },
};

/** Every colour name, family by family, lightest shade first. */
export const CHOICE_COLOR_NAMES: string[] = CHOICE_FAMILIES.flatMap((family) =>
  CHOICE_SHADES.map((shade) => `${family}${shade}`),
);

export function choiceColor(family: ChoiceFamily, shade: ChoiceShade = ""): string {
  return `${family}${shade}`;
}

export function parseChoiceColor(color: string | undefined): {
  family: ChoiceFamily;
  shade: ChoiceShade;
} {
  const name = color ?? "";
  for (const family of CHOICE_FAMILIES) {
    if (name === family) return { family, shade: "" };
    for (const shade of CHOICE_SHADES) {
      if (shade && name === `${family}${shade}`) return { family, shade };
    }
  }
  // A colour from before the shades existed, or one that is not known.
  return { family: "gray", shade: "Light2" };
}

/** The solid colour of an option: what a swatch, a dot or a bar is painted with. */
export function getChoiceSolid(color: string | undefined, dark: boolean): string {
  const { family, shade } = parseChoiceColor(color);
  return (dark ? DARK : LIGHT)[family][shade];
}

function parseRgb(value: string): [number, number, number] | null {
  const match = value.match(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** `a` at `amount` over `b`, both `rgb(r g b)`. */
function mix(a: string, b: string, amount: number): string {
  const pa = parseRgb(a);
  const pb = parseRgb(b);
  if (!pa || !pb) return a;
  const channel = (i: number) => Math.round(pa[i] * amount + pb[i] * (1 - amount));
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
}

/**
 * A very light wash of an option's colour, for the background behind a
 * stack of cards. The grey family is mixed further, as its tint is pale.
 */
export function getChoiceWash(color: string | undefined, dark: boolean): string {
  const { family } = parseChoiceColor(color);
  if (dark) return mix(DARK[family]["Light1"], "rgb(19 20 22)", 0.4);
  return mix(LIGHT[family]["Light1"], "rgb(255 255 255)", family === "gray" ? 0.3 : 0.15);
}

/**
 * The text that reads on an option's solid colour: dark on the two lightest
 * shades, white on the deeper ones.
 */
export function getChoiceSolidText(
  color: string | undefined,
  dark: boolean,
): string {
  const { shade } = parseChoiceColor(color);
  const light = shade === "Light2" || shade === "Light1";
  if (dark) return light ? "#e8eaed" : "#ffffff";
  return light ? "#1f2329" : "#ffffff";
}

/**
 * A chip's colours: the option's own colour behind text that reads on it.
 */
export function getChoicePalette(
  color: string | undefined,
  dark: boolean,
): ChoicePalette {
  return {
    bg: getChoiceSolid(color, dark),
    text: getChoiceSolidText(color, dark),
  };
}

export function getChoices(
  typeOptions: Record<string, any> | null | undefined,
): BaseChoice[] {
  const choices = typeOptions?.choices;
  if (!Array.isArray(choices)) return [];
  return choices.filter(
    (choice): choice is BaseChoice =>
      choice && typeof choice.id === "string" && typeof choice.name === "string",
  );
}

/** The families a new option takes in turn, so a list does not look uniform. */
const NEW_CHOICE_FAMILIES: ChoiceFamily[] = [
  "blue",
  "green",
  "purple",
  "orange",
  "pink",
  "cyan",
  "yellow",
  "teal",
  "red",
  "gray",
];

export function nextChoiceColor(existing: BaseChoice[]): string {
  const counts = new Map<ChoiceFamily, number>();
  for (const choice of existing) {
    const { family } = parseChoiceColor(choice.color);
    counts.set(family, (counts.get(family) ?? 0) + 1);
  }
  let best: ChoiceFamily = NEW_CHOICE_FAMILIES[0];
  let bestCount = Infinity;
  for (const family of NEW_CHOICE_FAMILIES) {
    const count = counts.get(family) ?? 0;
    if (count < bestCount) {
      best = family;
      bestCount = count;
    }
  }
  return best;
}
