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
import type {
  Node as ProseMirrorNode,
  NodeType,
} from "@tiptap/pm/model";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { v7 as uuid7 } from "uuid";
import {
  IconAlertCircle,
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconBoxMultiple,
  IconBraces,
  IconCheck,
  IconCheckbox,
  IconChevronRight,
  IconCopy,
  IconIndentDecrease,
  IconIndentIncrease,
  IconLanguage,
  IconLayoutDistributeHorizontal,
  IconLetterT,
  IconLink,
  IconList,
  IconListNumbers,
  IconMessage,
  IconPalette,
  IconQuote,
  IconScissors,
  IconShare,
  IconSquarePlus,
  IconTableColumn,
  IconTableRow,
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

/**
 * The kinds of block the menu tells apart. A text block is a line of text
 * (paragraph, heading, list item, quote, code); everything that is not a
 * callout, a table or a base takes the base's menu.
 */
type Kind = "text" | "callout" | "table" | "base" | "other";

const TEXT_TYPES = new Set([
  "paragraph",
  "heading",
  "listItem",
  "taskItem",
  "blockquote",
  "codeBlock",
]);

const LIST_ITEM_TYPES = new Set(["listItem", "taskItem"]);

/** The most a paragraph or a heading can be indented. */
const MAX_INDENT = 8;

/** The panel's border and padding: how far its first row is from its edge. */
const FRAME = 1;
const PADDING = 8;

interface MenuItem {
  id: string;
  /** The key of the label, translated when it is rendered. */
  label: string;
  icon: IconType;
  disabled?: boolean;
  /** The row ends in a tick: it is the alignment the block has. */
  checked?: boolean;
  /** The row ends in a switch, which keeps the menu open when it is flipped. */
  switch?: boolean;
  run?: () => void;
  submenu?: SubmenuSpec;
}

/** One cell of the style grid. */
interface GridCell {
  id: string;
  label: string;
  icon?: IconType;
  /** A heading cell shows its level as a letter with a digit. */
  heading?: number;
  selected?: boolean;
  disabled?: boolean;
  run: () => void;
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
  /** The panel is the colour picker. */
  color?: boolean;
}

/** A group of rows, or the grid, with a line between it and the group above. */
interface Group {
  id: string;
  grid?: GridCell[];
  items?: MenuItem[];
}

export interface BlockMenuProps {
  editor: Editor;
  view: EditorView;
  /** The position of the block the menu was opened for. */
  pos: number;
  onClose: () => void;
}

/** The style a block can be turned into: one cell of the grid. */
type StyleId =
  | "text"
  | "h1"
  | "h2"
  | "h3"
  | "ordered"
  | "bullet"
  | "task"
  | "code"
  | "quote"
  | "callout";

const LIST_STYLES = {
  ordered: { list: "orderedList", item: "listItem" },
  bullet: { list: "bulletList", item: "listItem" },
  task: { list: "taskList", item: "taskItem" },
} as const;

/** The font colours and background colours a text block can be given. */
const TEXT_COLORS = [
  { name: "Default", color: "#1f2329" },
  { name: "Gray", color: "#8f959e" },
  { name: "Red", color: "#d83a31" },
  { name: "Orange", color: "#dd7801" },
  { name: "Yellow", color: "#dc9b03" },
  { name: "Green", color: "#2fa120" },
  { name: "Blue", color: "#245bdb" },
  { name: "Purple", color: "#6425d0" },
];

const BACKGROUND_COLORS = [
  { name: "Default", color: null },
  { name: "Gray", color: "#f6f6f7" },
  { name: "Red", color: "#fee2e1" },
  { name: "Orange", color: "#feead2" },
  { name: "Yellow", color: "#ffffcc" },
  { name: "Green", color: "#d9f5d5" },
  { name: "Blue", color: "#e1eaff" },
  { name: "Purple", color: "#ece2fe" },
  { name: "Gray", color: "#e8e9eb" },
  { name: "Gray", color: "#dddfe1" },
  { name: "Red", color: "#fbbfbd" },
  { name: "Orange", color: "#fed4a4" },
  { name: "Yellow", color: "#fefca4" },
  { name: "Green", color: "#b7edb1" },
  { name: "Blue", color: "#bacefd" },
  { name: "Purple", color: "#ceb2fa" },
];

const sameColor = (a: string | null | undefined, b: string | null) =>
  (a ?? "").toLowerCase() === (b ?? "").toLowerCase();

function kindOf(node: ProseMirrorNode | null | undefined): Kind {
  const name = node?.type.name;
  if (!name) return "other";
  if (TEXT_TYPES.has(name)) return "text";
  if (name === "callout") return "callout";
  if (name === "table") return "table";
  if (name === "base") return "base";
  return "other";
}

const isCell = (
  entry: MenuItem | GridCell | undefined,
): entry is GridCell => !!entry && "selected" in entry;

function listStyleOf(listName: string): StyleId | null {
  if (listName === "orderedList") return "ordered";
  if (listName === "bulletList") return "bullet";
  if (listName === "taskList") return "task";
  return null;
}

/** The style a block has now: the cell of the grid that is marked. */
function currentStyle(
  doc: EditorView["state"]["doc"],
  pos: number,
  node: ProseMirrorNode,
): StyleId | null {
  switch (node.type.name) {
    case "paragraph":
      // A line in a quote is a quote's line.
      return doc.resolve(pos).parent.type.name === "blockquote" ? "quote" : "text";
    case "heading": {
      const level = Number(node.attrs.level);
      return level >= 1 && level <= 3 ? (`h${level}` as StyleId) : null;
    }
    case "listItem":
    case "taskItem":
      return listStyleOf(doc.resolve(pos).parent.type.name);
    case "blockquote":
      return "quote";
    case "codeBlock":
      return "code";
    case "callout":
      return "callout";
    default:
      return null;
  }
}

/** The first line of text a block holds, which its commands act on. */
function firstLine(node: ProseMirrorNode): ProseMirrorNode | null {
  if (node.isTextblock) return node;
  for (let i = 0; i < node.childCount; i++) {
    const found = firstLine(node.child(i));
    if (found) return found;
  }
  return null;
}

/** The position just inside a block's first line, where its caret goes. */
function firstLineStart(pos: number, node: ProseMirrorNode): number | null {
  if (node.isTextblock) return pos + 1;
  let offset = pos + 1;
  for (let i = 0; i < node.childCount; i++) {
    const child = node.child(i);
    const start = firstLineStart(offset, child);
    if (start !== null) return start;
    offset += child.nodeSize;
  }
  return null;
}

/** The text a block holds, from its first line to its last. */
function textRange(
  pos: number,
  node: ProseMirrorNode,
): { from: number; to: number } | null {
  if (node.isTextblock) {
    return { from: pos + 1, to: pos + node.nodeSize - 1 };
  }
  let offset = pos + 1;
  let range: { from: number; to: number } | null = null;
  for (let i = 0; i < node.childCount; i++) {
    const child = node.child(i);
    const part = textRange(offset, child);
    if (part) range = range ? { from: range.from, to: part.to } : part;
    offset += child.nodeSize;
  }
  return range;
}

/** The first piece of text in a block, which carries the colours it has. */
function firstText(node: ProseMirrorNode): ProseMirrorNode | null {
  if (node.isText) return node;
  for (let i = 0; i < node.childCount; i++) {
    const found = firstText(node.child(i));
    if (found) return found;
  }
  return null;
}

/**
 * Turns the block at `pos` into another kind of block, keeping its text.
 * Its lines become the new block: a paragraph or a heading (the first line
 * changes, the others stay), a list (one item per line), a code block, a
 * quote or a callout. A list item steps out of its list, or keeps its place
 * when it only changes list; a quote or a callout is replaced by what it
 * held. A quote's line is quoted as it is, steps out of the quote when it
 * becomes text again, and otherwise changes where it is.
 */
function restyle(view: EditorView, pos: number, style: StyleId): boolean {
  const { state } = view;
  const { schema } = state;
  const node = state.doc.nodeAt(pos);
  if (!node) return false;

  const $pos = state.doc.resolve(pos);
  const name = node.type.name;
  const isItem = LIST_ITEM_TYPES.has(name);
  const paragraph = schema.nodes.paragraph;
  if (!paragraph) return false;

  // The lines of the block, and the other blocks it holds (a list under a
  // list item's text, a nested block in a callout).
  let lines: ProseMirrorNode[] = [];
  const others: ProseMirrorNode[] = [];
  if (node.isTextblock) lines.push(node);
  else node.forEach((child) => (child.isTextblock ? lines : others).push(child));
  // A code block's rows are lines of their own once it stops being code.
  if (name === "codeBlock") {
    lines = node.textContent
      .split("\n")
      .map((row) => paragraph.create(null, row ? schema.text(row) : null));
  }
  if (!lines.length) return false;

  const asLine = (
    line: ProseMirrorNode,
    type: NodeType,
    attrs?: Record<string, unknown> | null,
  ) => type.create({ ...line.attrs, ...attrs }, line.content, line.marks);

  const isList = style === "ordered" || style === "bullet" || style === "task";
  // A quote's line reads as a quote. Quoting it again does nothing, and
  // turning it back into text takes it out of the quote; any other style
  // changes the line where it is.
  const inQuote =
    !isItem && node.isTextblock && $pos.parent.type.name === "blockquote";
  if (inQuote && style === "quote" && name === "paragraph") return false;
  // The list an item is in, or the quote a line steps out of, and what
  // stands before and after the block in it.
  const parent =
    isItem || (inQuote && style === "text" && name === "paragraph")
      ? $pos.parent
      : null;
  const itemIndex = $pos.index();
  // How far into the replaced range the block's own new blocks start.
  let lead = 0;
  const around = (middle: ProseMirrorNode[]) => {
    if (!parent) return middle;
    // The list, or the quote, closes before the block's new blocks and
    // opens again after them. Each part is one of its own, so that the
    // document is given whole blocks at the level it is on.
    const before = Array.from({ length: itemIndex }, (_, i) => parent.child(i));
    const after = Array.from(
      { length: parent.childCount - itemIndex - 1 },
      (_, i) => parent.child(itemIndex + 1 + i),
    );
    lead = before.length ? parent.copy(Fragment.fromArray(before)).nodeSize : 0;
    return [
      ...(before.length ? [parent.copy(Fragment.fromArray(before))] : []),
      ...middle,
      ...(after.length ? [parent.copy(Fragment.fromArray(after))] : []),
    ];
  };

  let from = pos;
  let to = pos + node.nodeSize;
  let next: ProseMirrorNode[];

  if (inQuote && style === "quote") {
    // A heading in a quote becomes one of the quote's lines.
    next = [asLine(node, paragraph)];
  } else if (isList) {
    const { list, item } = LIST_STYLES[style];
    const listType = schema.nodes[list];
    const itemType = schema.nodes[item];
    if (!listType || !itemType) return false;

    if (parent) {
      // The item keeps its place; only the list it is in changes kind.
      if (parent.type.name === list) return false;
      next = around([
        listType.create(parent.attrs, [itemType.create(null, node.content)]),
      ]);
    } else {
      next = [
        listType.create(
          null,
          lines.map((line) => itemType.create(null, [asLine(line, paragraph)])),
        ),
        ...others,
      ];
    }
  } else if (style === "text" || style === "h1" || style === "h2" || style === "h3") {
    const type = style === "text" ? paragraph : schema.nodes.heading;
    if (!type) return false;
    next = around([
      asLine(
        lines[0],
        type,
        style === "text" ? null : { level: Number(style.slice(1)) },
      ),
      ...lines.slice(1),
      ...others,
    ]);
  } else if (style === "code") {
    const code = schema.nodes.codeBlock;
    if (!code) return false;
    const text = lines.map((line) => line.textContent).join("\n");
    next = around([code.create(null, text ? schema.text(text) : null), ...others]);
  } else {
    const type = schema.nodes[style === "quote" ? "blockquote" : "callout"];
    if (!type || type.name === name) return false;
    next = around([type.create(null, [...lines, ...others])]);
  }

  // A list item's blocks take the place of the list it was in; a line that
  // steps out of a quote takes the place of the quote.
  if (parent) {
    from = $pos.before();
    to = from + parent.nodeSize;
  }

  const $from = state.doc.resolve(from);
  const index = $from.index();
  if (!next.every((n) => $from.parent.canReplaceWith(index, index + 1, n.type))) {
    return false;
  }

  const tr = state.tr.replaceWith(from, to, next);
  tr.setSelection(TextSelection.near(tr.doc.resolve(from + lead + 1), 1));
  view.dispatch(tr);
  view.focus();
  return true;
}

/**
 * Gives every column of the table at `pos` the same width, keeping the
 * width the table has on the page.
 */
function distributeColumns(view: EditorView, pos: number): boolean {
  const { state } = view;
  const table = state.doc.nodeAt(pos);
  if (table?.type.name !== "table" || !table.firstChild) return false;

  // The width of each column as it is drawn: the first row's cells, shared
  // out evenly when a cell spans several columns.
  const widths: number[] = [];
  let cellPos = pos + 2;
  table.firstChild.forEach((cell) => {
    const span = Math.max(1, Number(cell.attrs.colspan) || 1);
    const drawn = view.nodeDOM(cellPos) as HTMLElement | null;
    const stored = Array.isArray(cell.attrs.colwidth)
      ? cell.attrs.colwidth.reduce((sum: number, w: number) => sum + (w || 0), 0)
      : 0;
    const width = drawn?.getBoundingClientRect().width || stored;
    for (let i = 0; i < span; i++) widths.push(width / span);
    cellPos += cell.nodeSize;
  });

  const total = widths.reduce((sum, width) => sum + width, 0);
  if (!widths.length || !total) return false;

  // Every column gets the same whole number of pixels. When the table's
  // width does not divide by the number of columns, the table gives up the
  // pixel or two that are left over.
  const even = widths.map(() => Math.floor(total / widths.length));

  const tr = state.tr;
  let column = 0;
  table.forEach((row, rowOffset) => {
    let rowCellPos = pos + 1 + rowOffset + 1;
    row.forEach((cell) => {
      const span = Math.max(1, Number(cell.attrs.colspan) || 1);
      tr.setNodeMarkup(rowCellPos, undefined, {
        ...cell.attrs,
        colwidth: even.slice(column, column + span),
      });
      column += span;
      rowCellPos += cell.nodeSize;
    });
    column = 0;
  });

  view.dispatch(tr);
  return true;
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
  const [top, setTop] = useState(PADDING);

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

    // The panel starts level with the first row of the menu, and moves up
    // only as far as it has to when the window is short. It is placed
    // against its parent, so its top is relative to the parent's padding.
    const parent = panel.offsetParent?.getBoundingClientRect();
    const start = parent ? parent.top + FRAME + PADDING : row.top;
    const overflow = start + height - (window.innerHeight - 8);
    setTop(PADDING - (overflow > 0 ? Math.min(overflow, start - 8) : 0));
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

/** The font colours, the background colours and the way back to none. */
function ColorPanel({
  text,
  background,
  onText,
  onBackground,
  onReset,
}: {
  text: string | null;
  background: string | null;
  onText: (color: string | null) => void;
  onBackground: (color: string | null) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className={classes.colorPanel} data-color-panel="">
      <div className={classes.colorLabel}>{t("Font color")}</div>
      <div className={classes.swatches}>
        {TEXT_COLORS.map(({ name, color }, index) => {
          // The first swatch is the default: what a block with no colour of
          // its own is drawn in.
          const selected =
            index === 0 ? !text || sameColor(text, color) : sameColor(text, color);
          return (
            <button
              key={index}
              type="button"
              className={classes.textSwatch}
              data-selected={selected || undefined}
              style={{ color }}
              aria-label={t(name)}
              aria-pressed={selected}
              onClick={() => onText(index === 0 ? null : color)}
            >
              A
            </button>
          );
        })}
      </div>

      <div className={classes.colorLabel}>{t("Background color")}</div>
      <div className={classes.swatches}>
        {BACKGROUND_COLORS.map(({ name, color }, index) => (
          <button
            key={index}
            type="button"
            className={classes.backgroundSwatch}
            data-selected={sameColor(background, color) || undefined}
            data-none={color === null || undefined}
            style={color ? { backgroundColor: color } : undefined}
            aria-label={t(name)}
            aria-pressed={sameColor(background, color)}
            onClick={() => onBackground(color)}
          />
        ))}
      </div>

      <button type="button" className={classes.resetButton} onClick={onReset}>
        {t("Restore default")}
      </button>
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
  // Bumped when a command changes the block under an open menu, as a
  // table's switches do, so that the rows are drawn again.
  const [, setRevision] = useState(0);

  const node = view.state.doc.nodeAt(pos);
  const kind = kindOf(node);
  const isText = kind === "text";
  const inQuote =
    node?.type.name === "blockquote" ||
    // A line in a quote is a quote's line.
    (!!node?.isTextblock &&
      view.state.doc.resolve(pos).parent.type.name === "blockquote");
  const inCode = node?.type.name === "codeBlock";
  const line = node ? firstLine(node) : null;
  const style = node ? currentStyle(view.state.doc, pos, node) : null;

  /** The block's text, which the commands below act on. */
  const range = useMemo(() => {
    if (!node) return null;
    // A list item is indented by nesting it, so only its first line counts.
    if (LIST_ITEM_TYPES.has(node.type.name)) {
      const start = firstLineStart(pos, node);
      return start === null ? null : { from: start, to: start };
    }
    return textRange(pos, node);
  }, [node, pos]);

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

  /** What a paragraph or a heading can be indented to, or null for a block that has no indent. */
  const indentState = useMemo(() => {
    const current = view.state.doc.nodeAt(pos);
    if (!current) return null;
    const $pos = view.state.doc.resolve(pos);

    if (LIST_ITEM_TYPES.has(current.type.name)) {
      // A list item's indent is its depth in the list: it nests under the
      // item before it, and comes back out while its list is inside an item.
      const nested =
        $pos.depth >= 1 &&
        LIST_ITEM_TYPES.has($pos.node($pos.depth - 1).type.name);
      return { increase: $pos.index() > 0, decrease: nested };
    }

    // Only a paragraph or a heading carries an indent of its own; a block
    // that holds them (a quote, a callout) cannot be moved as one.
    const name = current.type.name;
    if (name !== "paragraph" && name !== "heading") return null;
    const line = current;
    const start = firstLineStart(pos, current);
    if (start === null) return null;
    // The editor keeps the text of a list, a table cell and a code block
    // flat: it is the line's own ancestors that say so, not the block's.
    const flat = new Set([
      "listItem",
      "taskItem",
      "tableCell",
      "tableHeader",
      "codeBlock",
    ]);
    const $line = view.state.doc.resolve(start - 1);
    for (let depth = $line.depth; depth > 0; depth--) {
      if (flat.has($line.node(depth).type.name)) return null;
    }
    const level = Number(line.attrs.indent) || 0;
    return { increase: level < MAX_INDENT, decrease: level > 0 };
  }, [view, pos, node]);

  const indent = useCallback(
    (delta: 1 | -1) => {
      const current = view.state.doc.nodeAt(pos);
      const start = current && firstLineStart(pos, current);
      if (!current || start == null) return;
      editor.commands.setTextSelection(start);
      if (LIST_ITEM_TYPES.has(current.type.name)) {
        const type = current.type.name;
        if (delta === 1) editor.chain().focus().sinkListItem(type).run();
        else editor.chain().focus().liftListItem(type).run();
        return;
      }
      if (delta === 1) editor.chain().focus().indent().run();
      else editor.chain().focus().outdent().run();
    },
    [editor, view, pos],
  );

  const alignment = (line?.attrs.textAlign as string | null) ?? "left";
  const alignable =
    !!line && !inCode && (line.type.name === "paragraph" || line.type.name === "heading");

  const align = useCallback(
    (value: "left" | "center" | "right") => {
      if (!range) return;
      editor.commands.setTextSelection(range);
      editor.chain().focus().setTextAlign(value).run();
    },
    [editor, range],
  );

  /** The font colour and the background colour the block's text has. */
  const colors = useMemo(() => {
    const marks = (node && firstText(node))?.marks ?? [];
    return {
      text: (marks.find((mark) => mark.type.name === "textStyle")?.attrs
        .color as string | undefined) ?? null,
      background: (marks.find((mark) => mark.type.name === "highlight")?.attrs
        .color as string | undefined) ?? null,
    };
  }, [node]);

  const setTextColor = useCallback(
    (value: string | null) => {
      if (!range) return;
      editor.commands.setTextSelection(range);
      if (value) editor.chain().focus().setColor(value).run();
      else editor.chain().focus().unsetColor().run();
    },
    [editor, range],
  );

  const setBackgroundColor = useCallback(
    (value: string | null) => {
      if (!range) return;
      editor.commands.setTextSelection(range);
      if (value) editor.chain().focus().setHighlight({ color: value }).run();
      else editor.chain().focus().unsetHighlight().run();
    },
    [editor, range],
  );

  const resetColors = useCallback(() => {
    if (!range) return;
    editor.commands.setTextSelection(range);
    editor.chain().focus().unsetColor().unsetHighlight().run();
  }, [editor, range]);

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
          ...(isText
            ? [
                {
                  items: (
                    [
                      ["left", "Left align", IconAlignLeft],
                      ["center", "Center align", IconAlignCenter],
                      ["right", "Right align", IconAlignRight],
                    ] as const
                  ).map(([value, label, icon]) => ({
                    id: `align-${value}`,
                    label,
                    icon,
                    checked: alignable && alignment === value,
                    // A quote only ever runs from the left.
                    disabled:
                      !alignable || (inQuote && value !== "left"),
                    run: () => align(value),
                  })),
                },
              ]
            : []),
          {
            items: [
              {
                id: "indent-increase",
                label: "Increase indent",
                icon: IconIndentIncrease,
                disabled: !indentState?.increase,
                run: () => indent(1),
              },
              {
                id: "indent-decrease",
                label: "Decrease indent",
                icon: IconIndentDecrease,
                disabled: !indentState?.decrease,
                run: () => indent(-1),
              },
            ],
          },
        ],
      } as SubmenuSpec,
      color: { id: "color", sections: [], color: true } as SubmenuSpec,
    }),
    [isText, alignable, alignment, inQuote, align, indentState, indent],
  );

  const cells = useMemo<GridCell[]>(() => {
    if (!node || !(isText || kind === "callout")) return [];
    const cell = (
      id: StyleId,
      label: string,
      icon?: IconType,
      heading?: number,
    ): GridCell => ({
      id: `style-${id}`,
      label,
      icon,
      heading,
      selected: style === id,
      run: () => {
        restyle(view, pos, id);
      },
    });
    const list: GridCell[] = [
      cell("text", "Text", IconLetterT),
      cell("h1", "Heading 1", undefined, 1),
      cell("h2", "Heading 2", undefined, 2),
      cell("h3", "Heading 3", undefined, 3),
      cell("ordered", "Ordered list", IconListNumbers),
      cell("bullet", "Bullet list", IconList),
      cell("task", "To-do list", IconCheckbox),
    ];
    if (isText) {
      // A code block has no code button, and cannot be quoted.
      if (!inCode) list.push(cell("code", "Code block", IconBraces));
      list.push({ ...cell("quote", "Quote", IconQuote), disabled: inCode });
    }
    list.push(cell("callout", "Callout", IconAlertCircle));
    if (isText) {
      list.push({
        id: "style-synced",
        label: "Synced block",
        icon: IconBoxMultiple,
        disabled: true,
        run: () => undefined,
      });
    }
    return list;
  }, [node, isText, kind, style, inCode, view, pos]);

  /** A table's header row and header column, as the table has them now. */
  const headers = useMemo(() => {
    if (kind !== "table" || !node) return { row: false, column: false };
    let row = node.firstChild !== null && node.firstChild.childCount > 0;
    node.firstChild?.forEach((cell) => {
      if (cell.type.name !== "tableHeader") row = false;
    });
    let column = node.childCount > 0;
    node.forEach((tableRow) => {
      if (tableRow.firstChild?.type.name !== "tableHeader") column = false;
    });
    return { row, column };
  }, [kind, node]);

  const toggleHeader = useCallback(
    (which: "row" | "column") => {
      const { state } = view;
      if (state.doc.nodeAt(pos)?.type.name !== "table") return;
      // The table's commands act on the cell the caret is in: the first one.
      const caret = TextSelection.near(state.doc.resolve(pos + 3), 1);
      view.dispatch(state.tr.setSelection(caret));
      if (which === "row") editor.chain().focus().toggleHeaderRow().run();
      else editor.chain().focus().toggleHeaderColumn().run();
      setRevision((revision) => revision + 1);
    },
    [editor, view, pos],
  );

  const groups = useMemo<Group[]>(() => {
    const list: Group[] = [];
    if (cells.length) list.push({ id: "style", grid: cells });
    if (kind === "callout" || kind === "table") {
      list.push({
        id: "synced",
        items: [
          {
            id: "synced",
            label: "Synced block",
            icon: IconBoxMultiple,
            disabled: true,
          },
        ],
      });
    }
    list.push({
      id: "indent",
      items: [
        {
          id: "indent",
          label: isText ? "Indent and align" : "Indent",
          icon: IconIndentIncrease,
          submenu: submenus.indentMenu,
        },
      ],
    });
    if (isText) {
      list.push({
        id: "color",
        items: [
          {
            id: "color",
            label: "Color",
            icon: IconPalette,
            submenu: submenus.color,
          },
        ],
      });
    }

    const actions: MenuItem[] = [];
    // A table's cells carry their own comments; the table itself has none.
    if (kind !== "table") {
      actions.push({ id: "comment", label: "Comment", icon: IconMessage, run: comment });
    }
    actions.push(
      { id: "cut", label: "Cut", icon: IconScissors, run: cut },
      { id: "copy", label: "Copy", icon: IconCopy, run: copy },
    );
    if (isText) {
      actions.push({
        id: "translate",
        label: "Translate",
        icon: IconLanguage,
        disabled: true,
      });
    }
    actions.push({ id: "delete", label: "Delete", icon: IconTrash, run: remove });
    list.push({ id: "actions", items: actions });

    list.push({
      id: "share",
      items: [
        { id: "share", label: "Share", icon: IconShare, run: share },
        {
          id: "save-template",
          label: "Save as template",
          icon: IconTemplate,
          disabled: true,
        },
        { id: "copy-link", label: "Copy link", icon: IconLink, run: copyLink },
      ],
    });

    if (kind === "table") {
      list.push({
        id: "table",
        items: [
          {
            id: "header-row",
            label: "Header row",
            icon: IconTableRow,
            switch: true,
            checked: headers.row,
            run: () => toggleHeader("row"),
          },
          {
            id: "header-column",
            label: "Header column",
            icon: IconTableColumn,
            switch: true,
            checked: headers.column,
            run: () => toggleHeader("column"),
          },
          {
            id: "distribute",
            label: "Distribute columns evenly",
            icon: IconLayoutDistributeHorizontal,
            run: () => {
              distributeColumns(view, pos);
            },
          },
        ],
      });
    }

    list.push({
      id: "add",
      items: [
        {
          id: "add",
          label: "Add below",
          icon: IconSquarePlus,
          submenu: submenus.add,
        },
      ],
    });
    return list;
  }, [
    cells,
    kind,
    isText,
    submenus,
    comment,
    cut,
    copy,
    remove,
    share,
    copyLink,
    headers,
    toggleHeader,
    view,
    pos,
  ]);

  const rows = useMemo(
    () => groups.flatMap((group) => group.items ?? []),
    [groups],
  );

  const openSubmenu = rows.find((item) => item.submenu?.id === open)?.submenu;
  // The insert menu walks its own items with the arrow keys.
  const inInsertList = !!openSubmenu?.insertList;

  // What the arrow keys walk through: the open panel's items, or the menu's
  // grid cells and rows.
  const visible = useMemo<(MenuItem | GridCell)[]>(() => {
    if (openSubmenu?.insertList) return rows;
    if (openSubmenu) {
      return openSubmenu.sections.flatMap((section) => section.items);
    }
    return [...cells, ...rows];
  }, [cells, rows, openSubmenu]);

  const activate = useCallback(
    (item: MenuItem | GridCell | undefined) => {
      if (!item || item.disabled) return;
      if (isCell(item)) {
        onClose();
        item.run();
        return;
      }
      if (item.submenu) {
        setOpen(item.submenu.id);
        setActiveId(null);
        return;
      }
      // A copy or a cut finishes on its own time and closes the menu itself.
      if (item.id === "copy" || item.id === "cut") {
        item.run?.();
        return;
      }
      // A switch keeps the menu open; anything else leaves the block first,
      // so that its command acts on the block as it was when it was picked.
      if (!item.switch) onClose();
      item.run?.();
    },
    [onClose],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const inColorPanel =
        event.target instanceof Element &&
        !!event.target.closest("[data-color-panel]");

      // The colour panel's swatches take the keys themselves.
      if (
        openSubmenu?.color &&
        inColorPanel &&
        event.key !== "Escape" &&
        event.key !== "ArrowLeft"
      ) {
        return;
      }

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

      const index = visible.findIndex((item) => item.id === activeId);
      const current = visible[index];
      // The cells of the grid walk sideways as well as up and down.
      const side = (direction: 1 | -1) => {
        if (open || !isCell(current)) return false;
        const next = visible[index + direction];
        if (!isCell(next)) return false;
        setActiveId(next.id);
        return true;
      };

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
          if (side(-1)) break;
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
          if (inInsertList || openSubmenu?.color) return;
          if (event.key === "ArrowDown") step(1);
          else if (event.key === "ArrowUp") step(-1);
          else if (event.key === "ArrowRight") {
            if (side(1)) break;
            if (current && !isCell(current) && current.submenu) {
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
  }, [visible, activeId, open, openSubmenu, inInsertList, activate, onClose]);

  const renderItem = (item: MenuItem, level: Level) => {
    const Icon = item.icon;

    return (
      <button
        key={item.id}
        type="button"
        role={item.switch ? "menuitemcheckbox" : "menuitem"}
        aria-label={t(item.label)}
        aria-haspopup={item.submenu ? "menu" : undefined}
        aria-expanded={item.submenu ? open === item.submenu.id : undefined}
        aria-checked={item.switch ? !!item.checked : undefined}
        aria-disabled={item.disabled || undefined}
        title={item.disabled ? t("Not available yet") : undefined}
        disabled={item.disabled}
        data-active={activeId === item.id || undefined}
        data-checked={(item.checked && !item.switch) || undefined}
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
        {item.switch && (
          <span
            className={classes.switch}
            data-checked={item.checked || undefined}
            aria-hidden="true"
          />
        )}
        {item.checked && !item.switch && (
          <IconCheck size={16} stroke={2} className={classes.check} />
        )}
        {item.submenu && (
          <IconChevronRight size={20} stroke={1.6} className={classes.chevron} />
        )}
      </button>
    );
  };

  const renderCell = (cell: GridCell) => {
    const Icon = cell.icon;
    return (
      <button
        key={cell.id}
        type="button"
        role="menuitemradio"
        aria-label={t(cell.label)}
        aria-checked={!!cell.selected}
        aria-disabled={cell.disabled || undefined}
        title={cell.disabled ? t("Not available yet") : undefined}
        disabled={cell.disabled}
        data-active={activeId === cell.id || undefined}
        data-selected={cell.selected || undefined}
        className={classes.cell}
        onMouseEnter={() => {
          setActiveId(cell.id);
          setOpen(null);
        }}
        onClick={() => activate(cell)}
      >
        {Icon && <Icon size={16} stroke={1.6} />}
        {cell.heading && (
          <span className={classes.headingCell}>
            H<sub>{cell.heading}</sub>
          </span>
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
        {groups.map((group, index) => (
          <div key={group.id}>
            {index > 0 && <div className={classes.separator} />}
            {group.grid ? (
              <div
                className={index === 0 ? classes.gridFirst : classes.grid}
                role="group"
              >
                {group.grid.map(renderCell)}
              </div>
            ) : (
              group.items?.map((item) => renderItem(item, "main"))
            )}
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
            ) : openSubmenu.color ? (
              <ColorPanel
                text={colors.text}
                background={colors.background}
                onText={(value) => {
                  onClose();
                  setTextColor(value);
                }}
                onBackground={(value) => {
                  onClose();
                  setBackgroundColor(value);
                }}
                onReset={() => {
                  onClose();
                  resetColors();
                }}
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
