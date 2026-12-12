import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Checkbox, Text, TextInput } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { IconLink, IconLinkOff } from "@tabler/icons-react";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import type {
  BaseProperty,
  BaseView,
  FormConfig,
  FormFieldConfig,
} from "@/features/bases/types";
import {
  createShare,
  deleteShare,
  listShares,
} from "@/features/bases/services/base-service";
import {
  formFields,
  isFieldShown,
  isFormField,
} from "@/features/bases/utils/form";
import FormBody from "@/features/bases/components/form-body";
import classes from "@/features/bases/styles/views.module.css";

/** A setting of the form that is saved when it is left. */
function Setting({
  label,
  value,
  placeholder,
  onCommit,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onCommit: (next: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <TextInput
      size="xs"
      label={label}
      placeholder={placeholder}
      value={text}
      onChange={(event) => setText(event.currentTarget.value)}
      onBlur={() => {
        if (text !== value) onCommit(text);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

interface FormViewProps {
  properties: BaseProperty[];
  view: BaseView;
  editable: boolean;
  mutations: BaseMutations;
}

/**
 * A form that adds a record to the base. Beside it are its settings and the
 * public link that lets people outside the workspace fill it in.
 */
export default function FormView({
  properties,
  view,
  editable,
  mutations,
}: FormViewProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const config: FormConfig = view.config.form ?? {};
  const fields = useMemo(
    () => formFields(properties, config),
    [properties, config],
  );
  const allFields = properties.filter(isFormField);

  const shares = useQuery({
    queryKey: ["base-shares", view.pageId],
    queryFn: () => listShares(view.pageId),
    enabled: editable,
  });
  const share = shares.data?.find((entry) => entry.viewId === view.id);
  const shareUrl = share
    ? `${window.location.origin}/forms/${share.key}`
    : null;

  const patchConfig = (patch: FormConfig) => {
    void mutations.patchView(view.id, {
      config: { ...view.config, form: { ...config, ...patch } },
    });
  };

  const setField = (propertyId: string, patch: FormFieldConfig) => {
    patchConfig({
      fields: {
        ...config.fields,
        [propertyId]: { ...config.fields?.[propertyId], ...patch },
      },
    });
  };

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: ["base-shares", view.pageId],
    });

  const createLink = async () => {
    await createShare({ pageId: view.pageId, viewId: view.id });
    await refresh();
  };

  const removeLink = async () => {
    if (!share) return;
    await deleteShare({ pageId: view.pageId, shareId: share.id });
    await refresh();
  };

  return (
    <div className={classes.formView}>
      <div className={classes.formViewBody}>
        <FormBody
          form={{
            title: config.title?.trim() || view.name,
            description: config.description ?? "",
            submitText: config.submitText?.trim() || t("Submit"),
            successMessage: config.successMessage?.trim() || t("Thank you"),
            fields,
          }}
          onSubmit={async (cells) => {
            const row = await mutations.addRow({ cells });
            if (!row) throw new Error("The record was not added");
          }}
        />
      </div>

      {editable && (
        <div className={classes.formViewSide}>
          <Text size="xs" fw={500} c="dimmed">
            {t("Form settings")}
          </Text>
          <Setting
            label={t("Title")}
            value={config.title ?? ""}
            placeholder={view.name}
            onCommit={(title) => patchConfig({ title })}
          />
          <Setting
            label={t("Description")}
            value={config.description ?? ""}
            onCommit={(description) => patchConfig({ description })}
          />
          <Setting
            label={t("Submit button")}
            value={config.submitText ?? ""}
            placeholder={t("Submit")}
            onCommit={(submitText) => patchConfig({ submitText })}
          />
          <Setting
            label={t("Message after submitting")}
            value={config.successMessage ?? ""}
            placeholder={t("Thank you")}
            onCommit={(successMessage) => patchConfig({ successMessage })}
          />

          <Text size="xs" fw={500} c="dimmed" mt="sm">
            {t("Fields")}
          </Text>
          {allFields.map((property) => {
            const entry = config.fields?.[property.id];
            const shown = isFieldShown(config, property.id);
            return (
              <div className={classes.formFieldRow} key={property.id}>
                <span className={classes.formFieldName}>{property.name}</span>
                <Checkbox
                  size="xs"
                  label={t("Show")}
                  checked={shown}
                  onChange={(event) =>
                    setField(property.id, {
                      visible: event.currentTarget.checked,
                    })
                  }
                />
                <Checkbox
                  size="xs"
                  label={t("Required")}
                  checked={entry?.required === true}
                  disabled={!shown}
                  onChange={(event) =>
                    setField(property.id, {
                      required: event.currentTarget.checked,
                    })
                  }
                />
              </div>
            );
          })}

          <Text size="xs" fw={500} c="dimmed" mt="sm">
            {t("Share")}
          </Text>
          {shareUrl ? (
            <>
              <TextInput size="xs" readOnly value={shareUrl} />
              <div className={classes.formShareActions}>
                <Button
                  size="xs"
                  variant="subtle"
                  color="gray"
                  onClick={() => void navigator.clipboard?.writeText(shareUrl)}
                >
                  {t("Copy link")}
                </Button>
                <Button
                  size="xs"
                  variant="subtle"
                  color="red"
                  leftSection={<IconLinkOff size={14} />}
                  onClick={() => void removeLink()}
                >
                  {t("Stop sharing")}
                </Button>
              </div>
              <Text size="xs" c="dimmed">
                {t("Anyone with the link can add a record to this base.")}
              </Text>
            </>
          ) : (
            <>
              <Button
                size="xs"
                variant="light"
                leftSection={<IconLink size={14} />}
                onClick={() => void createLink()}
              >
                {t("Create a public link")}
              </Button>
              <Text size="xs" c="dimmed">
                {t("Anyone with the link can add a record to this base.")}
              </Text>
            </>
          )}
        </div>
      )}
    </div>
  );
}
