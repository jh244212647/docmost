import type {
  BaseProperty,
  BasePropertyType,
  FormConfig,
} from "@/features/bases/types";
import { parseDate, parseNumber } from "@/features/bases/utils/format";
import { isEmptyValue } from "@/features/bases/utils/view-engine";

/** The field types a form can ask for; the others need a member or a record. */
export const FORM_FIELD_TYPES: BasePropertyType[] = [
  "text",
  "longText",
  "number",
  "checkbox",
  "select",
  "multiSelect",
  "date",
  "url",
  "email",
];

export function isFormField(property: BaseProperty): boolean {
  return FORM_FIELD_TYPES.includes(property.type);
}

export interface FormField {
  id: string;
  name: string;
  type: BasePropertyType;
  typeOptions: Record<string, any> | null;
  required: boolean;
}

/** A field is shown unless the form hides it. */
export function isFieldShown(
  config: FormConfig | undefined,
  propertyId: string,
): boolean {
  return config?.fields?.[propertyId]?.visible !== false;
}

/** The fields a form asks for, in the order of the table's fields. */
export function formFields(
  properties: BaseProperty[],
  config: FormConfig | undefined,
): FormField[] {
  return properties
    .filter(isFormField)
    .filter((property) => isFieldShown(config, property.id))
    .map((property) => ({
      id: property.id,
      name: property.name,
      type: property.type,
      typeOptions: property.typeOptions,
      required: config?.fields?.[property.id]?.required === true,
    }));
}

/** What an answer means for its field; an empty answer is left out. */
export function formAnswer(
  field: FormField,
  value: unknown,
): unknown | undefined {
  if (isEmptyValue(value)) return undefined;
  switch (field.type) {
    case "number":
      return parseNumber(String(value)) ?? undefined;
    case "date": {
      const text = String(value);
      return parseDate(text) ?? undefined;
    }
    case "checkbox":
      return value === true;
    case "multiSelect":
      return Array.isArray(value) ? value : [value];
    default:
      return typeof value === "string" ? value.trim() : value;
  }
}

/** The cells a form's answers are sent as. */
export function formCells(
  fields: FormField[],
  answers: Record<string, unknown>,
): Record<string, unknown> {
  const cells: Record<string, unknown> = {};
  for (const field of fields) {
    const value = formAnswer(field, answers[field.id]);
    if (value !== undefined) cells[field.id] = value;
  }
  return cells;
}
