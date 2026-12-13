import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor, Node } from "@tiptap/core";
import { EditorContent } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { TaskList } from "@tiptap/extension-list";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { MantineProvider } from "@mantine/core";
import {
  Color,
  CustomTable,
  Highlight,
  Indent,
  TableCell,
  TableHeader,
  TableRow,
  TaskItem,
  UniqueID,
} from "@docmost/editor-ext";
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
const callout = (...lines: string[]) => ({
  type: "callout",
  content: lines.map(paragraph),
});
const cell = (type: string, text: string, colwidth?: number[]) => ({
  type,
  attrs: { colspan: 1, rowspan: 1, colwidth: colwidth ?? null },
  content: [paragraph(text)],
});
const table = (header: boolean, widths?: number[]) => ({
  type: "table",
  content: [
    {
      type: "tableRow",
      content: [
        cell(header ? "tableHeader" : "tableCell", "a", widths && [widths[0]]),
        cell(header ? "tableHeader" : "tableCell", "b", widths && [widths[1]]),
      ],
    },
    {
      type: "tableRow",
      content: [
        cell("tableCell", "c", widths && [widths[0]]),
        cell("tableCell", "d", widths && [widths[1]]),
      ],
    },
  ],
});

// The fork's cells list every block a document can hold; these tests hold
// only the few they are about.
const Cell = TableCell.extend({ content: "block+" });
const Header = TableHeader.extend({ content: "block+" });

// The menu tells blocks apart by their type's name; the real callout, base
// and image bring node views the tests have no use for.
const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  isolating: true,
  renderHTML: () => ["div", { "data-type": "callout" }, 0],
});
const Base = Node.create({
  name: "base",
  group: "block",
  atom: true,
  selectable: true,
  renderHTML: () => ["div", { "data-type": "base" }],
});
const Image = Node.create({
  name: "image",
  group: "block",
  atom: true,
  selectable: true,
  renderHTML: () => ["div", { "data-type": "image" }],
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
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      Indent,
      TaskList,
      TaskItem.configure({ nested: true }),
      UniqueID.configure({ types: ["paragraph"] }),
      Callout,
      CustomTable.configure({ resizable: false }),
      TableRow,
      Cell,
      Header,
      Base,
      Image,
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
      ".block-menu-popup [role^='menuitem']",
    ),
  );
const item = (label: string) =>
  items().find((el) => el.getAttribute("aria-label") === label);
const labels = () => items().map((el) => el.getAttribute("aria-label"));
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
/** The document as an outline, one node per line. */
const tree = () => {
  const walk = (node: any, depth: number): string[] => [
    `${"  ".repeat(depth)}${node.type.name}${node.isText ? `:${node.text}` : ""}`,
    ...node.children.flatMap((child: any) => walk(child, depth + 1)),
  ];
  return walk(editor!.state.doc, 0).join("\n");
};
/** The position of the node at a path of child indexes. */
const at = (path: number[]) => {
  let pos = 0;
  let node: any = editor!.state.doc;
  path.forEach((index, depth) => {
    // A node's children start one position after the node's own.
    if (depth > 0) pos += 1;
    for (let i = 0; i < index; i++) pos += node.child(i).nodeSize;
    node = node.child(index);
  });
  return pos;
};
const popup = () => document.querySelector(".block-menu-popup");
const marked = () => editor!.view.dom.querySelector(".block-menu-selected");

describe("the block menu", () => {
  it("opens on a paragraph with its grid, its panels and every item, and marks it", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    expect(labels()).toEqual([
      "Text",
      "Heading 1",
      "Heading 2",
      "Heading 3",
      "Ordered list",
      "Bullet list",
      "To-do list",
      "Code block",
      "Quote",
      "Callout",
      "Synced block",
      "Indent and align",
      "Color",
      "Comment",
      "Cut",
      "Copy",
      "Translate",
      "Delete",
      "Share",
      "Save as template",
      "Copy link",
      "Add below",
    ]);
    expect(item("Text")?.getAttribute("aria-checked")).toBe("true");
    expect(item("Heading 1")?.getAttribute("aria-checked")).toBe("false");
    expect(item("Translate")?.disabled).toBe(true);
    expect(item("Synced block")?.disabled).toBe(true);
    expect(marked()?.textContent).toBe("first");
    expect(editor!.state.selection instanceof NodeSelection).toBe(true);
    expect(editor!.state.selection.from).toBe(0);
  });

  it("opens on a callout with the callout's own menu", async () => {
    await create([callout("first"), paragraph("second")]);
    await open(0);

    expect(labels()).toEqual([
      "Text",
      "Heading 1",
      "Heading 2",
      "Heading 3",
      "Ordered list",
      "Bullet list",
      "To-do list",
      "Callout",
      "Synced block",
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
    expect(item("Callout")?.getAttribute("aria-checked")).toBe("true");
    expect(item("Synced block")?.disabled).toBe(true);
  });

  it("opens on a table with the table's own menu, and no comment", async () => {
    await create([table(true), paragraph("second")]);
    await open(0);

    expect(labels()).toEqual([
      "Synced block",
      "Indent",
      "Cut",
      "Copy",
      "Delete",
      "Share",
      "Save as template",
      "Copy link",
      "Header row",
      "Header column",
      "Distribute columns evenly",
      "Add below",
    ]);
    expect(item("Header row")?.getAttribute("aria-checked")).toBe("true");
    expect(item("Header column")?.getAttribute("aria-checked")).toBe("false");
  });

  it("opens on a base, and on any other block, with the shortest menu", async () => {
    const shortest = [
      "Indent",
      "Comment",
      "Cut",
      "Copy",
      "Delete",
      "Share",
      "Save as template",
      "Copy link",
      "Add below",
    ];
    await create([{ type: "base" }, { type: "image" }]);
    await open(0);
    expect(labels()).toEqual(shortest);
    closeBlockMenu(editor!.view);
    await settle();

    await open(at([1]));
    expect(labels()).toEqual(shortest);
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

    await hover("Indent and align");
    await press("Increase indent");

    expect(editor!.state.doc.child(1).attrs.indent).toBe(1);
  });

  it("offers the indent from the left only, as the block has it", async () => {
    await create([paragraph("first")]);
    await open(0);

    await hover("Indent and align");
    expect(item("Increase indent")?.disabled).toBe(false);
    expect(item("Decrease indent")?.disabled).toBe(true);

    await press("Increase indent");
    await open(0);
    await hover("Indent and align");
    expect(item("Increase indent")?.disabled).toBe(false);
    expect(item("Decrease indent")?.disabled).toBe(false);

    // The menu closes with every press, so it opens again for the next one.
    for (let i = 0; i < 8; i++) {
      await press("Increase indent");
      await open(0);
      await hover("Indent and align");
    }
    expect(editor!.state.doc.child(0).attrs.indent).toBe(8);
    expect(item("Increase indent")?.disabled).toBe(true);
    expect(item("Decrease indent")?.disabled).toBe(false);
  });

  it("does not offer the indent to a block that has none", async () => {
    await create([callout("one"), { type: "image" }]);
    await open(0);

    await hover("Indent");
    expect(item("Increase indent")?.disabled).toBe(true);
    expect(item("Decrease indent")?.disabled).toBe(true);

    closeBlockMenu(editor!.view);
    await settle();
    await open(at([1]));
    await hover("Indent");
    expect(item("Increase indent")?.disabled).toBe(true);
    expect(item("Decrease indent")?.disabled).toBe(true);
  });

  it("nests a list item and takes it back out", async () => {
    await create([
      { type: "bulletList", content: [listItem("one"), listItem("two")] },
    ]);
    await open(at([0, 1]));

    await hover("Indent and align");
    expect(item("Increase indent")?.disabled).toBe(false);
    expect(item("Decrease indent")?.disabled).toBe(true);

    await press("Increase indent");
    expect(tree()).toBe(
      [
        "doc",
        "  bulletList",
        "    listItem",
        "      paragraph",
        "        text:one",
        "      bulletList",
        "        listItem",
        "          paragraph",
        "            text:two",
        "  paragraph",
      ].join("\n"),
    );

    await open(at([0, 0, 1, 0]));
    await hover("Indent and align");
    expect(item("Decrease indent")?.disabled).toBe(false);
    await press("Decrease indent");
    // The editor keeps a paragraph after a list that ends the document.
    expect(blocks()).toEqual(["bulletList:onetwo", "paragraph:"]);
  });

  it("aligns a paragraph, and marks the alignment it has", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    await hover("Indent and align");
    expect(item("Left align")?.getAttribute("data-checked")).toBe("true");
    expect(item("Center align")?.getAttribute("data-checked")).toBeNull();
    await press("Center align");

    expect(editor!.state.doc.child(0).attrs.textAlign).toBe("center");
    expect(popup()).toBeNull();

    await open(0);
    await hover("Indent and align");
    expect(item("Center align")?.getAttribute("data-checked")).toBe("true");
  });

  it("aligns a quote from the left only", async () => {
    await create([{ type: "blockquote", content: [paragraph("quoted")] }]);
    await open(0);

    await hover("Indent and align");
    expect(item("Left align")?.disabled).toBe(false);
    expect(item("Center align")?.disabled).toBe(true);
    expect(item("Right align")?.disabled).toBe(true);
  });

  it("reads a quote's line as a quote, and aligns it from the left only", async () => {
    await create([
      {
        type: "blockquote",
        content: [paragraph("one"), paragraph("two")],
      },
    ]);
    await open(at([0, 1]));

    expect(item("Quote")?.getAttribute("data-selected")).toBe("true");
    expect(item("Text")?.getAttribute("data-selected")).toBeNull();
    await hover("Indent and align");
    expect(item("Left align")?.disabled).toBe(false);
    expect(item("Center align")?.disabled).toBe(true);
    expect(item("Right align")?.disabled).toBe(true);
  });

  it("quotes a quote's line again as it is, and a heading in a quote as a line of it", async () => {
    await create([
      {
        type: "blockquote",
        content: [
          paragraph("one"),
          { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "two" }] },
        ],
      },
      paragraph("after"),
    ]);
    await open(at([0, 0]));
    await press("Quote");
    expect(blocks()).toEqual(["blockquote:onetwo", "paragraph:after"]);

    await open(at([0, 1]));
    expect(item("Heading 2")?.getAttribute("data-selected")).toBe("true");
    await press("Quote");
    expect(tree()).toBe(
      [
        "doc",
        "  blockquote",
        "    paragraph",
        "      text:one",
        "    paragraph",
        "      text:two",
        "  paragraph",
        "    text:after",
      ].join("\n"),
    );
  });

  it("turns a quote's line back into text by taking it out of the quote", async () => {
    await create([
      {
        type: "blockquote",
        content: [paragraph("one"), paragraph("two"), paragraph("three")],
      },
      paragraph("after"),
    ]);
    await open(at([0, 1]));
    await press("Text");

    expect(blocks()).toEqual([
      "blockquote:one",
      "paragraph:two",
      "blockquote:three",
      "paragraph:after",
    ]);
    // The caret is in the line that stepped out, not in the quote before it.
    expect(
      editor!.state.doc.resolve(editor!.state.selection.from).parent.textContent,
    ).toBe("two");
  });

  it("changes a quote's line where it is", async () => {
    await create([
      { type: "blockquote", content: [paragraph("one"), paragraph("two")] },
      paragraph("after"),
    ]);
    await open(at([0, 1]));
    await press("Heading 1");
    expect(tree()).toBe(
      [
        "doc",
        "  blockquote",
        "    paragraph",
        "      text:one",
        "    heading",
        "      text:two",
        "  paragraph",
        "    text:after",
      ].join("\n"),
    );

    await open(at([0, 0]));
    await press("Bullet list");
    expect(tree()).toBe(
      [
        "doc",
        "  blockquote",
        "    bulletList",
        "      listItem",
        "        paragraph",
        "          text:one",
        "    heading",
        "      text:two",
        "  paragraph",
        "    text:after",
      ].join("\n"),
    );
  });

  it("colours a block's text and background, and puts them back", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    await hover("Color");
    const swatches = () =>
      Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          ".block-menu-popup [data-color-panel] button",
        ),
      );
    expect(swatches()).toHaveLength(8 + 16 + 1);
    // The first font colour and the first background are the defaults.
    expect(swatches()[0].getAttribute("data-selected")).toBe("true");
    expect(swatches()[8].getAttribute("data-selected")).toBe("true");

    await act(async () => {
      swatches()[2].click();
    });
    await settle();
    expect(popup()).toBeNull();
    const marks = () => editor!.state.doc.child(0).firstChild!.marks;
    expect(marks().map((mark) => mark.type.name)).toEqual(["textStyle"]);
    expect(marks()[0].attrs.color).toBe("#d83a31");

    await open(0);
    await hover("Color");
    expect(swatches()[2].getAttribute("data-selected")).toBe("true");
    await act(async () => {
      swatches()[9].click();
    });
    await settle();
    expect(marks().map((mark) => mark.type.name).sort()).toEqual([
      "highlight",
      "textStyle",
    ]);

    await open(0);
    await hover("Color");
    await act(async () => {
      swatches()[swatches().length - 1].click();
    });
    await settle();
    expect(marks()).toEqual([]);
  });

  it("turns a paragraph into the block its grid cell names", async () => {
    await create([paragraph("first"), paragraph("second")]);

    await open(0);
    await press("Heading 2");
    expect(blocks()).toEqual(["heading:first", "paragraph:second"]);

    await open(0);
    await press("Bullet list");
    expect(tree()).toBe(
      [
        "doc",
        "  bulletList",
        "    listItem",
        "      paragraph",
        "        text:first",
        "  paragraph",
        "    text:second",
      ].join("\n"),
    );

    await open(at([0, 0]));
    await press("Ordered list");
    expect(blocks()).toEqual(["orderedList:first", "paragraph:second"]);

    await open(0);
    await press("To-do list");
    expect(blocks()).toEqual(["taskList:first", "paragraph:second"]);

    await open(0);
    await press("Quote");
    expect(blocks()).toEqual(["blockquote:first", "paragraph:second"]);

    await open(0);
    await press("Callout");
    expect(blocks()).toEqual(["callout:first", "paragraph:second"]);

    // A callout has no code button: it goes back to text first.
    await open(0);
    await press("Text");
    expect(blocks()).toEqual(["paragraph:first", "paragraph:second"]);

    await open(0);
    await press("Code block");
    expect(blocks()).toEqual(["codeBlock:first", "paragraph:second"]);

    await open(0);
    await press("Text");
    expect(blocks()).toEqual(["paragraph:first", "paragraph:second"]);
  });

  it("turns a callout into text, keeping every line it held", async () => {
    await create([callout("one", "two"), paragraph("second")]);
    await open(0);

    await press("Heading 1");

    expect(blocks()).toEqual([
      "heading:one",
      "paragraph:two",
      "paragraph:second",
    ]);
  });

  it("turns a list item into text, and into a list of another kind", async () => {
    await create([
      {
        type: "bulletList",
        content: [listItem("one"), listItem("two"), listItem("three")],
      },
    ]);

    await open(at([0, 1]));
    await press("Text");
    expect(tree()).toBe(
      [
        "doc",
        "  bulletList",
        "    listItem",
        "      paragraph",
        "        text:one",
        "  paragraph",
        "    text:two",
        "  bulletList",
        "    listItem",
        "      paragraph",
        "        text:three",
        "  paragraph",
      ].join("\n"),
    );

    await open(at([0, 0]));
    await press("To-do list");
    expect(tree()).toBe(
      [
        "doc",
        "  taskList",
        "    taskItem",
        "      paragraph",
        "        text:one",
        "  paragraph",
        "    text:two",
        "  bulletList",
        "    listItem",
        "      paragraph",
        "        text:three",
        "  paragraph",
      ].join("\n"),
    );
  });

  it("leaves the code button out of a code block's grid, and keeps it from a quote", async () => {
    await create([
      { type: "codeBlock", content: [{ type: "text", text: "a" }] },
    ]);
    await open(0);

    expect(item("Code block")).toBeUndefined();
    expect(item("Quote")?.disabled).toBe(true);
    await press("Quote");
    expect(blocks()).toEqual(["codeBlock:a", "paragraph:"]);
  });

  it("switches a table's header row and header column, and stays open", async () => {
    await create([table(false), paragraph("second")]);
    await open(0);

    const row = () =>
      editor!.state.doc.child(0).child(0).children.map((c) => c.type.name);
    expect(row()).toEqual(["tableCell", "tableCell"]);
    expect(item("Header row")?.getAttribute("aria-checked")).toBe("false");

    await press("Header row");
    expect(popup()).not.toBeNull();
    expect(row()).toEqual(["tableHeader", "tableHeader"]);
    expect(item("Header row")?.getAttribute("aria-checked")).toBe("true");

    await press("Header column");
    expect(popup()).not.toBeNull();
    expect(
      editor!.state.doc.child(0).children.map((r) => r.child(0).type.name),
    ).toEqual(["tableHeader", "tableHeader"]);
    expect(item("Header column")?.getAttribute("aria-checked")).toBe("true");
    expect(blocks()).toEqual(["table:abcd", "paragraph:second"]);
  });

  it("gives a table's columns the same width", async () => {
    const widthsOf = () =>
      editor!.state.doc.child(0).children.flatMap((r) =>
        r.children.map((c) => c.attrs.colwidth),
      );
    await create([table(false, [100, 200])]);
    await open(0);

    await press("Distribute columns evenly");

    expect(widthsOf()).toEqual([[150], [150], [150], [150]]);
    expect(popup()).toBeNull();

    // A width that does not divide by the number of columns: every column
    // still gets the same whole number of pixels.
    await create([table(false, [100, 201])]);
    await open(0);
    await press("Distribute columns evenly");
    expect(widthsOf()).toEqual([[150], [150], [150], [150]]);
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

  it("walks the grid and the items with the arrow keys", async () => {
    await create([paragraph("first"), paragraph("second")]);
    await open(0);

    const key = async (k: string) => {
      await act(async () => {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
      });
      await settle();
    };
    const active = () =>
      document
        .querySelector(".block-menu-popup [data-active]")
        ?.getAttribute("aria-label");

    await key("ArrowDown");
    expect(active()).toBe("Text");

    // The cells of the grid walk sideways as well as down.
    await key("ArrowRight");
    expect(active()).toBe("Heading 1");
    await key("ArrowLeft");
    expect(active()).toBe("Text");

    // Down the ten cells of the grid that can be walked, and one more,
    // leaves it for the first row.
    for (let i = 0; i < 10; i++) await key("ArrowDown");
    expect(active()).toBe("Indent and align");

    await key("ArrowRight");
    expect(item("Increase indent")).toBeTruthy();

    await key("ArrowLeft");
    expect(item("Increase indent")).toBeFalsy();

    await key("Escape");
    expect(popup()).toBeNull();
  });
});
