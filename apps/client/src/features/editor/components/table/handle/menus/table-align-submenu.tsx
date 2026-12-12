import React, { type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { Menu } from "@mantine/core";
import {
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconCheck,
  IconTable,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

type TableAlign = "left" | "center" | "right";

const ALIGNS: { value: TableAlign; label: string; icon: ReactNode }[] = [
  { value: "left", label: "Align table left", icon: <IconAlignLeft size={16} /> },
  { value: "center", label: "Align table center", icon: <IconAlignCenter size={16} /> },
  { value: "right", label: "Align table right", icon: <IconAlignRight size={16} /> },
];

/**
 * Where the whole table sits in the text column, in the cell's action menu.
 * The same three choices are in the table's floating toolbar; here they are
 * spelled out next to the other table actions, where they are easier to find.
 */
export const TableAlignSubmenu = React.memo(function TableAlignSubmenu({
  editor,
}: {
  editor: Editor;
}) {
  const { t } = useTranslation();

  const align = useEditorState({
    editor,
    selector: (ctx) =>
      (ctx.editor.getAttributes("table").align as TableAlign | null) ?? "left",
  });

  const setAlign = (value: TableAlign) => {
    editor
      .chain()
      .focus()
      // Left is the default flow, so it is stored as "no alignment".
      .updateAttributes("table", { align: value === "left" ? null : value })
      .run();
  };

  return (
    <Menu.Sub position="right-start">
      <Menu.Sub.Target>
        <Menu.Sub.Item leftSection={<IconTable size={16} />}>
          {t("Table alignment")}
        </Menu.Sub.Item>
      </Menu.Sub.Target>
      <Menu.Sub.Dropdown>
        {ALIGNS.map((item) => (
          <Menu.Item
            key={item.value}
            leftSection={
              align === item.value ? (
                <IconCheck size={16} />
              ) : (
                <span style={{ width: 16 }} />
              )
            }
            onClick={() => setAlign(item.value)}
          >
            {t(item.label)}
          </Menu.Item>
        ))}
      </Menu.Sub.Dropdown>
    </Menu.Sub>
  );
});
