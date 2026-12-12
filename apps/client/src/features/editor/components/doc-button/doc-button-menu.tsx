import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { ActionIcon, Tooltip } from "@mantine/core";
import { useEditorState } from "@tiptap/react";
import { Node as PMNode } from "@tiptap/pm/model";
import {
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconPencil,
  IconTrashX,
} from "@tabler/icons-react";
import clsx from "clsx";
import { NodeBubbleMenu } from "@/features/editor/components/bubble-menu/node-bubble-menu";
import {
  EditorMenuProps,
  ShouldShowProps,
} from "@/features/editor/components/table/types/types.ts";
import { requestDocButtonEdit } from "@/features/editor/components/doc-button/doc-button-dialog";
import {
  DocButtonAlign,
  getValidButtonAlign,
  isEditorReady,
} from "@docmost/editor-ext";
import classes from "../common/toolbar-menu.module.css";

const ALIGNS: {
  value: DocButtonAlign;
  label: string;
  icon: typeof IconAlignLeft;
}[] = [
  { value: "left", label: "Align left", icon: IconAlignLeft },
  { value: "center", label: "Align center", icon: IconAlignCenter },
  { value: "right", label: "Align right", icon: IconAlignRight },
];

/**
 * Toolbar for the selected button block: open its settings, align it, delete
 * it.
 */
export function DocButtonMenu({ editor }: EditorMenuProps) {
  const { t } = useTranslation();

  const button = useEditorState({
    editor,
    selector: ({ editor }) => {
      const { selection } = editor.state;
      // Only a node selection carries a node; duck-typing avoids depending on
      // which copy of prosemirror-state the editor was built with.
      const node = (selection as { node?: PMNode }).node;
      if (!node || node.type.name !== "docButton") return null;
      return {
        pos: selection.from,
        align: getValidButtonAlign(node.attrs.align),
      };
    },
  });

  const shouldShow = useCallback(
    ({ state }: ShouldShowProps) => {
      if (!state) return false;
      // The button is an atom, so its selection is a node selection, not text.
      return editor.isActive("docButton");
    },
    [editor],
  );

  const getReferencedVirtualElement = useCallback(() => {
    if (!isEditorReady(editor)) return;
    const dom = editor.view.nodeDOM(editor.state.selection.from) as
      | HTMLElement
      | null;
    if (!dom) return;
    const rect = dom.getBoundingClientRect();
    return {
      getBoundingClientRect: () => rect,
      getClientRects: () => [rect],
    };
  }, [editor]);

  if (!button) return null;

  return (
    <NodeBubbleMenu
      editor={editor}
      pluginKey="doc-button-menu"
      updateDelay={0}
      getReferencedVirtualElement={getReferencedVirtualElement}
      ref={(element) => {
        if (element) element.style.zIndex = "99";
      }}
      options={{
        placement: "top",
        offset: { mainAxis: 10 },
        // Flip against the viewport, keeping clear of the fixed page header,
        // rather than against the editor box, which starts below the title
        // and would push the toolbar under the button for no reason.
        flip: { padding: { top: 60, left: 8, right: 8, bottom: 8 } },
        shift: { padding: 8, crossAxis: true },
      }}
      shouldShow={shouldShow}
    >
      <div className={classes.toolbar}>
        <Tooltip position="top" label={t("Edit button")} withinPortal={false}>
          <ActionIcon
            size="lg"
            variant="subtle"
            aria-label={t("Edit button")}
            onClick={() => requestDocButtonEdit(button.pos, false)}
          >
            <IconPencil size={18} />
          </ActionIcon>
        </Tooltip>

        <div className={classes.divider} />

        {ALIGNS.map(({ value, label, icon: Icon }) => (
          <Tooltip
            key={value}
            position="top"
            label={t(label)}
            withinPortal={false}
          >
            <ActionIcon
              size="lg"
              variant="subtle"
              aria-label={t(label)}
              className={clsx({ [classes.active]: button.align === value })}
              onClick={() =>
                editor.chain().updateDocButton({ align: value }).run()
              }
            >
              <Icon size={18} />
            </ActionIcon>
          </Tooltip>
        ))}

        <div className={classes.divider} />

        <Tooltip
          position="top"
          label={t("Delete button")}
          withinPortal={false}
        >
          <ActionIcon
            size="lg"
            variant="subtle"
            color="red"
            aria-label={t("Delete button")}
            onClick={() => editor.chain().focus().deleteSelection().run()}
          >
            <IconTrashX size={18} />
          </ActionIcon>
        </Tooltip>
      </div>
    </NodeBubbleMenu>
  );
}

export default DocButtonMenu;
