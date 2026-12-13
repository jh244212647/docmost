import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { EditorContent } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { MantineProvider } from "@mantine/core";
import { Indent, UniqueID } from "@docmost/editor-ext";
import GlobalDragHandle from "./drag-handle";
import {
  BlockMenu,
  blockMenuKey,
  closeBlockMenu,
  openBlockMenu,
  toggleBlockMenu,
} from "./block-menu";

vi.mock("@/main.tsx", async () => {
  const { QueryClient } = await import("@tanstack/react-query");
  return { queryClient: new QueryClient() };
});
vi.mock("@/i18n.ts", async () => {
  const { createInstance } = await import("i18next");
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: {} });
  return { default: i18n };
});
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const shown: { message: string; color?: string }[] = [];
vi.mock("@mantine/notifications", () => ({
  notifications: {
    show: (options: { message: string; color?: string }) =>
      shown.push(options),
  },
}));

vi.mock("@/features/editor/components/video/upload-video-action.tsx", () => ({
  uploadVideoAction: vi.fn(),
}));
vi.mock(
  "@/features/editor/components/attachment/upload-attachment-action.tsx",
  () => ({ uploadAttachmentAction: vi.fn() }),
);

// The real list is for the whole editor; these are the blocks the menu
// asks for, each of which leaves a mark in the document.
vi.mock("@/features/editor/components/slash-menu/menu-items", () => ({
  default: () => ({
    basic: [
      {
        title: "Text",
        description: "",
        searchTerms: [],
        icon: () => null,
        command: ({ editor }: any) => editor.chain().focus().run(),
      },
      {
        title: "Heading 1",
        description: "",
        searchTerms: [],
        icon: () => null,
        command: ({ editor }: any) =>
          editor.chain().focus().setNode("heading", { level: 1 }).run(),
      },
      {
        title: "To-do list",
        description: "",
        searchTerms: [],
        icon: () => null,
        command: ({ editor }: any) =>
          editor.chain().focus().toggleTaskList().run(),
      },
      {
        title: "2 Columns",
        description: "",
        searchTerms: [],
        icon: () => null,
        command: ({ editor }: any) =>
          editor.chain().focus().insertContent("columns").run(),
      },
    ],
  }),
  SLASH_MENU_GROUP_LABELS: { basic: "Basic" },
}));

beforeAll(() => {
  window.matchMedia ??= (media) =>
    ({
      media,
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }) as unknown as MediaQueryList;
  window.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => {};
  // The editor asks a range for its boxes when it brings the caret into
  // view, which jsdom does not answer; the request comes back empty.
  Range.prototype.getClientRects ??= (() => []) as unknown as typeof Range.prototype.getClientRects;
  Range.prototype.getBoundingClientRect ??= (() => new DOMRect()) as typeof Range.prototype.getBoundingClientRect;
});

const paragraph = (text?: string) => ({
  type: "paragraph",
  ...(text ? { content: [{ type: "text", text }] } : {}),
});
const listItem = (text: string) => ({
  type: "listItem",
  content: [paragraph(text)],
});

let editor: Editor | null = null;
let element: HTMLElement | null = null;
let host: HTMLElement | null = null;
let root: Root | null = null;

const create = async (
  content: object[],
  options: { dragHandle?: boolean; toggle?: boolean } = {},
) => {
  element = document.createElement("div");
  document.body.appendChild(element);
  editor = new Editor({
    element,
    extensions: [
      StarterKit,
      Indent,
      UniqueID.configure({ types: ["paragraph"] }),
      BlockMenu,
      ...(options.dragHandle
        ? [
            GlobalDragHandle.configure({
              openBlockMenu: options.toggle ? toggleBlockMenu : openBlockMenu,
            }),
          ]
        : []),
    ],
    content: { type: "doc", content },
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <MantineProvider>
        <EditorContent editor={editor} />
      </MantineProvider>,
    );
  });
  // The blocks get their ids a tick after the editor is created.
  for (let i = 0; i < 5 && !hasIds(); i++) await settle();
};

const hasIds = () => {
  let all = true;
  editor!.state.doc.forEach((node) => {
    if (node.type.name === "paragraph" && !node.attrs.id) all = false;
  });
  return all;
};

beforeEach(() => {
  // jsdom has no clipboard commands.
  Object.defineProperty(document, "execCommand", {
    value: () => false,
    configurable: true,
    writable: true,
  });
});

afterEach(async () => {
  Reflect.deleteProperty(document, "execCommand");
  await act(async () => root?.unmount());
  editor?.destroy();
  editor = null;
  element?.remove();
  element = null;
  host?.remove();
  host = null;
  root = null;
  shown.length = 0;
  vi.restoreAllMocks();
});

/** Lets React paint the menu, or the change it made. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const open = async (pos: number) => {
  openBlockMenu(editor!.view, pos, { x: 10, y: 10 });
  await settle();
};

const items = () =>
  Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      ".block-menu-popup [role='menuitem']",
    ),
  );
const item = (label: string) =>
  items().find((el) => el.getAttribute("aria-label") === label);
const options = () =>
  Array.from(
    document.querySelectorAll<HTMLElement>(".block-menu-popup [role='option']"),
  );
const pressOption = async (label: string) => {
  await act(async () => {
    options()
      .find((el) => (el.getAttribute("aria-label") ?? el.textContent) === label)!
      .click();
  });
  await settle();
};
const press = async (label: string) => {
  await act(async () => {
    item(label)!.click();
  });
  await settle();
};
const hover = async (label: string) => {
  await act(async () => {
    item(label)!.dispatchEvent(
      new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }),
    );
  });
  await settle();
};

const blocks = () =>
  editor!.state.doc.children.map(
    (child) => `${child.type.name}:${child.textContent}`,
  );
const popup = () => document.querySelector(".block-menu-popup");
const marked = () => editor!.view.dom.querySelector(".block-menu-selected");

describe("the block menu", () => {
  it("opens on the block with every item, and marks it", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    expect(items().map((el) => el.getAttribute("aria-label"))).toEqual([
      "Indent",
      "Comment",
      "Cut",
      "Copy",
      "Delete",
      "Share",
      "Save as template",
      "Copy link",
      "Add below",
    ]);
    expect(marked()?.textContent).toBe("first");
    expect(editor!.state.selection instanceof NodeSelection).toBe(true);
    expect(editor!.state.selection.from).toBe(0);
  });

  it("keeps the editor from acting on the keys the menu answers", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    const event = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    editor!.view.dom.dispatchEvent(event);
    await settle();

    expect(event.defaultPrevented).toBe(true);
    expect(blocks()).toEqual(["paragraph:first", "paragraph:second"]);
    expect(blockMenuKey.getState(editor!.state)?.pos).toBe(0);
  });

  it("leaves the caret in the block when it closes", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(7);

    closeBlockMenu(editor!.view);
    await settle();

    expect(popup()).toBeNull();
    expect(marked()).toBeNull();
    expect(editor!.state.selection instanceof TextSelection).toBe(true);
    expect(editor!.state.selection.from).toBe(8);
  });

  it("follows the block when the document changes under it", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(7);

    editor!.view.dispatch(
      editor!.state.tr.insert(0, editor!.state.schema.nodes.paragraph.create()),
    );
    await settle();

    expect(marked()?.textContent).toBe("second");
    await press("Delete");
    expect(blocks()).toEqual(["paragraph:", "paragraph:first"]);
  });

  it("closes when the block is gone", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(7);

    editor!.view.dispatch(editor!.state.tr.delete(7, 14));
    await settle();

    expect(popup()).toBeNull();
  });

  it("deletes the block", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    await press("Delete");

    expect(blocks()).toEqual(["paragraph:second"]);
    expect(popup()).toBeNull();
  });

  it("leaves an empty paragraph when the only block goes", async () => {
    await create([paragraph("only")]);
    await open(0);

    await press("Delete");

    expect(blocks()).toEqual(["paragraph:"]);
  });

  it("takes the list with the only item of a list", async () => {
    await create([
      paragraph("first"),
      { type: "bulletList", content: [listItem("only item")] },
      paragraph("last"),
    ]);
    const listPos = editor!.state.doc.child(0).nodeSize;
    await open(listPos);

    await press("Delete");

    expect(blocks()).toEqual(["paragraph:first", "paragraph:last"]);
  });

  it("adds the picked block below the block", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    await hover("Add below");
    await pressOption("Heading 1");

    expect(blocks()).toEqual(["paragraph:first", "heading:", "paragraph:second"]);
    expect(popup()).toBeNull();
  });

  it("shows the insert menu in the add-below panel", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    await hover("Add below");

    // The same list the plus button opens: the grid of basic blocks, then
    // the groups. Its grid cells carry their name; its rows show it.
    expect(options().map((el) => el.getAttribute("aria-label") ?? el.textContent)).toEqual([
      "Heading 1",
      "To-do list",
      "2 Columns",
      "Text",
    ]);
    expect(document.querySelector(".block-menu-popup #slash-command")).toBeTruthy();

    await pressOption("2 Columns");
    expect(blocks()).toEqual([
      "paragraph:first",
      "paragraph:columns",
      "paragraph:second",
    ]);
    expect(popup()).toBeNull();
  });

  it("gives the arrow keys and Enter to the insert menu while it is open", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    await hover("Add below");
    const key = async (k: string) => {
      await act(async () => {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
      });
      await settle();
    };

    // The insert menu starts on the first row under its grid: plain text.
    await key("Enter");

    expect(blocks()).toEqual(["paragraph:first", "paragraph:", "paragraph:second"]);
    expect(popup()).toBeNull();
  });

  it("indents the block from its panel", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(7);

    await hover("Indent");
    await press("Increase indent");

    expect(editor!.state.doc.child(1).attrs.indent).toBe(1);
  });

  it("does not offer the indent to a block that has none", async () => {
    await create([
      { type: "bulletList", content: [listItem("one"), listItem("two")] },
    ]);
    await open(0);

    await hover("Indent");

    expect(item("Increase indent")?.disabled).toBe(true);
    expect(item("Decrease indent")?.disabled).toBe(true);
  });

  it("copies the block the way the editor does, and cuts it", async () => {
    await create([paragraph("first"), paragraph("second")]);
    const copied: string[] = [];
    vi.spyOn(document, "execCommand").mockImplementation((command: string) => {
      if (command !== "copy") return false;
      const { dom, text } = editor!.view.serializeForClipboard(
        editor!.state.selection.content(),
      );
      copied.push(dom.innerHTML, text);
      return true;
    });

    await open(0);
    await press("Copy");
    expect(copied[0]).toContain("first");
    expect(copied[1]).toBe("first");
    expect(blocks()).toEqual(["paragraph:first", "paragraph:second"]);

    await open(0);
    await press("Cut");
    expect(copied[2]).toContain("first");
    expect(blocks()).toEqual(["paragraph:second"]);
  });

  it("keeps the block when it could not be copied", async () => {
    await create([paragraph("first"), paragraph("second")]);
    vi.spyOn(document, "execCommand").mockReturnValue(false);

    await open(0);
    await press("Cut");

    expect(blocks()).toEqual(["paragraph:first", "paragraph:second"]);
    expect(shown[0]?.color).toBe("red");
  });

  it("copies a link to the block", async () => {
    await create([
      { type: "paragraph", attrs: { id: "abc123" }, content: [{ type: "text", text: "first" }] },
      paragraph("second"),
    ]);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    await open(0);
    await press("Copy link");

    expect(writeText).toHaveBeenCalledWith(
      `${window.location.href.split("#")[0]}#abc123`,
    );
    expect(shown[0]?.message).toBe("Link copied");
  });

  it("opens from a right click on a block, but not on selected text", async () => {
    const opened: number[] = [];
    await create([paragraph("first"), paragraph("second")], { dragHandle: true });
    // jsdom has no layout: the block under the pointer is the first one.
    const first = editor!.view.dom.querySelector("p")!;
    document.elementsFromPoint = () => [first];
    editor!.view.posAtCoords = () => ({ pos: 1, inside: 1 });
    editor!.view.dom.addEventListener("contextmenu", () => opened.push(1));

    const rightClick = () => {
      first.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: 5,
          clientY: 5,
        }),
      );
    };

    rightClick();
    expect(blockMenuKey.getState(editor!.state)?.pos).toBe(0);
    closeBlockMenu(editor!.view);

    editor!.view.dispatch(
      editor!.state.tr.setSelection(TextSelection.create(editor!.state.doc, 1, 4)),
    );
    rightClick();
    expect(blockMenuKey.getState(editor!.state)).toBeNull();
  });

  it("opens from a click on the grip, and closes with a second click", async () => {
    await create([paragraph("first"), paragraph("second")], {
      dragHandle: true,
      toggle: true,
    });
    const grip = document.querySelector(".drag-handle")!;
    const first = editor!.view.dom.querySelector("p")!;
    // jsdom has no layout: the block under the grip is the hovered one.
    document.elementsFromPoint = () => [first];
    editor!.view.posAtCoords = () => ({ pos: 1, inside: 1 });

    grip.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();
    expect(blockMenuKey.getState(editor!.state)?.pos).toBe(0);
    expect(marked()?.textContent).toBe("first");

    // The press on the grip leaves the menu alone; its click closes it.
    grip.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await settle();
    expect(blockMenuKey.getState(editor!.state)?.pos).toBe(0);

    grip.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();
    expect(blockMenuKey.getState(editor!.state)).toBeNull();
  });

  it("shows the grip for a block with text and the plus for an empty line", async () => {
    await create([paragraph("first"), paragraph()], { dragHandle: true });
    const grip = document.querySelector(".drag-handle")!;
    const plus = document.querySelector(".plus-handle")!;
    const lines = editor!.view.dom.querySelectorAll("p");
    // The pointer reports the position of the block it is over.
    const hover = (line: Element, blockPos: number) => {
      document.elementsFromPoint = () => [line];
      editor!.view.posAtCoords = () => ({ pos: blockPos + 1, inside: blockPos });
      editor!.view.dom.dispatchEvent(
        new MouseEvent("mousemove", { bubbles: true, clientX: 5, clientY: 5 }),
      );
    };

    hover(lines[0], 0);
    expect(grip.classList.contains("hide")).toBe(false);
    expect(plus.classList.contains("hide")).toBe(true);

    hover(lines[1], editor!.state.doc.child(0).nodeSize);
    expect(grip.classList.contains("hide")).toBe(true);
    expect(plus.classList.contains("hide")).toBe(false);

    // The page moving under the pointer takes the handle away.
    hover(lines[0], 0);
    window.dispatchEvent(new Event("scroll"));
    expect(grip.classList.contains("hide")).toBe(true);
    expect(plus.classList.contains("hide")).toBe(true);

    hover(lines[0], 0);
    expect(grip.classList.contains("hide")).toBe(false);
  });

  it("closes when the page scrolls under it, but not when its own list does", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);
    await hover("Add below");

    const list = document.querySelector(".block-menu-popup #slash-command")!;
    list.dispatchEvent(new Event("scroll"));
    await settle();
    expect(popup()).not.toBeNull();

    window.dispatchEvent(new Event("scroll"));
    await settle();
    expect(popup()).toBeNull();
  });

  it("closes on a press outside it", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    await act(async () => {
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    await settle();

    expect(popup()).toBeNull();
  });

  it("walks the items with the arrow keys", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    const key = async (k: string) => {
      await act(async () => {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
      });
      await settle();
    };

    await key("ArrowDown");
    expect(
      document
        .querySelector(".block-menu-popup [data-active]")
        ?.getAttribute("aria-label"),
    ).toBe("Indent");

    await key("ArrowRight");
    expect(item("Increase indent")).toBeTruthy();

    await key("ArrowLeft");
    expect(item("Increase indent")).toBeFalsy();

    await key("Escape");
    expect(popup()).toBeNull();
  });
});
