import { useEffect, useState } from "react";
import { Button, Menu } from "@mantine/core";
import {
  IconTable,
  IconCalendarEvent,
  IconChevronDown,
  IconForms,
  IconLayoutKanban,
  IconPhoto,
  IconTimeline,
  type TablerIcon,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { useConvertPageToBaseMutation } from "@/features/bases/queries/base-query";
import type { BaseViewType } from "@/features/bases/types";
import { pageEditorAtom, yjsSyncedAtom } from "@/features/editor/atoms/editor-atoms";
import classes from "./empty-page-get-started.module.css";

type EmptyPageGetStartedProps = {
  pageId: string;
  editable: boolean;
};

export function EmptyPageGetStarted({
  pageId,
  editable,
}: EmptyPageGetStartedProps) {
  const { t } = useTranslation();
  const editor = useAtomValue(pageEditorAtom);
  const isSynced = useAtomValue(yjsSyncedAtom);
  const convertMutation = useConvertPageToBaseMutation();

  const [isEmpty, setIsEmpty] = useState(false);
  useEffect(() => {
    if (!editor) return;
    const sync = () => setIsEmpty(editor.isEmpty);
    sync();
    editor.on("update", sync);
    editor.on("create", sync);
    return () => {
      editor.off("update", sync);
      editor.off("create", sync);
    };
  }, [editor]);

  // The views a base can open with.
  const baseItems: {
    key: BaseViewType;
    label: string;
    icon: TablerIcon;
    color: string;
  }[] = [
    { key: "table", label: t("Grid"), icon: IconTable, color: "blue" },
    { key: "kanban", label: t("Kanban"), icon: IconLayoutKanban, color: "violet" },
    { key: "gantt", label: t("Gantt"), icon: IconTimeline, color: "pink" },
    { key: "gallery", label: t("Gallery"), icon: IconPhoto, color: "teal" },
    {
      key: "calendar",
      label: t("Calendar"),
      icon: IconCalendarEvent,
      color: "orange",
    },
    { key: "form", label: t("Form"), icon: IconForms, color: "green" },
  ];

  const showChips = editable && !!editor && isSynced && isEmpty;

  if (!showChips) return null;

  return (
    <div className={classes.wrapper} contentEditable={false}>
      <span className={classes.label}>{t("Get started with")}</span>
      <div className={classes.chipRow}>
        <Menu position="bottom-start" width={200}>
          <Menu.Target>
            <Button
              variant="subtle"
              color="gray"
              size="sm"
              radius="md"
              className={classes.chip}
              leftSection={<IconTable size={18} color="var(--mantine-color-blue-6)" />}
              rightSection={<IconChevronDown size={14} color="var(--mantine-color-dimmed)" />}
              disabled={convertMutation.isPending}
            >
              {t("Base")}
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            {baseItems.map((item) => (
              <Menu.Item
                key={item.key}
                leftSection={
                  <item.icon size={18} color={`var(--mantine-color-${item.color}-6)`} />
                }
                onClick={() => convertMutation.mutate({ pageId, viewType: item.key })}
              >
                {item.label}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      </div>
    </div>
  );
}
