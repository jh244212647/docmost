import { useState } from "react";
import {
  Button,
  Checkbox,
  MultiSelect,
  Select,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import { IconCircleCheck } from "@tabler/icons-react";
import { getApiErrorMessage } from "@/lib/api-error";
import { getChoices } from "@/features/bases/utils/colors";
import {
  formCells,
  type FormField,
} from "@/features/bases/utils/form";
import { isEmptyValue } from "@/features/bases/utils/view-engine";
import classes from "@/features/bases/styles/views.module.css";

export interface FormShape {
  title: string;
  description: string;
  submitText: string;
  successMessage: string;
  fields: FormField[];
}

function FieldInput({
  field,
  value,
  onChange,
  error,
}: {
  field: FormField;
  value: unknown;
  onChange: (next: unknown) => void;
  error?: string;
}) {
  const { t } = useTranslation();
  const id = `form-field-${field.id}`;
  const shared = { id, error, size: "sm" as const };

  switch (field.type) {
    case "longText":
      return (
        <Textarea
          {...shared}
          autosize
          minRows={3}
          maxRows={10}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      );
    case "number":
      return (
        <TextInput
          {...shared}
          inputMode="decimal"
          value={value === undefined || value === null ? "" : String(value)}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      );
    case "checkbox":
      return (
        <Checkbox
          id={id}
          size="sm"
          checked={value === true}
          onChange={(event) => onChange(event.currentTarget.checked)}
        />
      );
    case "select":
      return (
        <Select
          {...shared}
          data={getChoices(field.typeOptions).map((choice) => ({
            value: choice.id,
            label: choice.name,
          }))}
          value={typeof value === "string" ? value : null}
          placeholder={t("Choose an option")}
          onChange={onChange}
          clearable
          searchable
        />
      );
    case "multiSelect":
      return (
        <MultiSelect
          {...shared}
          data={getChoices(field.typeOptions).map((choice) => ({
            value: choice.id,
            label: choice.name,
          }))}
          value={Array.isArray(value) ? (value as string[]) : []}
          placeholder={t("Choose options")}
          onChange={onChange}
          clearable
          searchable
        />
      );
    case "date": {
      const includeTime = field.typeOptions?.includeTime === true;
      return (
        <TextInput
          {...shared}
          type={includeTime ? "datetime-local" : "date"}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      );
    }
    case "url":
    case "email":
      return (
        <TextInput
          {...shared}
          type={field.type}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      );
    default:
      return (
        <TextInput
          {...shared}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      );
  }
}

/**
 * A form as the person filling it in sees it. It is the same in the base,
 * where it adds a record, and on the public page of a shared form.
 */
export default function FormBody({
  form,
  onSubmit,
}: {
  form: FormShape;
  onSubmit: (cells: Record<string, unknown>) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const answer = (id: string, value: unknown) => {
    setAnswers((current) => ({ ...current, [id]: value }));
    setErrors((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const missing = form.fields.filter(
      (field) => field.required && isEmptyValue(answers[field.id]),
    );
    if (missing.length) {
      setErrors(
        Object.fromEntries(
          missing.map((field) => [field.id, t("This field is required")]),
        ),
      );
      return;
    }
    setSubmitting(true);
    setFailed(null);
    try {
      await onSubmit(formCells(form.fields, answers));
      setDone(true);
    } catch (err) {
      setFailed(getApiErrorMessage(err, t("Failed to submit")));
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className={classes.formDone}>
        <IconCircleCheck size={36} stroke={1.5} />
        <Text size="lg" fw={500}>
          {form.successMessage}
        </Text>
        <Button
          variant="subtle"
          color="gray"
          onClick={() => {
            setAnswers({});
            setErrors({});
            setDone(false);
          }}
        >
          {t("Submit another")}
        </Button>
      </div>
    );
  }

  return (
    <form className={classes.form} onSubmit={(event) => void submit(event)}>
      <h1 className={classes.formTitle}>{form.title}</h1>
      {form.description && (
        <p className={classes.formDescription}>{form.description}</p>
      )}

      {form.fields.map((field) => (
        <div className={classes.formField} key={field.id}>
          <label className={classes.formLabel} htmlFor={`form-field-${field.id}`}>
            {field.name}
            {field.required && <span className={classes.formRequired}> *</span>}
          </label>
          <FieldInput
            field={field}
            value={answers[field.id]}
            error={errors[field.id]}
            onChange={(value) => answer(field.id, value)}
          />
        </div>
      ))}

      {failed && (
        <Text size="sm" c="red">
          {failed}
        </Text>
      )}

      <Button type="submit" loading={submitting} className={classes.formSubmit}>
        {form.submitText}
      </Button>
    </form>
  );
}
