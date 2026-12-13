import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import getSuggestionItems from "@/features/editor/components/slash-menu/menu-items";
import { createMenuRenderer } from "@/features/editor/components/slash-menu/render-items";
import type { SlashMenuItemType } from "@/features/editor/components/slash-menu/types";

/**
 * The insert menu opened by the plus button. Unlike the slash menu it puts
 * nothing in the document: the menu is open from the caret to the caret, and
 * only what the writer types to filter the list is real text, which the
 * picked item replaces and Escape takes away again.
 */
interface PlusMenuState {
  /** Where the menu was opened. */
  from: number;
  /** Where the typed filter ends: the caret while nothing else happened. */
  to: number;
}

export const plusMenuKey = new PluginKey<PlusMenuState | null>("plus-menu");

/** Opens the menu with the caret at `pos`. */
export function openPlusMenu(view: EditorView, pos: number): void {
  // A menu that is still open goes first, filter and all, so that two never
  // overlap and nothing typed for the first one is left behind.
  closePlusMenu(view);

  const tr = view.state.tr
    .setSelection(TextSelection.create(view.state.doc, pos))
    .setMeta(plusMenuKey, { open: pos });
  view.dispatch(tr);
}

/**
 * Closes the menu. With `discard` it also takes out what was typed to filter
 * it, as long as that is still plain text on one line: once something else
 * has come to sit between the two ends (a block another writer inserted at
 * the caret, say), it is not the filter any more and stays.
 */
export function closePlusMenu(view: EditorView, discard = true): void {
  const open = plusMenuKey.getState(view.state);
  if (!open) return;

  const { doc } = view.state;
  const $from = doc.resolve(open.from);
  const $to = doc.resolve(open.to);
  const isFilter =
    open.to > open.from && $from.sameParent($to) && $from.parent.isTextblock;

  const tr = view.state.tr.setMeta(plusMenuKey, { close: true });
  if (discard && isFilter) tr.delete(open.from, open.to);
  view.dispatch(tr);
}

const rectAt = (view: EditorView, pos: number) => {
  let c: { left: number; right: number; top: number; bottom: number };
  try {
    c = view.coordsAtPos(pos);
  } catch {
    // Nothing to measure against (an editor that is not on the page, a test
    // without layout): open the menu at the top of the editor instead of
    // letting the failure escape through the editor's update.
    const box = view.dom.getBoundingClientRect?.();
    c = box
      ? { left: box.left, right: box.right, top: box.top, bottom: box.bottom }
      : { left: 0, right: 0, top: 0, bottom: 0 };
  }
  return {
    x: c.left,
    y: c.top,
    left: c.left,
    right: c.right,
    top: c.top,
    bottom: c.bottom,
    width: c.right - c.left,
    height: c.bottom - c.top,
  } as DOMRect;
};

const PlusMenuPlugin = (editor: Editor) =>
  new Plugin<PlusMenuState | null>({
    key: plusMenuKey,
    state: {
      init: () => null,
      apply(tr, prev) {
        const meta = tr.getMeta(plusMenuKey);
        if (meta?.open !== undefined) return { from: meta.open, to: meta.open };
        if (meta?.close) return null;
        if (!prev) return prev;
        return {
          from: tr.mapping.map(prev.from, -1),
          to: tr.mapping.map(prev.to, 1),
        };
      },
    },
    props: {
      handleKeyDown(view, event) {
        const open = plusMenuKey.getState(view.state);
        if (!open) return false;

        if (event.key === "Escape") {
          // Give up: the typed filter goes, and so does the menu.
          closePlusMenu(view);
          return true;
        }

        if (event.key === "Backspace" && open.to === open.from) {
          // Nothing typed yet: close, and let Backspace do its usual work.
          closePlusMenu(view);
          return false;
        }

        return false;
      },
    },
    view(view) {
      const renderer = createMenuRenderer();
      let current: PlusMenuState | null = null;
      let query = "";

      // Never dispatch from inside a view update: wait for it to finish.
      // The filter is only for the menu, so it goes when the menu is left;
      // text typed on past a space or a slash is the writer's own and stays.
      const close = (discard: boolean) =>
        queueMicrotask(() => {
          if (!view.isDestroyed) closePlusMenu(view, discard);
        });

      const propsFor = (range: PlusMenuState, text: string) => ({
        editor,
        range: { from: range.from, to: range.to },
        query: text,
        items: getSuggestionItems({ query: text, editor }),
        command: (item: SlashMenuItemType) => {
          const open = plusMenuKey.getState(view.state);
          if (!open) return;
          item.command({
            editor: editor as never,
            range: { from: open.from, to: open.to },
          });
          // The picked item has taken the place of the filter: close, but
          // delete nothing, whatever now lies between the two ends.
          if (!view.isDestroyed) closePlusMenu(view, false);
        },
        clientRect: () => rectAt(view, range.from),
      });

      const sync = () => {
        const state = view.state;
        const next = plusMenuKey.getState(state);

        if (!next) {
          if (current) {
            current = null;
            query = "";
            renderer.onExit();
          }
          return;
        }

        // The menu lives only while the caret is in what was typed for it.
        // A filter holds no space and no slash: a space means the writer has
        // moved on, a slash opens the slash menu, which takes over.
        const { selection } = state;
        const inside =
          selection.empty &&
          selection.from >= next.from &&
          selection.from <= next.to;
        const text = inside ? state.doc.textBetween(next.from, next.to) : "";
        if (!inside) {
          close(true);
          return;
        }
        if (/[\s/]/.test(text)) {
          close(false);
          return;
        }

        if (!current) {
          current = next;
          query = text;
          renderer.onStart(propsFor(next, text));
          return;
        }

        if (
          next.from !== current.from ||
          next.to !== current.to ||
          text !== query
        ) {
          current = next;
          query = text;
          renderer.onUpdate(propsFor(next, text));
        }
      };

      const onMouseDown = (event: MouseEvent) => {
        if (!current) return;
        const target = event.target;
        if (
          target instanceof Node &&
          (view.dom.contains(target) || renderer.isInside(target))
        ) {
          return;
        }
        close(true);
      };
      // The menu stands on its line; the page moving under it takes the
      // line away, so the menu goes too. Scrolling inside the menu (its own
      // list) is not that.
      const onScroll = (event: Event) => {
        if (!current) return;
        const target = event.target;
        if (target instanceof Node && renderer.isInside(target)) return;
        close(true);
      };
      document.addEventListener("mousedown", onMouseDown);
      window.addEventListener("scroll", onScroll, { capture: true, passive: true });

      return {
        update: () => sync(),
        destroy: () => {
          document.removeEventListener("mousedown", onMouseDown);
          window.removeEventListener("scroll", onScroll, { capture: true });
          if (current) renderer.onExit();
        },
      };
    },
  });

export const PlusMenu = Extension.create({
  name: "plusMenu",

  addProseMirrorPlugins() {
    return [PlusMenuPlugin(this.editor)];
  },
});
