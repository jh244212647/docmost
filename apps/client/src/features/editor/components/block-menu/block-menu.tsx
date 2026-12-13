import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ComponentType, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSetAtom } from "jotai";
import { notifications } from "@mantine/notifications";
import type { Editor } from "@tiptap/core";
import type { EditorView } from "@tiptap/pm/view";
import { Fragment, Slice } from "@tiptap/pm/model";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { v7 as uuid7 } from "uuid";
import {
  IconChevronRight,
  IconCopy,
  IconIndentDecrease,
  IconIndentIncrease,
  IconLink,
  IconMessage,
  IconScissors,
  IconShare,
  IconSquarePlus,
  IconTemplate,
  IconTrash,
} from "@tabler/icons-react";
import getSuggestionItems from "@/features/editor/components/slash-menu/menu-items";
import CommandList from "@/features/editor/components/slash-menu/command-list";
import type { SlashMenuItemType } from "@/features/editor/components/slash-menu/types";
import {
  draftCommentIdAtom,
  showCommentPopupAtom,
} from "@/features/comment/atoms/comment-atom";
import { shareModalOpenAtom } from "@/features/share/atoms/share-modal-atom";
import classes from "./block-menu.module.css";

type IconType = ComponentType<{ size?: number; stroke?: number }>;

/** Which panel a row is in: the menu, or the panel it opened. */
type Level = "main" | "sub";

interface MenuItem {
  id: string;
  /** The key of the label, translated when it is rendered. */
  label: string;
  icon: IconType;
  disabled?: boolean;
  separatorBefore?: boolean;
  run?: () => void;
  submenu?: SubmenuSpec;
}

interface Section {
  label?: string;
  items: MenuItem[];
}

interface SubmenuSpec {
  id: string;
  sections: Section[];
  /** The panel is the insert menu itself, the one the plus button opens. */
  insertList?: boolean;
}

export interface BlockMenuProps {
  editor: Editor;
  view: EditorView;
  /** The position of the block the menu was opened for. */
  pos: number;
  onClose: () => void;
}

/**
 * Puts a block on the clipboard as HTML and as plain text. The editor's own
 * copy is asked for first: it writes the block the way the editor reads it
 * back, where the clipboard API would tidy the HTML up on the way.
 */
async function writeBlockToClipboard(
  view: EditorView,
  node: ProseMirrorNode,
): Promise<boolean> {
  view.focus();
  try {
    if (document.execCommand("copy")) return true;
  } catch {
    // not allowed here: the clipboard API below is tried instead
  }

  const { dom, text } = view.serializeForClipboard(
    new Slice(Fragment.from(node), 0, 0),
  );
  const html = dom.innerHTML;

  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      return true;
    }
  } catch {
    // The clipboard may be refused (no permission, no focus): the older
    // way below is tried instead.
  }

  const holder = document.createElement("div");
  holder.contentEditable = "true";
  holder.style.position = "fixed";
  holder.style.left = "-10000px";
  holder.style.top = "0";
  holder.style.opacity = "0";
  holder.innerHTML = html;
  document.body.appendChild(holder);

  const range = document.createRange();
  range.selectNodeContents(holder);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }

  selection?.removeAllRanges();
  holder.remove();
  return copied;
}

async function writeTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the older way
  }

  const field = document.createElement("textarea");
  field.value = text;
  field.style.position = "fixed";
  field.style.left = "-10000px";
  field.style.top = "0";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  field.remove();
  return copied;
}

/**
 * Deletes the block. A block whose parent cannot be left without it (the
 * only item of a list, the only block of the page) takes that parent with
 * it; the page is never left empty.
 */
function deleteBlock(view: EditorView, pos: number): void {
  const { state } = view;
  const node = state.doc.nodeAt(pos);
  if (!node) return;

  let from = pos;
  let to = pos + node.nodeSize;
  for (;;) {
    const $from = state.doc.resolve(from);
    if (
      $from.depth === 0 ||
      $from.parent.canReplace($from.index(), $from.index() + 1, Fragment.empty)
    ) {
      break;
    }
    from = $from.before();
    to = $from.after();
  }

  let tr = state.tr;
  if (from === 0 && to === state.doc.content.size) {
    const paragraph = state.schema.nodes.paragraph;
    if (!paragraph) return;
    tr = tr.replaceWith(from, to, paragraph.create());
  } else {
    tr = tr.delete(from, to);
  }

  view.dispatch(tr);
  view.focus();
}

/**
 * Inserts an empty paragraph right below the block and returns the caret's
 * position in it, or null when there is nowhere to put one. A block in a
 * table adds below the whole table; a list item adds below its list.
 */
function insertParagraphBelow(view: EditorView, pos: number): number | null {
  const { state } = view;
  const paragraphType = state.schema.nodes.paragraph;
  const node = state.doc.nodeAt(pos);
  if (!paragraphType || !node) return null;

  const $pos = state.doc.resolve(pos);
  let depth = $pos.depth;
  for (let d = $pos.depth; d > 0; d--) {
    if ($pos.node(d).type.name === "table") {
      depth = d - 1;
      break;
    }
  }

  for (let d = depth; d >= 0; d--) {
    // The top-level block has no "after" to ask for: its end is the place.
    const after = d === 0 ? pos + node.nodeSize : $pos.after(d);
    const index = $pos.index(d) + 1;
    if ($pos.node(d).canReplaceWith(index, index, paragraphType)) {
      const tr = state.tr.insert(after, paragraphType.create());
      tr.setSelection(TextSelection.create(tr.doc, after + 1));
      view.dispatch(tr);
      return after + 1;
    }
  }
  return null;
}

/**
 * A panel that opens beside its row: to the right, or to the left near the
 * edge. `bare` leaves out the frame, for a panel that brings its own.
 */
function SubmenuPanel({
  anchor,
  bare = false,
  children,
}: {
  anchor: HTMLElement | null;
  bare?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState<"right" | "left">("right");
  const [top, setTop] = useState(-6);

  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel || !anchor) return;

    const row = anchor.getBoundingClientRect();
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;

    setSide(
      window.innerWidth - row.right < width + 16 && row.left > width + 16
        ? "left"
        : "right",
    );

    // The panel starts level with the top of the menu, as in the reference,
    // and moves up only as far as it has to when the window is short. It is
    // placed against its parent, so its top is relative.
    const start =
      panel.offsetParent?.getBoundingClientRect().top ?? row.top;
    let next = -6;
    const overflow = start - 6 + height - (window.innerHeight - 8);
    if (overflow > 0) next -= Math.min(overflow, start - 6 - 8);
    setTop(next);
  }, [anchor, bare, children]);

  return (
    <div
      ref={ref}
      role={bare ? undefined : "menu"}
      className={bare ? classes.submenuBare : classes.submenu}
      data-side={side}
      style={{ top }}
    >
      {children}
    </div>
  );
}

export default function BlockMenu({ editor, view, pos, onClose }: BlockMenuProps) {
  const { t } = useTranslation();
  const setShowCommentPopup = useSetAtom(showCommentPopupAtom);
  const setDraftCommentId = useSetAtom(draftCommentIdAtom);
  const setShareOpen = useSetAtom(shareModalOpenAtom);

  const [open, setOpen] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  const node = view.state.doc.nodeAt(pos);
  const indentable =
    node?.type.name === "paragraph" || node?.type.name === "heading";

  const notify = useCallback(
    (message: string, color?: string) => notifications.show({ message, color }),
    [],
  );

  const copy = useCallback(async () => {
    const current = view.state.doc.nodeAt(pos);
    if (!current) return;
    const copied = await writeBlockToClipboard(view, current);
    onClose();
    if (!copied) notify(t("Could not copy"), "red");
  }, [view, pos, onClose, notify, t]);

  const cut = useCallback(async () => {
    const current = view.state.doc.nodeAt(pos);
    if (!current) return;
    const copied = await writeBlockToClipboard(view, current);
    onClose();
    // Nothing is taken out of the page unless it is on the clipboard.
    if (!copied) {
      notify(t("Could not copy"), "red");
      return;
    }
    deleteBlock(view, pos);
  }, [view, pos, onClose, notify, t]);

  const remove = useCallback(() => {
    deleteBlock(view, pos);
  }, [view, pos]);

  const comment = useCallback(() => {
    const current = view.state.doc.nodeAt(pos);
    if (!current) return;

    const from = pos + (current.isTextblock ? 1 : 0);
    const to = pos + current.nodeSize - (current.isTextblock ? 1 : 0);
    const tr = view.state.tr.setSelection(
      current.isTextblock && to > from
        ? TextSelection.create(view.state.doc, from, to)
        : NodeSelection.create(view.state.doc, pos),
    );
    view.dispatch(tr);
    onClose();

    editor.chain().focus().setCommentDecoration().run();
    setDraftCommentId(uuid7());
    setShowCommentPopup(true);
  }, [editor, view, pos, onClose, setDraftCommentId, setShowCommentPopup]);

  const share = useCallback(() => {
    onClose();
    setShareOpen(true);
  }, [onClose, setShareOpen]);

  const copyLink = useCallback(async () => {
    const current = view.state.doc.nodeAt(pos);
    if (!current) return;
    const base = window.location.href.split("#")[0];
    const id = current.attrs?.id as string | undefined;
    const url = id ? `${base}#${encodeURIComponent(id)}` : base;
    if (await writeTextToClipboard(url)) notify(t("Link copied"));
    else notify(t("Could not copy"), "red");
  }, [view, pos, notify, t]);

  const indent = useCallback(
    (delta: 1 | -1) => {
      const current = view.state.doc.nodeAt(pos);
      if (!current?.isTextblock) return;
      onClose();
      editor.commands.setTextSelection(pos + 1);
      if (delta === 1) editor.chain().focus().indent().run();
      else editor.chain().focus().outdent().run();
    },
    [editor, view, pos, onClose],
  );

  /** Runs a block's insertion with the caret in a new paragraph below. */
  const insertBelow = useCallback(
    (command: (range: { from: number; to: number }) => void) => {
      const caret = insertParagraphBelow(view, pos);
      if (caret == null) return;
      onClose();
      command({ from: caret, to: caret });
    },
    [view, pos, onClose],
  );

  /** What the plus button's menu lists: the same list, with nothing typed. */
  const insertItems = useMemo(
    () => getSuggestionItems({ query: "", editor }),
    [editor],
  );

  const insertItem = useCallback(
    (item: SlashMenuItemType) =>
      insertBelow((range) => item.command({ editor: editor as never, range })),
    [editor, insertBelow],
  );

  const submenus = useMemo(
    () => ({
      add: { id: "add", sections: [], insertList: true } as SubmenuSpec,
      indentMenu: {
        id: "indent",
        sections: [
          {
            items: [
              {
                id: "indent-increase",
                label: "Increase indent",
                icon: IconIndentIncrease,
                disabled: !indentable,
                run: () => indent(1),
              },
              {
                id: "indent-decrease",
                label: "Decrease indent",
                icon: IconIndentDecrease,
                disabled: !indentable,
                run: () => indent(-1),
              },
            ],
          },
        ],
      } as SubmenuSpec,
    }),
    [indentable, indent],
  );

  const main: MenuItem[] = useMemo(
    () => [
      {
        id: "indent",
        label: "Indent",
        icon: IconIndentIncrease,
        submenu: submenus.indentMenu,
      },
      { id: "comment", label: "Comment", icon: IconMessage, run: comment },
      { id: "cut", label: "Cut", icon: IconScissors, run: cut },
      { id: "copy", label: "Copy", icon: IconCopy, run: copy },
      { id: "delete", label: "Delete", icon: IconTrash, run: remove },
      {
        id: "share",
        label: "Share",
        icon: IconShare,
        separatorBefore: true,
        run: share,
      },
      {
        id: "save-template",
        label: "Save as template",
        icon: IconTemplate,
        disabled: true,
      },
      { id: "copy-link", label: "Copy link", icon: IconLink, run: copyLink },
      {
        id: "add",
        label: "Add below",
        icon: IconSquarePlus,
        separatorBefore: true,
        submenu: submenus.add,
      },
    ],
    [submenus, comment, cut, copy, remove, share, copyLink],
  );

  const openSubmenu = main.find((item) => item.submenu?.id === open)?.submenu;
  // The insert menu walks its own items with the arrow keys.
  const inInsertList = !!openSubmenu?.insertList;

  // What the arrow keys walk through: the open panel's items, or the menu's.
  const visible = useMemo(() => {
    if (openSubmenu && !openSubmenu.insertList) {
      return openSubmenu.sections.flatMap((section) => section.items);
    }
    return main;
  }, [main, openSubmenu]);

  const activate = useCallback(
    (item: MenuItem | undefined) => {
      if (!item || item.disabled) return;
      if (item.submenu) {
        setOpen(item.submenu.id);
        setActiveId(null);
        return;
      }
      // A copy or a cut finishes on its own time and closes the menu itself.
      item.run?.();
      if (item.id !== "copy" && item.id !== "cut") onClose();
    },
    [onClose],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const step = (direction: 1 | -1) => {
        const enabled = visible.filter((item) => !item.disabled);
        if (!enabled.length) return;
        const index = enabled.findIndex((item) => item.id === activeId);
        const next =
          index === -1
            ? enabled[direction === 1 ? 0 : enabled.length - 1]
            : enabled[(index + direction + enabled.length) % enabled.length];
        setActiveId(next.id);
      };

      const current = visible.find((item) => item.id === activeId);

      switch (event.key) {
        case "Escape":
          if (open) {
            setOpen(null);
            setActiveId(null);
          } else {
            onClose();
          }
          break;
        case "ArrowLeft":
          if (!open) return;
          setOpen(null);
          setActiveId(null);
          break;
        case "ArrowDown":
        case "ArrowUp":
        case "ArrowRight":
        case "Enter":
        case " ":
          // The insert menu listens for these itself, after the editor has.
          if (inInsertList) return;
          if (event.key === "ArrowDown") step(1);
          else if (event.key === "ArrowUp") step(-1);
          else if (event.key === "ArrowRight") {
            if (current?.submenu) {
              setOpen(current.submenu.id);
              setActiveId(null);
            }
          } else {
            activate(current);
          }
          break;
        default:
          return;
      }
      event.preventDefault();
      event.stopPropagation();
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [visible, activeId, open, inInsertList, activate, onClose]);

  const renderItem = (item: MenuItem, level: Level) => {
    const Icon = item.icon;

    return (
      <button
        key={item.id}
        type="button"
        role="menuitem"
        aria-label={t(item.label)}
        aria-haspopup={item.submenu ? "menu" : undefined}
        aria-expanded={item.submenu ? open === item.submenu.id : undefined}
        aria-disabled={item.disabled || undefined}
        title={item.disabled ? t("Not available yet") : undefined}
        disabled={item.disabled}
        data-active={activeId === item.id || undefined}
        className={classes.item}
        onMouseEnter={(event) => {
          // The row that opened a panel stays marked while the pointer is
          // in that panel, as in the reference.
          setActiveId(level === "main" ? item.id : open);
          if (item.submenu) {
            setAnchor(event.currentTarget);
            setOpen(item.submenu.id);
          } else if (level === "main") {
            setOpen(null);
          }
        }}
        onClick={() => activate(item)}
      >
        <span className={classes.icon} aria-hidden="true">
          <Icon size={16} stroke={1.6} />
        </span>
        <span className={classes.label}>{t(item.label)}</span>
        {item.submenu && (
          <IconChevronRight size={14} stroke={1.6} className={classes.chevron} />
        )}
      </button>
    );
  };

  return (
    <div
      className={classes.root}
      onMouseDown={(event) => event.preventDefault()}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div role="menu" className={classes.panel}>
        {main.map((item) => (
          <div key={item.id}>
            {item.separatorBefore && <div className={classes.separator} />}
            {renderItem(item, "main")}
          </div>
        ))}

        {/* The panels sit inside the menu's panel, which they are placed against. */}
        {openSubmenu && (
          <SubmenuPanel anchor={anchor} bare={inInsertList}>
            {inInsertList ? (
              <CommandList
                items={insertItems}
                command={insertItem}
                editor={editor}
                range={{ from: 0, to: 0 }}
                query=""
              />
            ) : (
              openSubmenu.sections.map((section, index) => (
                <div
                  key={section.label ?? index}
                  role="group"
                  aria-label={section.label ? t(section.label) : undefined}
                >
                  {section.label && (
                    <div className={classes.sectionLabel}>
                      {t(section.label)}
                    </div>
                  )}
                  {section.items.map((item) => renderItem(item, "sub"))}
                </div>
              ))
            )}
          </SubmenuPanel>
        )}
      </div>
    </div>
  );
}
