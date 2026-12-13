import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { EditorView } from "@tiptap/pm/view";
import { ReactRenderer } from "@tiptap/react";
import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
import BlockMenuList from "@/features/editor/components/block-menu/block-menu";

/** The grip a menu opened from: the menu stands to its left, level with its middle. */
export interface BlockMenuGrip {
  left: number;
  top: number;
  height: number;
}

/** Where a menu opens: at the pointer, or beside the grip. */
export interface BlockMenuAnchor {
  x: number;
  y: number;
  grip?: BlockMenuGrip;
}

/** The block the menu was opened for, and where it was opened. */
interface BlockMenuState {
  pos: number;
  anchor: BlockMenuAnchor;
}

export const blockMenuKey = new PluginKey<BlockMenuState | null>("block-menu");

/** Lists are acted on through their items, as their handles are. */
const LIST_TYPES = new Set(["bulletList", "orderedList", "taskList"]);

/** The position of the block a menu at `pos` is for: a list's first item. */
function menuPos(view: EditorView, pos: number): number {
  const node = view.state.doc.nodeAt(pos);
  return node && LIST_TYPES.has(node.type.name) ? pos + 1 : pos;
}

/** The keys the menu answers while it is open; the editor leaves them alone. */
const MENU_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Enter",
  " ",
]);

/** Opens the menu for the block at `pos`, at `anchor`. */
export function openBlockMenu(
  view: EditorView,
  pos: number,
  anchor: BlockMenuAnchor,
): void {
  // A menu that is still open goes first, so that two never overlap.
  closeBlockMenu(view);

  pos = menuPos(view, pos);
  if (!view.state.doc.nodeAt(pos)) return;

  const tr = view.state.tr
    .setSelection(NodeSelection.create(view.state.doc, pos))
    .setMeta(blockMenuKey, { open: pos, anchor });
  view.dispatch(tr);
}

/**
 * Opens the menu for the block at `pos`, or closes it when that is the
 * block the menu is already open for. The grip of a block calls this.
 */
export function toggleBlockMenu(
  view: EditorView,
  pos: number,
  anchor: BlockMenuAnchor,
): void {
  pos = menuPos(view, pos);
  const open = blockMenuKey.getState(view.state);
  if (open && open.pos === pos) closeBlockMenu(view);
  else openBlockMenu(view, pos, anchor);
}

export function closeBlockMenu(view: EditorView): void {
  const open = blockMenuKey.getState(view.state);
  if (!open) return;

  const tr = view.state.tr.setMeta(blockMenuKey, { close: true });

  // The block was selected to open the menu. Unless the writer has clicked
  // or typed somewhere else since, the caret goes back into the block.
  const { selection } = view.state;
  if (selection instanceof NodeSelection && selection.from === open.pos) {
    const node = view.state.doc.nodeAt(open.pos);
    if (node?.isTextblock) {
      tr.setSelection(TextSelection.create(tr.doc, open.pos + 1));
    }
  }

  view.dispatch(tr);
}

const BlockMenuPlugin = (editor: Editor) =>
  new Plugin<BlockMenuState | null>({
    key: blockMenuKey,
    state: {
      init: () => null,
      apply(tr, prev) {
        const meta = tr.getMeta(blockMenuKey);
        if (meta?.open !== undefined) {
          return { pos: meta.open, anchor: meta.anchor };
        }
        if (meta?.close) return null;
        if (!prev) return null;

        // The block may have moved under a remote edit; when it is gone, so
        // is the menu.
        const mapped = tr.mapping.mapResult(prev.pos, -1);
        if (mapped.deleted || !tr.doc.nodeAt(mapped.pos)) return null;
        return { ...prev, pos: mapped.pos };
      },
    },
    props: {
      // The block is selected while its menu is open. Without this the
      // editor would move that selection or act on Enter before the menu
      // (or the insert menu in its panel) sees the key.
      handleKeyDown(view, event) {
        if (!blockMenuKey.getState(view.state)) return false;
        return MENU_KEYS.has(event.key);
      },
      decorations(state) {
        const open = blockMenuKey.getState(state);
        if (!open) return DecorationSet.empty;

        const node = state.doc.nodeAt(open.pos);
        if (!node) return DecorationSet.empty;

        return DecorationSet.create(state.doc, [
          Decoration.node(open.pos, open.pos + node.nodeSize, {
            class: "block-menu-selected",
          }),
        ]);
      },
    },
    view(view) {
      let current: BlockMenuState | null = null;
      let component: ReactRenderer | null = null;
      let popup: HTMLElement | null = null;
      let cleanup: (() => void) | null = null;

      const teardown = () => {
        cleanup?.();
        cleanup = null;
        popup?.remove();
        popup = null;
        component?.destroy();
        component = null;
        current = null;
      };

      // Never dispatch from inside a view update: wait for it to finish.
      const close = () =>
        queueMicrotask(() => {
          if (!view.isDestroyed) closeBlockMenu(view);
        });

      const mount = (state: BlockMenuState) => {
        component = new ReactRenderer(BlockMenuList, {
          props: {
            editor,
            view,
            pos: state.pos,
            onClose: () => {
              if (!view.isDestroyed) closeBlockMenu(view);
            },
          },
          editor,
        });

        popup = document.createElement("div");
        popup.className = "block-menu-popup";
        popup.style.position = "fixed";
        popup.style.zIndex = "250";
        popup.style.top = `${state.anchor.y}px`;
        popup.style.left = `${state.anchor.x}px`;
        document.body.appendChild(popup);
        popup.appendChild(component.element);

        // From the grip the menu stands to its left, level with its middle,
        // and stays on that side: a narrow window only moves it in from the
        // edge. From the pointer it opens below it, or above it when there
        // is no room below.
        const { grip } = state.anchor;
        const reference = grip
          ? {
              getBoundingClientRect: () =>
                new DOMRect(grip.left, grip.top, 0, grip.height),
            }
          : {
              getBoundingClientRect: () =>
                new DOMRect(state.anchor.x, state.anchor.y, 0, 0),
            };
        // The menu is drawn a moment after the popup is made, so the first
        // placement is worked out on an empty box, which puts it in the
        // wrong place. The popup stays hidden until a placement that was
        // worked out on the menu's real size has been applied.
        popup.style.visibility = "hidden";
        let placements = 0;
        const place = () => {
          if (!popup) return;
          const sized = popup.offsetWidth > 0 && popup.offsetHeight > 0;
          const ticket = ++placements;
          computePosition(reference, popup, {
            placement: grip ? "left" : "bottom-start",
            // The popup and its anchor are both in the window's coordinates.
            strategy: "fixed",
            middleware: [
              offset(grip ? 6 : 2),
              ...(grip ? [] : [flip()]),
              shift({ padding: 8, crossAxis: true }),
            ],
          }).then(({ x, y }) => {
            // A placement that a newer one has overtaken is dropped.
            if (!popup || ticket !== placements) return;
            popup.style.left = `${x}px`;
            popup.style.top = `${y}px`;
            if (sized) popup.style.visibility = "visible";
          });
        };
        cleanup = autoUpdate(reference, popup, place);
      };

      const sync = () => {
        const next = blockMenuKey.getState(view.state);
        if (!next) {
          if (current) teardown();
          return;
        }
        if (!current) {
          current = next;
          mount(next);
          return;
        }
        if (next.pos !== current.pos) {
          current = next;
          component?.updateProps({ pos: next.pos });
        }
      };

      // A press outside the menu closes it at once, so that the right click
      // that follows on a block opens the menu for that block. The grip is
      // left alone: its click closes the menu itself, or opens it on
      // another block.
      const onMouseDown = (event: MouseEvent) => {
        if (!current) return;
        const target = event.target;
        if (target instanceof Node && popup?.contains(target)) return;
        if (target instanceof Element && target.closest(".drag-handle")) return;
        if (!view.isDestroyed) closeBlockMenu(view);
      };
      const onBlur = () => {
        if (current) close();
      };
      // The menu stands where the pointer opened it; the page moving under
      // it takes the block away, so the menu goes too. Scrolling inside the
      // menu (its own list) is not that.
      const onScroll = (event: Event) => {
        if (!current) return;
        const target = event.target;
        if (target instanceof Node && popup?.contains(target)) return;
        close();
      };
      document.addEventListener("mousedown", onMouseDown);
      window.addEventListener("blur", onBlur);
      window.addEventListener("scroll", onScroll, { capture: true, passive: true });

      return {
        update: () => sync(),
        destroy: () => {
          document.removeEventListener("mousedown", onMouseDown);
          window.removeEventListener("blur", onBlur);
          window.removeEventListener("scroll", onScroll, { capture: true });
          teardown();
        },
      };
    },
  });

export const BlockMenu = Extension.create({
  name: "blockMenu",

  addProseMirrorPlugins() {
    return [BlockMenuPlugin(this.editor)];
  },
});
