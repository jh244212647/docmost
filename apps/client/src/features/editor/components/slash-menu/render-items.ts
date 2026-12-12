import { ReactRenderer, useEditor } from "@tiptap/react";
import type { EditorView } from "@tiptap/pm/view";
import CommandList from "@/features/editor/components/slash-menu/command-list";
import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
} from "@floating-ui/dom";

export interface MenuRendererProps {
  editor: ReturnType<typeof useEditor>;
  range: { from: number; to: number };
  query: string;
  items: unknown;
  command: (item: any) => void;
  clientRect: () => DOMRect;
}

/**
 * Mounts the insert menu in a floating element and keeps it under its
 * anchor. Shared by the slash menu and the plus button's menu.
 */
export const createMenuRenderer = () => {
  let component: ReactRenderer | null = null;
  let popup: HTMLElement | null = null;
  let cleanup: (() => void) | null = null;
  let getReferenceClientRect: (() => DOMRect) | null = null;

  const updatePosition = () => {
    if (!popup || !getReferenceClientRect) return;

    // @ts-ignore
    const rect = getReferenceClientRect();

    computePosition({ getBoundingClientRect: () => rect }, popup, {
      placement: "bottom-start",
      middleware: [offset(0), flip(), shift()],
    }).then(({ x, y }) => {
      if (popup) {
        popup.style.left = `${x}px`;
        popup.style.top = `${y}px`;
      }
    });
  };

  return {
    onStart: (props: MenuRendererProps) => {
      component = new ReactRenderer(CommandList, {
        props,
        editor: props.editor,
      });

      if (!props.clientRect) {
        return;
      }

      getReferenceClientRect = props.clientRect;

      popup = document.createElement("div");
      popup.style.zIndex = "199";
      popup.style.position = "absolute";
      // At its anchor from the first moment: a popup left at the top of the
      // page while its position is worked out is something the browser can
      // scroll to.
      const anchor = getReferenceClientRect();
      popup.style.top = `${anchor.bottom + window.scrollY}px`;
      popup.style.left = `${anchor.left + window.scrollX}px`;

      document.body.appendChild(popup);
      popup.appendChild(component.element);

      cleanup = autoUpdate(
        // @ts-ignore
        {
          getBoundingClientRect: () => {
            return getReferenceClientRect
              ? getReferenceClientRect()
              : new DOMRect();
          },
        },
        popup,
        updatePosition,
      );
    },
    onUpdate: (props: MenuRendererProps) => {
      component?.updateProps(props);

      if (!props.clientRect) {
        return;
      }

      getReferenceClientRect = props.clientRect;
      updatePosition();
    },
    onExit: () => {
      if (cleanup) {
        cleanup();
        cleanup = null;
      }

      if (popup) {
        popup.remove();
        popup = null;
      }

      if (component) {
        component.destroy();
        component = null;
      }
    },
    /** Whether a node is part of the menu, for outside-click detection. */
    isInside: (target: Node) => !!popup && popup.contains(target),
  };
};

/** The renderer for the slash menu, as the suggestion plugin expects it. */
const renderItems = () => {
  const renderer = createMenuRenderer();

  return {
    onStart: renderer.onStart,
    onUpdate: renderer.onUpdate,
    onKeyDown: (props: {
      event: KeyboardEvent;
      view: EditorView;
      range: { from: number; to: number };
    }) => {
      if (props.event.key === "Escape") {
        // Dismiss without leaving the trigger behind: the "/" and whatever
        // was typed to filter go out of the document.
        const { from, to } = props.range;
        const tr = props.view.state.tr;
        if (to > from) {
          tr.delete(from, to);
        }
        props.view.dispatch(tr);

        return true;
      }

      // The list handles the arrow keys and Enter itself.
      return false;
    },
    onExit: renderer.onExit,
  };
};

export default renderItems;
