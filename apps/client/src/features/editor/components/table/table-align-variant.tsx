import { ActionIcon, Menu, Tooltip } from "@mantine/core";
import {
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconCheck,
  IconTableOptions,
} from "@tabler/icons-react";
import { useEditorState } from "@tiptap/react";
import type { Editor } from "@tiptap/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import classes from "../common/toolbar-menu.module.css";

type TableAlign = "left" | "center" | "right";

const ALIGNS: { value: TableAlign; label: string; icon: ReactNode }[] = [
  { value: "left", label: "Align table left", icon: <IconAlignLeft size={18} /> },
  { value: "center", label: "Align table center", icon: <IconAlignCenter size={18} /> },
  { value: "right", label: "Align table right", icon: <IconAlignRight size={18} /> },
];

const VARIANTS: { value: string | null; label: string }[] = [
  { value: null, label: "Default" },
  { value: "striped", label: "Striped" },
  { value: "lines", label: "Horizontal lines only" },
];

/**
 * Whole-table alignment and style, shown in the table's floating toolbar.
 * These move and restyle the table block itself, not the text inside cells.
 */
export function TableAlignVariant({ editor }: { editor: Editor }) {
  const { t } = useTranslation();

  const state = useEditorState({
    editor,
    selector: (ctx) => {
      const attrs = ctx.editor.getAttributes("table");
      return {
        align: (attrs.align as TableAlign | null) ?? "left",
        variant: (attrs.variant as string | null) ?? null,
      };
    },
  });

  const setAlign = (align: TableAlign) => {
    editor
      .chain()
      .focus()
      // Left is the default flow, so it is stored as "no alignment".
      .updateAttributes("table", { align: align === "left" ? null : align })
      .run();
  };

  const setVariant = (variant: string | null) => {
    editor.chain().focus().updateAttributes("table", { variant }).run();
  };

  return (
    <>
      {ALIGNS.map((item) => (
        <Tooltip
          key={item.value}
          position="top"
          label={t(item.label)}
          withinPortal={false}
        >
          <ActionIcon
            onClick={() => setAlign(item.value)}
            variant="subtle"
            size="lg"
            aria-label={t(item.label)}
            className={clsx({ [classes.active]: state?.align === item.value })}
          >
            {item.icon}
          </ActionIcon>
        </Tooltip>
      ))}

      <div className={classes.divider} />

      <Menu position="bottom" withinPortal={false} closeOnItemClick>
        <Menu.Target>
          <Tooltip
            position="top"
            label={t("Table style")}
            withinPortal={false}
          >
            <ActionIcon
              variant="subtle"
              size="lg"
              aria-label={t("Table style")}
              className={clsx({ [classes.active]: !!state?.variant })}
            >
              <IconTableOptions size={18} />
            </ActionIcon>
          </Tooltip>
        </Menu.Target>

        <Menu.Dropdown>
          {VARIANTS.map((item) => (
            <Menu.Item
              key={item.value ?? "default"}
              onClick={() => setVariant(item.value)}
              leftSection={
                state?.variant === item.value ? (
                  <IconCheck size={16} />
                ) : (
                  <span style={{ width: 16 }} />
                )
              }
            >
              {t(item.label)}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>
    </>
  );
}
