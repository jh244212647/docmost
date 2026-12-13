import { BadRequestException } from '@nestjs/common';
import { generateBaseChoiceId } from '../../common/helpers/nanoid.utils';

/**
 * The community multi-dimensional table ("Bases"). A base is a page
 * (`pages.is_base`) whose columns, records and views live in `base_properties`,
 * `base_rows` and `base_views`.
 */

export const BasePropertyType = {
  Text: 'text',
  LongText: 'longText',
  Number: 'number',
  Checkbox: 'checkbox',
  Select: 'select',
  MultiSelect: 'multiSelect',
  Date: 'date',
  Url: 'url',
  Email: 'email',
  Person: 'person',
  Relation: 'relation',
  Formula: 'formula',
  CreatedTime: 'createdTime',
  UpdatedTime: 'updatedTime',
  CreatedBy: 'createdBy',
  UpdatedBy: 'updatedBy',
} as const;

export type BasePropertyType =
  (typeof BasePropertyType)[keyof typeof BasePropertyType];

export const BASE_PROPERTY_TYPES = Object.values(
  BasePropertyType,
) as BasePropertyType[];

export const BaseViewType = {
  Table: 'table',
  Kanban: 'kanban',
  Gallery: 'gallery',
  Calendar: 'calendar',
  Gantt: 'gantt',
  Form: 'form',
  Dashboard: 'dashboard',
} as const;

export type BaseViewType = (typeof BaseViewType)[keyof typeof BaseViewType];

export const BASE_VIEW_TYPES = Object.values(BaseViewType) as BaseViewType[];

/** The colour families a select choice can take. */
export const BASE_CHOICE_FAMILIES = [
  'gray',
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'cyan',
] as const;

/** The shades of a family, lightest to darkest; the empty one is the base. */
export const BASE_CHOICE_SHADES = [
  'Light2',
  'Light1',
  'Bright',
  '',
  'Dark1',
] as const;

/**
 * Names of the swatches a select choice can take: ten families in five
 * shades each (`blue`, `blueBright`, `blueLight1`, …). `brown` is kept for
 * choices made before the families had shades.
 */
export const BASE_CHOICE_COLORS: readonly string[] = [
  ...BASE_CHOICE_FAMILIES.flatMap((family) =>
    BASE_CHOICE_SHADES.map((shade) => `${family}${shade}`),
  ),
  'brown',
];

export const MAX_TEXT_LENGTH = 20_000;
export const MAX_CHOICES = 200;
export const MAX_NAME_LENGTH = 100;
export const MAX_FORMULA_LENGTH = 2_000;
export const MAX_PERSONS = 50;
export const MAX_LINKS = 100;

/**
 * Fields the server fills in itself. A client can create, rename and delete
 * them, but whatever it sends as their value is ignored.
 */
export const READ_ONLY_PROPERTY_TYPES: readonly string[] = [
  BasePropertyType.Formula,
  BasePropertyType.CreatedTime,
  BasePropertyType.UpdatedTime,
  BasePropertyType.CreatedBy,
  BasePropertyType.UpdatedBy,
];

export function isReadOnlyPropertyType(type: string): boolean {
  return READ_ONLY_PROPERTY_TYPES.includes(type);
}

/** The types a form can ask for; the others need a signed-in user or a record to point at. */
export const PUBLIC_FORM_TYPES: readonly string[] = [
  BasePropertyType.Text,
  BasePropertyType.LongText,
  BasePropertyType.Number,
  BasePropertyType.Checkbox,
  BasePropertyType.Select,
  BasePropertyType.MultiSelect,
  BasePropertyType.Date,
  BasePropertyType.Url,
  BasePropertyType.Email,
];

export interface BaseChoice {
  id: string;
  name: string;
  color: string;
}

export type BaseTypeOptions = Record<string, unknown>;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asText = (value: unknown, max = MAX_NAME_LENGTH): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const asIdList = (value: unknown, max: number): string[] => {
  const list = Array.isArray(value) ? value : [value];
  const ids = list
    .filter((item): item is string => typeof item === 'string' && !!item.trim())
    .map((item) => item.trim());
  return Array.from(new Set(ids)).slice(0, max);
};

export function getChoices(
  property: { type: string; typeOptions: unknown } | undefined,
): BaseChoice[] {
  if (!property || !isPlainObject(property.typeOptions)) return [];
  const choices = property.typeOptions.choices;
  if (!Array.isArray(choices)) return [];
  return choices.filter(
    (choice): choice is BaseChoice =>
      isPlainObject(choice) && typeof choice.id === 'string',
  );
}

/** Normalizes a field's options for its type; throws on what cannot be kept. */
export function sanitizeTypeOptions(
  type: string,
  options: unknown,
): BaseTypeOptions | null {
  if (options === null || options === undefined) {
    return type === BasePropertyType.Select ||
      type === BasePropertyType.MultiSelect
      ? { choices: [] }
      : type === BasePropertyType.Relation
        ? {}
        : type === BasePropertyType.Formula
          ? { expression: '', resultType: 'text' }
          : type === BasePropertyType.CreatedTime ||
              BasePropertyType.UpdatedTime
            ? { includeTime: false }
            : null;
  }
  if (!isPlainObject(options)) {
    throw new BadRequestException('Invalid field options');
  }

  switch (type) {
    case BasePropertyType.Select:
    case BasePropertyType.MultiSelect: {
      const raw = Array.isArray(options.choices) ? options.choices : [];
      if (raw.length > MAX_CHOICES) {
        throw new BadRequestException('Too many choices');
      }
      const seen = new Set<string>();
      const choices: BaseChoice[] = [];
      for (const item of raw) {
        if (!isPlainObject(item)) continue;
        const id = asText(item.id, 40) || generateBaseChoiceId();
        const name = asText(item.name);
        if (!name || seen.has(id)) continue;
        seen.add(id);
        choices.push({
          id,
          name,
          color: (BASE_CHOICE_COLORS as readonly string[]).includes(
            item.color as string,
          )
            ? (item.color as string)
            : 'gray',
        });
      }
      return { choices };
    }
    case BasePropertyType.Number: {
      const precision = Number(options.precision);
      const format = ['number', 'currency', 'percent'].includes(
        options.format as string,
      )
        ? (options.format as string)
        : 'number';
      return {
        precision: Number.isInteger(precision) && precision >= 0 && precision <= 8 ? precision : 0,
        format,
        ...(format === 'currency'
          ? { currencySymbol: asText(options.currencySymbol, 8) || '¥' }
          : {}),
      };
    }
    case BasePropertyType.Date: {
      return { includeTime: options.includeTime === true };
    }
    case BasePropertyType.Person: {
      return { multiple: options.multiple === true };
    }
    case BasePropertyType.Relation: {
      // The target and the direction are fixed when the field is made; the
      // service checks the ids and adds what only it can add.
      const baseId = asText(options.baseId, 64);
      const relationId = asText(options.relationId, 64);
      if (!baseId || !relationId) {
        throw new BadRequestException('A relation needs a target base');
      }
      const result: BaseTypeOptions = {
        relationId,
        baseId,
        multiple: options.multiple !== false,
        twoWay: options.twoWay === true,
      };
      const mirrorOf = asText(options.mirrorOf, 64);
      const mirrorPropertyId = asText(options.mirrorPropertyId, 64);
      if (mirrorOf) result.mirrorOf = mirrorOf;
      if (mirrorPropertyId) result.mirrorPropertyId = mirrorPropertyId;
      return result;
    }
    case BasePropertyType.Formula: {
      const expression =
        typeof options.expression === 'string'
          ? options.expression.slice(0, MAX_FORMULA_LENGTH)
          : '';
      const resultType = ['text', 'number', 'checkbox', 'date'].includes(
        options.resultType as string,
      )
        ? (options.resultType as string)
        : 'text';
      const precision = Number(options.precision);
      return {
        expression,
        resultType,
        precision:
          Number.isInteger(precision) && precision >= 0 && precision <= 8
            ? precision
            : 0,
      };
    }
    case BasePropertyType.CreatedTime:
    case BasePropertyType.UpdatedTime: {
      return { includeTime: options.includeTime === true };
    }
    default:
      return null;
  }
}

/**
 * The value a cell stores for a property, or `undefined` when the cell is
 * empty and its key should go. Values that do not fit the field are dropped
 * rather than rejected: a paste or a field type change should not fail the
 * whole edit.
 */
export function normalizeCellValue(
  property: { type: string; typeOptions: unknown },
  value: unknown,
): unknown | undefined {
  if (value === null || value === undefined || value === '') return undefined;

  switch (property.type) {
    case BasePropertyType.Text:
    case BasePropertyType.LongText:
    case BasePropertyType.Url:
    case BasePropertyType.Email: {
      const text = typeof value === 'string' ? value : String(value);
      return text.slice(0, MAX_TEXT_LENGTH) || undefined;
    }
    case BasePropertyType.Number: {
      const num =
        typeof value === 'number'
          ? value
          : Number(typeof value === 'string' ? value.trim() : value);
      return Number.isFinite(num) ? num : undefined;
    }
    case BasePropertyType.Checkbox:
      return value === true || value === 'true' || value === 1 || value === '1';
    case BasePropertyType.Select: {
      const choices = getChoices(property);
      const key = typeof value === 'string' ? value : String(value);
      return choices.find((choice) => choice.id === key || choice.name === key)
        ?.id;
    }
    case BasePropertyType.MultiSelect: {
      const choices = getChoices(property);
      const list = Array.isArray(value) ? value : [value];
      const ids = list
        .map((item) => {
          const key = typeof item === 'string' ? item : String(item);
          return choices.find(
            (choice) => choice.id === key || choice.name === key,
          )?.id;
        })
        .filter((id): id is string => !!id);
      return ids.length ? Array.from(new Set(ids)) : undefined;
    }
    case BasePropertyType.Date: {
      if (typeof value !== 'string' && typeof value !== 'number') {
        return undefined;
      }
      if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return value;
      }
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
    }
    case BasePropertyType.Person: {
      // Whether they exist is for the service to say, with the users table.
      const ids = asIdList(value, MAX_PERSONS);
      return ids.length ? ids : undefined;
    }
    case BasePropertyType.Relation: {
      // The links themselves are kept by the service, with `base_row_links`.
      const ids = asIdList(value, MAX_LINKS);
      return ids.length ? ids : undefined;
    }
    default:
      // A type this server does not know yet keeps whatever it was given.
      return value;
  }
}

/**
 * Turns a patch into what the row's `cells` should become: `null` for a key
 * that is cleared, the stored value otherwise. Keys that are not fields of
 * the base are dropped.
 */
export function sanitizeCells(
  properties: ReadonlyArray<{ id: string; type: string; typeOptions: unknown }>,
  cells: unknown,
): Record<string, unknown | null> {
  const patches: Record<string, unknown | null> = {};
  if (!isPlainObject(cells)) return patches;

  const byId = new Map(properties.map((property) => [property.id, property]));
  for (const [key, value] of Object.entries(cells)) {
    const property = byId.get(key);
    if (!property || isReadOnlyPropertyType(property.type)) continue;
    const normalized = normalizeCellValue(property, value);
    patches[key] = normalized === undefined ? null : normalized;
  }
  return patches;
}

/** The name a base's first view gets, by the type it shows. */
export function defaultViewName(type: string, zh: boolean): string {
  const names: Record<string, [string, string]> = {
    table: ['表格视图', 'Grid'],
    kanban: ['看板视图', 'Kanban'],
    gallery: ['画册视图', 'Gallery'],
    calendar: ['日历视图', 'Calendar'],
    gantt: ['甘特视图', 'Gantt'],
    form: ['表单视图', 'Form'],
    dashboard: ['仪表盘', 'Dashboard'],
  };
  const pair = names[type] ?? names[BaseViewType.Table];
  return zh ? pair[0] : pair[1];
}

/** A name that is not taken yet: 文本, 文本 2, 文本 3 … */
export function uniqueName(base: string, taken: string[]): string {
  const lower = new Set(taken.map((name) => name.toLowerCase()));
  if (!lower.has(base.toLowerCase())) return base;
  for (let i = 2; i < 1000; i += 1) {
    const candidate = `${base} ${i}`;
    if (!lower.has(candidate.toLowerCase())) return candidate;
  }
  return `${base} ${Date.now()}`;
}

export function normalizeName(name: unknown, fallback?: string): string {
  const text = asText(name);
  if (text) return text;
  if (fallback) return fallback;
  throw new BadRequestException('Name is required');
}
