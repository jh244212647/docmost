import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button, Select, TextInput } from "@mantine/core";
import {
  DOC_BUTTON_COLORS,
  normalizeButtonHref,
  type DocButtonAction,
  type DocButtonHue,
  type DocButtonTone,
} from "@docmost/editor-ext";
import classes from "./doc-button-form.module.css";

export interface DocButtonFormValues {
  text: string;
  href: string;
  action: DocButtonAction;
  color: DocButtonHue;
  tone: DocButtonTone;
}

interface DocButtonFormProps {
  initial: DocButtonFormValues;
  onSubmit: (values: DocButtonFormValues) => void;
  onCancel: () => void;
  /** A colour was picked; the button shows it before the dialog is confirmed. */
  onPreview?: (color: DocButtonHue, tone: DocButtonTone) => void;
}

const TONES: DocButtonTone[] = ["light", "solid"];

/**
 * The button's settings: label, colour, what a click does, and the address
 * for a link button. The button itself stays visible above the dialog and
 * takes on each colour as it is picked.
 */
export default function DocButtonForm({
  initial,
  onSubmit,
  onCancel,
  onPreview,
}: DocButtonFormProps) {
  const { t } = useTranslation();
  const [text, setText] = useState(initial.text);
  const [textTouched, setTextTouched] = useState(false);
  const [action, setAction] = useState<DocButtonAction>(initial.action);
  const [color, setColor] = useState<DocButtonHue>(initial.color);
  const [tone, setTone] = useState<DocButtonTone>(initial.tone);
  const [link, setLink] = useState(initial.href);
  const textRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    textRef.current?.focus();
  }, []);

  const href = normalizeButtonHref(link);
  const linkRejected = action === "link" && link.trim() !== "" && href === "";
  const canSubmit = text.trim() !== "" && (action !== "link" || href !== "");

  const changeAction = (next: DocButtonAction) => {
    setAction(next);
    // Every action comes with its own label; swap it unless one was written.
    if (!textTouched) {
      setText(t(next === "copy" ? "Create a copy" : "Open hyperlink"));
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    onSubmit({
      text: text.trim(),
      href: action === "link" ? href : "",
      action,
      color,
      tone,
    });
  };

  return (
    <form className={classes.form} onSubmit={submit}>
      <TextInput
        ref={textRef}
        label={t("Button text")}
        value={text}
        onChange={(event) => {
          setText(event.currentTarget.value);
          setTextTouched(true);
        }}
      />

      <div>
        <div className={classes.label}>{t("Button color")}</div>
        <div
          className={classes.swatches}
          role="group"
          aria-label={t("Button color")}
        >
          {TONES.flatMap((row) =>
            DOC_BUTTON_COLORS.map((entry) => (
              <button
                key={`${row}-${entry.id}`}
                type="button"
                className={classes.swatch}
                data-active={color === entry.id && tone === row ? true : undefined}
                style={{
                  backgroundColor: row === "light" ? entry.tint : entry.solid,
                }}
                aria-label={
                  row === "light"
                    ? t(entry.label)
                    : `${t(entry.label)} · ${t("Solid")}`
                }
                aria-pressed={color === entry.id && tone === row}
                onClick={() => {
                  setColor(entry.id);
                  setTone(row);
                  onPreview?.(entry.id, row);
                }}
              />
            )),
          )}
        </div>
      </div>

      <Select
        label={t("Button action")}
        value={action}
        allowDeselect={false}
        // The list opens inside the dialog. Portalled to the body, a press on
        // one of its options counts as a press outside the dialog and closes
        // it.
        comboboxProps={{ withinPortal: false }}
        data={[
          { value: "link", label: t("Open hyperlink") },
          { value: "copy", label: t("Create a copy") },
        ]}
        onChange={(value) => changeAction(value as DocButtonAction)}
      />

      {action === "link" && (
        <TextInput
          label={t("Link address")}
          placeholder={t("Enter a link address")}
          value={link}
          error={
            linkRejected
              ? t("Only http, https, mailto and tel links are allowed")
              : undefined
          }
          onChange={(event) => setLink(event.currentTarget.value)}
        />
      )}

      <div className={classes.actions}>
        <Button variant="default" onClick={onCancel}>
          {t("Cancel")}
        </Button>
        <Button type="submit" disabled={!canSubmit}>
          {t("Confirm")}
        </Button>
      </div>
    </form>
  );
}
