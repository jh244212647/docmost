import { useEffect, useState } from "react";
import { Textarea } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { notifications } from "@mantine/notifications";
import { useUpdatePageMutation } from "@/features/page/queries/page-query.ts";
import classes from "@/features/editor/styles/editor.module.css";

interface PageSummaryProps {
  pageId: string;
  description?: string | null;
  editable?: boolean;
}

/**
 * The one-line summary under the page title. It is page metadata, not body
 * content, so it saves through the page update call and leaves the document
 * itself untouched.
 */
export function PageSummary({
  pageId,
  description,
  editable,
}: PageSummaryProps) {
  const { t } = useTranslation();
  const updatePage = useUpdatePageMutation();
  const [value, setValue] = useState(description ?? "");

  useEffect(() => {
    setValue(description ?? "");
  }, [pageId, description]);

  const save = () => {
    const next = value.trim();
    if (next === (description ?? "").trim()) return;

    updatePage.mutate(
      { pageId, description: next || null },
      {
        onError: () => {
          setValue(description ?? "");
          notifications.show({
            message: t("Failed to update page"),
            color: "red",
          });
        },
      },
    );
  };

  if (!editable && !value) return null;

  return (
    <Textarea
      classNames={{ input: classes.summaryInput }}
      variant="unstyled"
      autosize
      minRows={1}
      maxRows={4}
      placeholder={editable ? t("Add a summary") : undefined}
      aria-label={t("Add a summary")}
      value={value}
      readOnly={!editable}
      onChange={(event) => setValue(event.currentTarget.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}
