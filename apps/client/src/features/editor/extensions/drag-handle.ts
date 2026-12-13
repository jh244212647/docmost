import { Extension } from "@tiptap/core";
import {
  NodeSelection,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
} from "@tiptap/pm/state";
import { Fragment, Slice } from "@tiptap/pm/model";
import { blockHandleIcon } from "./block-handle-icon";
import type { Node, ResolvedPos } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";
import { hasTabsBlock } from "@docmost/editor-ext";

const LIST_ITEM_TYPES = new Set(["listItem", "taskItem"]);

/** The handle's size, and the space between it and the block it belongs to. */
const HANDLE_WIDTH = 42;
const HANDLE_HEIGHT = 26;
const HANDLE_GAP = 6;

export interface GlobalDragHandleOptions {
  /**
   * The width of the drag handle
   */
  dragHandleWidth: number;

  /**
   * The treshold for scrolling
   */
  scrollThreshold: number;

  /*
   * The css selector to query for the drag handle. (eg: '.custom-handle').
   * If handle element is found, that element will be used as drag handle. If not, a default handle will be created
   */
  dragHandleSelector?: string;

  /**
   * Tags to be excluded for drag handle
   */
  excludedTags: string[];

  /**
   * Custom nodes to be included for drag handle
   */
  customNodes: string[];

  atomNodes: string[];

  /**
   * Opens the insert menu with the caret at `pos`, for the plus button.
   * Without it the plus button does nothing.
   */
  openPlusMenu?: (view: EditorView, pos: number) => void;

  /**
   * Opens the block menu for the block at `pos`, at the pointer or beside
   * the grip; a second call for the block the menu is already open for
   * closes it. Without it the grip only drags, and a right click keeps the
   * browser's own menu.
   */
  openBlockMenu?: (
    view: EditorView,
    pos: number,
    anchor: { x: number; y: number; grip?: { left: number; top: number; height: number } },
  ) => void;
}
function absoluteRect(node: Element) {
  const data = node.getBoundingClientRect();
  const modal = node.closest('[role="dialog"]');

  if (modal && window.getComputedStyle(modal).transform !== "none") {
    const modalRect = modal.getBoundingClientRect();

    return {
      top: data.top - modalRect.top,
      left: data.left - modalRect.left,
      width: data.width,
    };
  }
  return {
    top: data.top,
    left: data.left,
    width: data.width,
  };
}

function nodeDOMAtCoords(
  coords: { x: number; y: number },
  options: GlobalDragHandleOptions,
  view: EditorView,
) {
  // Custom nodes (transclusion, …) render via tiptap's React node-view
  // renderer, which emits `class="react-renderer node-${name}"` on the
  // live wrapper — the `data-type` attribute is for static HTML
  // serialization only. Match both so we cover live and parsed DOM.
  // Inside a custom node, also match plain `p` so the first paragraph
  // (which doesn't match `:not(:first-child)`) still gets its own
  // handle; only hovers on the custom node's padding/border fall
  // through to the wrapper.
  const customSelectors = options.customNodes.flatMap((node) => [
    `[data-type=${node}]`,
    `.node-${node}`,
  ]);
  const customParagraphSelectors = options.customNodes.flatMap((node) => [
    `[data-type=${node}] p`,
    `.node-${node} p`,
  ]);
  const atomSelectors = options.atomNodes.flatMap((node) => [
    `[data-type=${node}]`,
    `.node-${node}`,
  ]);

  const selectors = [
    "li",
    "p:not(:first-child)",
    "pre",
    "blockquote",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    // Tables nested in another block (toggle, transclusion, …) have a
    // wrapper that isn't a direct child of .ProseMirror, so the
    // parent-check below skips it. Match the wrapper explicitly so the
    // handle shows up even with empty cells.
    ".tableWrapper",
    ...customParagraphSelectors,
    ...customSelectors,
    ...atomSelectors,
  ].join(", ");
  const found = document
    .elementsFromPoint(coords.x, coords.y)
    .find((elem: Element) => {
      // Skip elements that belong to a nested editor (e.g. transclusion
      // references render their own ProseMirror instance). Only consider
      // elements whose closest editor is this host view.
      if (elem.closest(".ProseMirror") !== view.dom) return false;
      return (
        elem.parentElement?.matches?.(".ProseMirror") ||
        elem.matches(selectors)
      );
    });
  if (found && atomSelectors.length > 0) {
    const atomWrapper = found.closest(atomSelectors.join(", "));
    if (atomWrapper) return atomWrapper;
  }
  return found;
}
function nodePosAtDOM(
  node: Element,
  view: EditorView,
  options: GlobalDragHandleOptions,
) {
  const boundingRect = node.getBoundingClientRect();
  const left = boundingRect.left + 50 + options.dragHandleWidth;

  // The first line of the block, one pixel below its top edge. A block that
  // is a line itself (a divider) has nothing there: the position found is
  // not inside any block, which the editor reports as -1. So the middle of
  // the box is tried as well; without this the plus button next to a divider
  // does nothing.
  const firstLine = view.posAtCoords({ left, top: boundingRect.top + 1 })
    ?.inside;
  if (firstLine != null && firstLine >= 0) return firstLine;

  return view.posAtCoords({
    left,
    top: boundingRect.top + boundingRect.height / 2,
  })?.inside;
}

function isCustomNodeDOM(
  elem: Element | null | undefined,
  options: GlobalDragHandleOptions,
): boolean {
  if (!elem) return false;
  for (const name of [...options.customNodes, ...options.atomNodes]) {
    if (
      elem.getAttribute("data-type") === name ||
      elem.classList.contains(`node-${name}`)
    ) {
      return true;
    }
  }
  return false;
}

function getDirectTarget($pos: ResolvedPos, ancestorDepth: number) {
  const ancestor = $pos.node(ancestorDepth);

  if (ancestor.childCount === 0) return null;

  if ($pos.depth > ancestorDepth) {
    const childDepth = ancestorDepth + 1;
    return {
      pos: $pos.before(childDepth),
      node: $pos.node(childDepth),
    };
  }

  const index = $pos.index(ancestorDepth);
  const childIndex = Math.min(index, ancestor.childCount - 1);
  if (childIndex < 0) return null;

  return {
    pos: $pos.posAtIndex(childIndex, ancestorDepth),
    node: ancestor.child(childIndex),
  };
}

type DragSource = { from: number; to: number; node: Node };

function resolveMoveSource(
  view: EditorView,
  hint: DragSource | null,
): DragSource | null {
  const { state } = view;

  if (hint) {
    const current = state.doc.nodeAt(hint.from);
    if (current?.eq(hint.node)) return hint;
  }

  if (state.selection instanceof NodeSelection) {
    return {
      from: state.selection.from,
      to: state.selection.from + state.selection.node.nodeSize,
      node: state.selection.node,
    };
  }

  return null;
}

function moveNodeWithinTabPanel(
  view: EditorView,
  dropPos: number,
  source: DragSource,
): boolean {
  const { state } = view;
  const { from: sourceFrom, to: sourceTo, node: sourceNode } = source;

  const $drop = state.doc.resolve(dropPos);
  const panelDepth = $drop.depth;

  if (dropPos > sourceFrom && dropPos < sourceTo) return false;

  let insertPos: number;
  const target = getDirectTarget($drop, panelDepth);
  if (!target) {
    insertPos = $drop.start(panelDepth);
  } else {
    const targetStart = target.pos;
    const targetEnd = targetStart + target.node.nodeSize;
    const midpoint = (targetStart + targetEnd) / 2;
    insertPos = dropPos >= midpoint ? targetEnd : targetStart;
  }

  // Already in place.
  if (insertPos === sourceFrom || insertPos === sourceTo) return false;

  const tr = state.tr;
  tr.delete(sourceFrom, sourceTo);

  const insertAt = tr.mapping.map(insertPos, -1);
  const $insert = tr.doc.resolve(insertAt);
  const index = $insert.index();

  if (!$insert.parent.canReplace(index, index, Fragment.from(sourceNode))) {
    return false;
  }

  tr.insert(insertAt, sourceNode);

  const $placed = tr.doc.resolve(
    Math.min(insertAt, tr.doc.content.size),
  );
  tr.setSelection(Selection.near($placed));
  tr.scrollIntoView();

  view.dispatch(tr);
  return true;
}

const NON_PROMOTABLE_PARENTS = new Set([
  "tabs",
  "tab",
  "tabPanel",
  "detailsContent",
]);

function calcNodePos(pos: number, view: EditorView) {
  const $pos = view.state.doc.resolve(pos);
  let nodePos = pos;
  if ($pos.depth > 1 && !NON_PROMOTABLE_PARENTS.has($pos.node($pos.depth).type.name))
    nodePos = $pos.before($pos.depth);
  // a toggle's title and body only move with the whole toggle
  const $node = view.state.doc.resolve(nodePos);
  return $node.parent.type.name === "details" ? $node.before() : nodePos;
}

// completes a node a drag cut through, adding what its schema needs at each cut edge
function closeNode(node: Node, openStart: number, openEnd: number): Node | null {
  if (openStart <= 0 && openEnd <= 0) return node;
  let content = node.content;
  const lastIndex = content.childCount - 1;
  if (lastIndex === 0) {
    const only = closeNode(content.child(0), openStart - 1, openEnd - 1);
    if (!only) return null;
    content = Fragment.from(only);
  } else if (lastIndex > 0) {
    const first = closeNode(content.child(0), openStart - 1, 0);
    const last = closeNode(content.child(lastIndex), 0, openEnd - 1);
    if (!first || !last) return null;
    content = content.replaceChild(0, first).replaceChild(lastIndex, last);
  }
  return node.type.createAndFill(node.attrs, content, node.marks);
}

// a drag from a toggle's title into its body would drop the title and body without their toggle
function closeCutToggle(slice: Slice): Slice | null {
  let { content, openStart, openEnd } = slice;
  while (content.childCount === 1 && openStart > 0 && openEnd > 0) {
    const node = content.child(0);
    if (node.type.name === "details" && node.childCount > 1) {
      const toggle = closeNode(node, openStart, openEnd);
      return toggle ? new Slice(Fragment.from(toggle), 0, 0) : null;
    }
    content = node.content;
    openStart--;
    openEnd--;
  }
  return slice;
}

export function DragHandlePlugin(
  options: GlobalDragHandleOptions & { pluginKey: string },
) {
  let listType = "";
  let dragSource: DragSource | null = null;

  function handleDragStart(event: DragEvent, view: EditorView) {
    view.focus();

    if (!event.dataTransfer) return;

    const node = nodeDOMAtCoords(
      {
        x: event.clientX + 50 + options.dragHandleWidth,
        y: event.clientY,
      },
      options,
      view,
    );

    if (!(node instanceof Element)) return;

    // ProseMirror never sees the end of a drag that starts on the handle
    document.addEventListener(
      "dragend",
      () => {
        dragSource = null;
        view.dragging = null;
      },
      { once: true },
    );

    let draggedNodePos = nodePosAtDOM(node, view, options);
    if (draggedNodePos == null || draggedNodePos < 0) return;
    draggedNodePos = calcNodePos(draggedNodePos, view);

    const { from, to } = view.state.selection;
    const diff = from - to;

    const fromSelectionPos = calcNodePos(from, view);
    let differentNodeSelected = false;

    const nodePos = view.state.doc.resolve(fromSelectionPos);

    if (nodePos.node().type.name === "doc") differentNodeSelected = true;
    else {
      const nodeSelection = NodeSelection.create(
        view.state.doc,
        nodePos.before(),
      );

      // Check if the node where the drag event started is part of the current selection
      differentNodeSelected = !(
        draggedNodePos + 1 >= nodeSelection.$from.pos &&
        draggedNodePos <= nodeSelection.$to.pos
      );
    }
    let selection = view.state.selection;
    if (
      !differentNodeSelected &&
      diff !== 0 &&
      !(view.state.selection instanceof NodeSelection)
    ) {
      const endSelection = NodeSelection.create(view.state.doc, to - 1);
      selection = TextSelection.create(
        view.state.doc,
        draggedNodePos,
        endSelection.$to.pos,
      );
    } else {
      selection = NodeSelection.create(view.state.doc, draggedNodePos);

      const $sel = view.state.doc.resolve(selection.from);

      if (isCustomNodeDOM(node, options)) {
        // The drag landed on a custom-node container (transclusion etc.).
        // Walk up to the matching node so the drag moves the whole
        // container, not whatever inner element the click landed on.
        // tabs structure is listed only so panel paragraphs get a handle
        const customTypes = new Set(
          [...options.customNodes, ...options.atomNodes].filter(
            (name) => !NON_PROMOTABLE_PARENTS.has(name),
          ),
        );
        if (!customTypes.has((selection as NodeSelection).node.type.name)) {
          for (let d = $sel.depth; d > 0; d--) {
            if (customTypes.has($sel.node(d).type.name)) {
              selection = NodeSelection.create(
                view.state.doc,
                $sel.before(d),
              );
              break;
            }
          }
        }
      } else {
        // If the selected node lives inside a table (at any nesting
        // depth), promote to the whole table — the global drag handle is
        // meant to move the table as a single block, not a row/cell. The
        // earlier tableRow-only check only worked when the table sat at
        // the doc root; once wrapped in another node (toggle, layout,
        // etc.) the selection lands on a cell/paragraph and that check
        // never fired.
        let tableDepth = -1;
        for (let d = $sel.depth; d > 0; d--) {
          if ($sel.node(d).type.name === "table") {
            tableDepth = d;
            break;
          }
        }
        if (tableDepth > 0) {
          selection = NodeSelection.create(
            view.state.doc,
            $sel.before(tableDepth),
          );
        } else if ((selection as NodeSelection).node.type.isInline) {
          // Inline node (e.g. mention): walk up to the parent block.
          selection = NodeSelection.create(view.state.doc, $sel.before());
        }
      }
    }
    view.dispatch(view.state.tr.setSelection(selection));
    dragSource =
      view.state.selection instanceof NodeSelection
        ? {
            from: view.state.selection.from,
            to: view.state.selection.to,
            node: view.state.selection.node,
          }
        : null;

    // If the selected node is a list item, we need to save the type of the wrapping list e.g. OL or UL
    if (
      view.state.selection instanceof NodeSelection &&
      view.state.selection.node.type.name === "listItem"
    ) {
      listType = node.parentElement!.tagName;
    }

    const slice = view.state.selection.content();
    const { dom, text } = view.serializeForClipboard(slice);

    event.dataTransfer.clearData();
    event.dataTransfer.setData("text/html", dom.innerHTML);
    event.dataTransfer.setData("text/plain", text);
    event.dataTransfer.effectAllowed = "move";

    const previewTemplate =
      node.querySelector<HTMLElement>("[data-drag-preview]");
    if (previewTemplate) {
      const preview = previewTemplate.cloneNode(true) as HTMLElement;
      preview.removeAttribute("hidden");
      preview.style.position = "fixed";
      preview.style.top = "0";
      preview.style.left = "-10000px";
      preview.style.pointerEvents = "none";
      document.body.appendChild(preview);
      event.dataTransfer.setDragImage(preview, 0, 0);
      document.addEventListener("dragend", () => preview.remove(), {
        once: true,
      });
    } else {
      event.dataTransfer.setDragImage(node, 0, 0);
    }

    view.dragging = { slice, move: event.ctrlKey };
  }

  let dragHandleElement: HTMLElement | null = null;
  let plusHandleElement: HTMLElement | null = null;
  // The block the pointer is over, kept so the plus button knows where to
  // insert without having to hit-test the click position again.
  let hoveredNode: Element | null = null;

  // The block's own icon and the grip, which sit side by side in the handle.
  const typeElement = document.createElement("span");
  typeElement.className = "drag-handle-type";
  const gripElement = document.createElement("span");
  gripElement.className = "drag-handle-grip";

  /** Shows the icon of the kind of block the handle is over. */
  function setHandleType(block: Node | null, dom: Element) {
    const icon = blockHandleIcon(block, dom);
    if (dragHandleElement?.dataset.blockType === icon.key) return;
    if (dragHandleElement) dragHandleElement.dataset.blockType = icon.key;
    typeElement.style.backgroundColor = icon.color;
    typeElement.innerHTML = icon.svg;
  }

  function hideDragHandle() {
    if (dragHandleElement) {
      dragHandleElement.classList.add("hide");
    }
    if (plusHandleElement) {
      plusHandleElement.classList.add("hide");
    }
    hoveredNode = null;
  }

  /**
   * A block with something in it shows its grip, which opens the block
   * menu and drags the block. An empty line shows the plus instead, which
   * opens the insert menu. As in the reference, the two never show together.
   */
  function showDragHandle(emptyLine: boolean) {
    if (dragHandleElement) {
      dragHandleElement.classList.toggle("hide", emptyLine);
    }
    if (plusHandleElement) {
      plusHandleElement.classList.toggle("hide", !emptyLine);
    }
  }

  /** An empty paragraph, or a list item that holds nothing but one. */
  function isEmptyLine(node: Node | null | undefined): boolean {
    if (!node) return false;
    if (node.type.name === "paragraph") return node.content.size === 0;
    if (LIST_ITEM_TYPES.has(node.type.name)) {
      const only = node.firstChild;
      return (
        node.childCount === 1 &&
        only?.type.name === "paragraph" &&
        only.content.size === 0
      );
    }
    return false;
  }

  /**
   * Opens the insert menu for the hovered block, with the caret at the start
   * of the block itself when it holds text or is a list item, otherwise in a
   * new paragraph right after it. Nothing is inserted to open the menu: it
   * opens on the caret.
   */
  function openInsertMenu(view: EditorView) {
    const node = hoveredNode;
    if (!node || !view.editable) return;

    let pos = nodePosAtDOM(node, view, options);
    if (pos == null || pos < 0) return;
    pos = calcNodePos(pos, view);

    const { state } = view;

    // A block inside a table adds below the whole table, not inside a cell.
    const $pos = state.doc.resolve(pos);
    for (let depth = $pos.depth; depth > 0; depth--) {
      if ($pos.node(depth).type.name === "table") {
        pos = $pos.before(depth);
        break;
      }
    }

    const block = state.doc.nodeAt(pos);
    if (!block) return;

    let tr = state.tr;
    let caret: number;
    if (block.isTextblock && !block.type.spec.code) {
      // Start of the text block. Code blocks are left alone: the slash menu
      // is disabled inside them, so a slash there would just sit there.
      caret = pos + 1;
    } else if (
      LIST_ITEM_TYPES.has(block.type.name) &&
      block.firstChild?.isTextblock
    ) {
      // Start of the list item's first paragraph.
      caret = pos + 2;
    } else {
      const paragraphType = state.schema.nodes.paragraph;
      const insertPos = pos + block.nodeSize;
      const $insert = state.doc.resolve(insertPos);
      if (
        !paragraphType ||
        !$insert.parent.canReplaceWith(
          $insert.index(),
          $insert.index(),
          paragraphType,
        )
      ) {
        return;
      }
      tr = tr.insert(insertPos, paragraphType.create());
      caret = insertPos + 1;
    }

    tr = tr.setSelection(TextSelection.create(tr.doc, caret));
    // the new paragraph, when one was needed, goes in before the menu opens
    if (tr.docChanged) view.dispatch(tr);
    options.openPlusMenu?.(view, caret);
    view.focus();
  }

  /** The document node of the block the element stands for. */
  function blockNodeAt(node: Element, view: EditorView): Node | null {
    const pos = blockPosOfNode(view, node);
    return pos == null ? null : view.state.doc.nodeAt(pos);
  }

  function blockPosOfNode(view: EditorView, node: Element): number | null {
    let pos = nodePosAtDOM(node, view, options);
    if (pos == null || pos < 0) return null;
    pos = calcNodePos(pos, view);

    // A position inside a top-level block (in its text) is not the block's
    // own: it is where the block starts.
    const at = view.state.doc.nodeAt(pos);
    if (!at || at.isInline) {
      const $inside = view.state.doc.resolve(pos);
      if ($inside.depth === 0) return null;
      pos = $inside.before($inside.depth);
    }

    const $pos = view.state.doc.resolve(pos);
    for (let depth = $pos.depth; depth > 0; depth--) {
      if ($pos.node(depth).type.name === "table") return $pos.before(depth);
    }
    return pos;
  }

  /**
   * The position of the block under the pointer, the way the drag handle
   * takes it: the list item, not the line; the toggle, not its title; the
   * whole table, not the cell. Null when the pointer is not on a block.
   */
  function blockPosAtCoords(
    view: EditorView,
    coords: { x: number; y: number },
  ): number | null {
    const node = nodeDOMAtCoords(coords, options, view);
    if (!(node instanceof Element)) return null;

    const excludedTagList = options.excludedTags.concat(["ol", "ul"]).join(", ");
    if (
      node.matches(excludedTagList) ||
      node.matches(".not-draggable-match") ||
      node.closest(".not-draggable")
    ) {
      return null;
    }
    return blockPosOfNode(view, node);
  }

  function hideHandleOnEditorOut(event: MouseEvent) {
    if (event.target instanceof Element) {
      // Check if the relatedTarget class is still inside the editor
      const relatedTarget = event.relatedTarget as HTMLElement;
      const isInsideEditor =
        relatedTarget?.classList.contains("tiptap") ||
        relatedTarget?.classList.contains("drag-handle") ||
        relatedTarget?.classList.contains("plus-handle");

      if (isInsideEditor) return;
    }
    hideDragHandle();
  }

  return new Plugin({
    key: new PluginKey(options.pluginKey),
    view: (view) => {
      const handleBySelector = options.dragHandleSelector
        ? document.querySelector<HTMLElement>(options.dragHandleSelector)
        : null;
      dragHandleElement = handleBySelector ?? document.createElement("div");
      dragHandleElement.draggable = true;
      dragHandleElement.dataset.dragHandle = "";
      dragHandleElement.classList.add("drag-handle");

      // The block's own icon and the grip, side by side in the handle.
      dragHandleElement.append(typeElement, gripElement);

      function onDragHandleDrag(e: DragEvent) {
        hideDragHandle();
        if (!e.clientY) return;
        const scrollY = window.scrollY;
        if (e.clientY < options.scrollThreshold) {
          window.scrollTo({ top: scrollY - 30, behavior: "smooth" });
        } else if (window.innerHeight - e.clientY < options.scrollThreshold) {
          window.scrollTo({ top: scrollY + 30, behavior: "smooth" });
        }
      }

      function onDragHandleDragStart(e: DragEvent) {
        handleDragStart(e, view);
        document.addEventListener("dragover", onDragHandleDrag, true);
      }

      function onDragHandleDragEnd() {
        document.removeEventListener("dragover", onDragHandleDrag, true);
      }

      dragHandleElement.addEventListener("dragstart", onDragHandleDragStart);
      dragHandleElement.addEventListener("dragend", onDragHandleDragEnd);

      plusHandleElement = document.createElement("div");
      plusHandleElement.classList.add("plus-handle", "hide");
      plusHandleElement.dataset.plusHandle = "";
      plusHandleElement.setAttribute("role", "button");
      plusHandleElement.setAttribute("aria-label", "Insert block");

      function onPlusHandleMouseDown(e: MouseEvent) {
        // Prevent the default so the editor keeps its selection and focus.
        e.preventDefault();
        e.stopPropagation();
        openInsertMenu(view);
      }

      plusHandleElement.addEventListener("mousedown", onPlusHandleMouseDown);

      /** The block the handle belongs to: it sits to the left of it. */
      function handleBlockPos(): number | null {
        if (!dragHandleElement) return null;
        const rect = dragHandleElement.getBoundingClientRect();
        return (
          blockPosAtCoords(view, {
            x: rect.left + 50 + options.dragHandleWidth,
            y: rect.top + rect.height / 2,
          }) ?? (hoveredNode ? blockPosOfNode(view, hoveredNode) : null)
        );
      }

      // A click on the grip opens the block menu at the grip, and closes it
      // again. A drag moves the block and does not open anything: the
      // browser sends no click after a drag.
      function onDragHandleClick(e: MouseEvent) {
        if (!view.editable || !options.openBlockMenu || !dragHandleElement) return;
        const pos = handleBlockPos();
        if (pos == null) return;
        e.preventDefault();
        e.stopPropagation();
        // The menu stands to the left of the grip, level with its middle.
        const rect = dragHandleElement.getBoundingClientRect();
        options.openBlockMenu(view, pos, {
          x: rect.left,
          y: rect.top,
          grip: { left: rect.left, top: rect.top, height: rect.height },
        });
      }

      function onDragHandleContextMenu(e: MouseEvent) {
        if (!view.editable || !options.openBlockMenu) return;
        const pos = handleBlockPos();
        if (pos == null) return;
        e.preventDefault();
        e.stopPropagation();
        options.openBlockMenu(view, pos, { x: e.clientX, y: e.clientY });
      }

      // The editor keeps the focus and its selection when the grip is
      // pressed: a click opens a menu on the block, it does not take the
      // caret out of the document.
      function onDragHandleMouseDown(e: MouseEvent) {
        e.preventDefault();
      }

      dragHandleElement.addEventListener("mousedown", onDragHandleMouseDown);
      dragHandleElement.addEventListener("click", onDragHandleClick);
      dragHandleElement.addEventListener("contextmenu", onDragHandleContextMenu);

      hideDragHandle();

      if (!handleBySelector) {
        view?.dom?.parentElement?.appendChild(dragHandleElement);
      }
      view?.dom?.parentElement?.appendChild(plusHandleElement);
      view?.dom?.parentElement?.addEventListener(
        "mouseout",
        hideHandleOnEditorOut,
      );

      // The handle stands where the pointer left it. When the page moves
      // under the pointer the block it belongs to is no longer there, so it
      // goes; it comes back with the next move of the pointer over a block.
      window.addEventListener("scroll", hideDragHandle, {
        capture: true,
        passive: true,
      });

      return {
        destroy: () => {
          if (!handleBySelector) {
            dragHandleElement?.remove?.();
          }
          onDragHandleDragEnd()
          dragHandleElement?.removeEventListener(
            "dragend",
            onDragHandleDragEnd,
          );
          dragHandleElement?.removeEventListener(
            "mousedown",
            onDragHandleMouseDown,
          );
          dragHandleElement?.removeEventListener("click", onDragHandleClick);
          dragHandleElement?.removeEventListener(
            "contextmenu",
            onDragHandleContextMenu,
          );
          dragHandleElement?.removeEventListener(
            "dragstart",
            onDragHandleDragStart,
          );
          dragHandleElement = null;
          plusHandleElement?.removeEventListener(
            "mousedown",
            onPlusHandleMouseDown,
          );
          plusHandleElement?.remove();
          plusHandleElement = null;
          window.removeEventListener("scroll", hideDragHandle, {
            capture: true,
          });
          view?.dom?.parentElement?.removeEventListener(
            "mouseout",
            hideHandleOnEditorOut,
          );
        },
      };
    },
    props: {
      handleDOMEvents: {
        mousemove: (view, event) => {
          if (!view.editable) {
            return;
          }

          const node = nodeDOMAtCoords(
            {
              x: event.clientX + 50 + options.dragHandleWidth,
              y: event.clientY,
            },
            options,
            view,
          );

          const notDragging = node?.closest(".not-draggable");
          const notDraggingMatch = node?.matches(".not-draggable-match");
          const excludedTagList = options.excludedTags
            .concat(["ol", "ul"])
            .join(", ");

          if (
            !(node instanceof Element) ||
            node.matches(excludedTagList) ||
            notDragging ||
            notDraggingMatch
          ) {
            hideDragHandle();
            return;
          }

          hoveredNode = node;
          const block = blockNodeAt(node, view);
          const emptyLine = isEmptyLine(block);
          setHandleType(block, node);

          const isCustomNode = isCustomNodeDOM(node, options);

          // Custom nodes pin the handle to the inner NodeViewWrapper's top-left:
          // the natural anchor sits in transient/empty space outside the visible block.
          if (isCustomNode) {
            // tiptap React node-views emit an outer `.react-renderer` whose first
            // child is the visible NodeViewWrapper; walk to that outer first since
            // `node` may be either the outer or an inner element with data-type.
            const rendererOuter =
              (node.closest(".react-renderer") as HTMLElement | null) ?? node;
            const inner =
              (rendererOuter.firstElementChild as HTMLElement | null) ??
              rendererOuter;
            // A wrapper that reaches left of its renderer is a gutter kept
            // for the handle, not part of the block.
            const box =
              absoluteRect(inner).left < absoluteRect(rendererOuter).left
                ? rendererOuter
                : inner;
            const boxRect = absoluteRect(box);
            if (!dragHandleElement) return;
            // Beside the block, level with its top, as in Feishu; in its
            // corner only where there is no page left for the handle.
            const beside = boxRect.left - HANDLE_WIDTH - HANDLE_GAP;
            const inside = beside < 0;
            dragHandleElement.style.left = `${inside ? boxRect.left + 4 : beside}px`;
            dragHandleElement.style.top = `${boxRect.top + (inside ? 4 : 0)}px`;
            if (plusHandleElement) {
              plusHandleElement.style.left = `${inside ? boxRect.left + 4 : beside}px`;
              plusHandleElement.style.top = `${boxRect.top + (inside ? 4 : 1)}px`;
            }
            showDragHandle(emptyLine);
            return;
          }

          const compStyle = window.getComputedStyle(node);
          const parsedLineHeight = parseInt(compStyle.lineHeight, 10);
          const lineHeight = isNaN(parsedLineHeight)
            ? parseInt(compStyle.fontSize) * 1.2
            : parsedLineHeight;
          const paddingTop = parseInt(compStyle.paddingTop, 10);

          const rect = absoluteRect(node);

          rect.top += (lineHeight - HANDLE_HEIGHT) / 2;
          rect.top += paddingTop;
          // Li markers
          if (node.matches("ul:not([data-type=taskList]) li, ol li")) {
            rect.left -= options.dragHandleWidth;
          }
          // Tables: clear the table's own row-drag handle so the two
          // grips don't stack on each other. `nodeDOMAtCoords` returns
          // the wrapper for top-level hovers (wrapper is direct child of
          // .ProseMirror) and a descendant for deeper hovers — cover both.
          if (node.closest(".tableWrapper")) {
            rect.left -= options.dragHandleWidth;
          }
          rect.width = options.dragHandleWidth;

          if (!dragHandleElement) return;

          // The handle stands off the text it belongs to, as in Feishu.
          dragHandleElement.style.left = `${rect.left - rect.width - HANDLE_WIDTH - HANDLE_GAP}px`;
          dragHandleElement.style.top = `${rect.top}px`;
          if (plusHandleElement) {
            // 24px wide, with its right edge where the handle's is
            plusHandleElement.style.left = `${rect.left - rect.width - HANDLE_GAP - 24}px`;
            plusHandleElement.style.top = `${rect.top}px`;
          }
          showDragHandle(emptyLine);
        },
        keydown: () => {
          hideDragHandle();
        },
        // A right click on a block opens the block menu. A right click on
        // selected text, or in a field of a block's own editor, keeps the
        // browser's menu.
        contextmenu: (view, event) => {
          if (!view.editable || !options.openBlockMenu) return false;

          const target = event.target;
          if (!(target instanceof Element)) return false;
          if (target.closest(".ProseMirror") !== view.dom) return false;
          const editable = target.closest('[contenteditable="true"]');
          if (
            target.closest("input, textarea") ||
            (editable && editable !== view.dom)
          ) {
            return false;
          }
          const { selection } = view.state;
          if (selection instanceof TextSelection && !selection.empty) {
            return false;
          }

          const pos = blockPosAtCoords(view, {
            x: event.clientX,
            y: event.clientY,
          });
          if (pos == null) return false;

          event.preventDefault();
          options.openBlockMenu(view, pos, {
            x: event.clientX,
            y: event.clientY,
          });
          return true;
        },
        mousewheel: () => {
          hideDragHandle();
        },
        // dragging class is used for CSS
        dragstart: (view) => {
          view.dom.classList.add("dragging");
          dragSource = null;
        },
        drop: (view, event) => {
          view.dom.classList.remove("dragging");
          hideDragHandle();
          if (view.dragging) {
            const slice = closeCutToggle(view.dragging.slice);
            if (!slice) {
              event.preventDefault();
              view.dragging = null;
              return true;
            }
            if (slice !== view.dragging.slice) {
              view.dragging = { ...view.dragging, slice };
            }
          }
          let droppedNode: Node | null = null;
          const dropPos = view.posAtCoords({
            left: event.clientX,
            top: event.clientY,
          });

          if (!dropPos) return;

          if (view.state.selection instanceof NodeSelection) {
            droppedNode = view.state.selection.node;
          }
          if (!droppedNode) return;

          const resolvedPos = view.state.doc.resolve(dropPos.pos);

          const isDroppedInsideList =
            resolvedPos.parent.type.name === "listItem";

          const isDroppedInsideTabPanel =
            resolvedPos.parent.type.name === "tabPanel";

          if (isDroppedInsideTabPanel && view.dragging) {
            // view.dragging.node is set at runtime but missing from its type
            const { node: dragged } = view.dragging as { node?: NodeSelection };
            const source = resolveMoveSource(
              view,
              dragged
                ? { from: dragged.from, to: dragged.to, node: dragged.node }
                : dragSource,
            );
            // tabs don't nest, so a dragged tabs block stays where it was
            const moved =
              source && !hasTabsBlock(Fragment.from(source.node))
                ? moveNodeWithinTabPanel(view, dropPos.pos, source)
                : false;
            // even when not moved swallow the drop so ProseMirror doesn't insert a copy.
            event.preventDefault();
            view.dragging = null;
            dragSource = null;
            return moved;
          }

          // If the selected node is a list item and is not dropped inside a list, we need to wrap it inside <ol> tag otherwise ol list items will be transformed into ul list item when dropped
          if (
            view.state.selection instanceof NodeSelection &&
            view.state.selection.node.type.name === "listItem" &&
            !isDroppedInsideList &&
            listType == "OL"
          ) {
            const newList = view.state.schema.nodes.orderedList?.createAndFill(
              null,
              droppedNode,
            );
            const slice = new Slice(Fragment.from(newList), 0, 0);
            view.dragging = { slice, move: event.ctrlKey };
          }
        },
        dragend: (view) => {
          view.dom.classList.remove("dragging");
          dragSource = null;
        },
      },
    },
  });
}

const GlobalDragHandle = Extension.create({
  name: "globalDragHandle",

  addOptions() {
    return {
      dragHandleWidth: 20,
      scrollThreshold: 100,
      dragHandleSelector: undefined,
      excludedTags: [],
      customNodes: [],
      atomNodes: [],
      openPlusMenu: undefined,
      openBlockMenu: undefined,
    };
  },

  addProseMirrorPlugins() {
    return [
      DragHandlePlugin({
        pluginKey: "globalDragHandle",
        dragHandleWidth: this.options.dragHandleWidth,
        scrollThreshold: this.options.scrollThreshold,
        dragHandleSelector: this.options.dragHandleSelector,
        excludedTags: this.options.excludedTags,
        customNodes: this.options.customNodes,
        atomNodes: this.options.atomNodes,
        openPlusMenu: this.options.openPlusMenu,
        openBlockMenu: this.options.openBlockMenu,
      }),
    ];
  },
});

export default GlobalDragHandle;
