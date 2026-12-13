import { getEditorUploadTarget } from "@/features/editor/utils/upload-target";
import {
  IconBlockquote,
  IconClick,
  IconCaretRightFilled,
  IconCheckbox,
  IconCode,
  IconH1,
  IconH2,
  IconH3,
  IconInfoCircle,
  IconCalendarEvent,
  IconForms,
  IconLayoutKanban,
  IconLayoutNavbar,
  IconList,
  IconListNumbers,
  IconMath,
  IconMathFunction,
  IconMovie,
  IconMusic,
  IconPaperclip,
  IconFileTypePdf,
  IconPhoto,
  IconTable,
  IconTimeline,
  IconTypography,
  IconCursorText,
  IconMenu4,
  IconPageBreak,
  IconCalendar,
  IconClock,
  IconClockHour3,
  IconAppWindow,
  IconSitemap,
  IconColumns3,
  IconColumns2,
  IconTag,
  IconTags,
  IconMoodSmile,
  IconRotate2,
  IconSuperscript,
} from "@tabler/icons-react";
import {
  CommandProps,
  SlashMenuGroupedItemsType,
  SlashMenuItemType,
} from "@/features/editor/components/slash-menu/types";
import type { Editor } from "@tiptap/core";
import { uploadImageAction } from "@/features/editor/components/image/upload-image-action.tsx";
import { uploadVideoAction } from "@/features/editor/components/video/upload-video-action.tsx";
import { uploadAudioAction } from "@/features/editor/components/audio/upload-audio-action.tsx";
import { uploadAttachmentAction } from "@/features/editor/components/attachment/upload-attachment-action.tsx";
import { uploadPdfAction } from "@/features/editor/components/pdf/upload-pdf-action.tsx";
import IconExcalidraw from "@/components/icons/icon-excalidraw";
import IconMermaid from "@/components/icons/icon-mermaid";
import IconDrawio from "@/components/icons/icon-drawio";
import IconMindMap from "@/components/icons/icon-mindmap";
import { IconColumns4 } from "@/components/icons/icon-columns-4";
import { IconColumns5 } from "@/components/icons/icon-columns-5";
import i18n from "@/i18n.ts";
import { requestDocButtonEdit } from "@/features/editor/components/doc-button/doc-button-dialog";
import {
  AirtableIcon,
  FigmaIcon,
  FramerIcon,
  GoogleDriveIcon,
  LoomIcon,
  Microsoft365Icon,
  MiroIcon,
  TypeformIcon,
  VimeoIcon,
  YoutubeIcon,
} from "@/components/icons";
import { insertBaseEmbedBlock } from "@/features/editor/components/base-embed/insert-base-embed";
import { notifications } from "@mantine/notifications";
import { isIntegrationInstalled } from "@/features/integration/utils/installed-integrations";
import { requestMicrosoftPicker } from "@/features/microsoft/atoms/microsoft-atoms";
import { isCloud } from "@/lib/config";

const CommandGroups: SlashMenuGroupedItemsType = {
  basic: [
    {
      title: "Text",
      group: "common",
      description: "Just start typing with plain text.",
      searchTerms: ["p", "paragraph"],
      icon: IconTypography,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .toggleNode("paragraph", "paragraph")
          .run();
      },
    },
    {
      title: "Placeholder text",
      group: "template",
      description: "Show an instruction until someone types here.",
      searchTerms: ["placeholder", "instruction", "hint"],
      icon: IconCursorText,
      disable: (editor) => !editor.can().editTemplatePlaceholder?.(),
      command: ({ editor, range }) => {
        editor.chain().deleteRange(range).editTemplatePlaceholder().run();
      },
    },
    {
      title: "To-do list",
      group: "basic",
      description: "Track tasks with a to-do list.",
      searchTerms: ["todo", "task", "list", "check", "checkbox"],
      icon: IconCheckbox,
      command: ({ editor, range }: CommandProps) => {
        editor.chain().focus().deleteRange(range).toggleTaskList().run();
      },
    },
    {
      title: "Heading 1",
      group: "basic",
      description: "Big section heading.",
      searchTerms: ["title", "big", "large"],
      icon: IconH1,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setNode("heading", { level: 1 })
          .run();
      },
    },
    {
      title: "Heading 2",
      group: "basic",
      description: "Medium section heading.",
      searchTerms: ["subtitle", "medium"],
      icon: IconH2,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setNode("heading", { level: 2 })
          .run();
      },
    },
    {
      title: "Heading 3",
      group: "basic",
      description: "Small section heading.",
      searchTerms: ["subtitle", "small"],
      icon: IconH3,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setNode("heading", { level: 3 })
          .run();
      },
    },
    {
      title: "Bullet list",
      group: "basic",
      description: "Create a simple bullet list.",
      searchTerms: ["unordered", "point", "list"],
      icon: IconList,
      command: ({ editor, range }: CommandProps) => {
        editor.chain().focus().deleteRange(range).toggleBulletList().run();
      },
    },
    {
      title: "Numbered list",
      group: "basic",
      description: "Create a list with numbering.",
      searchTerms: ["numbered", "ordered", "list", "ol"],
      icon: IconListNumbers,
      command: ({ editor, range }: CommandProps) => {
        editor.chain().focus().deleteRange(range).toggleOrderedList().run();
      },
    },
    {
      title: "Quote",
      group: "basic",
      description: "Create block quote.",
      searchTerms: ["blockquote", "quotes"],
      icon: IconBlockquote,
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).toggleBlockquote().run(),
    },
    {
      title: "Code",
      group: "basic",
      description: "Insert code snippet.",
      searchTerms: ["codeblock"],
      icon: IconCode,
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).toggleCodeBlock().run(),
    },
    {
      title: "Divider",
      group: "layout",
      description: "Insert horizontal rule divider",
      searchTerms: ["horizontal rule", "hr"],
      icon: IconMenu4,
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).setHorizontalRule().run(),
    },
    {
      title: "Page break",
      group: "layout",
      description: "Insert a page break for printing.",
      searchTerms: ["page", "break", "pagebreak", "print"],
      icon: IconPageBreak,
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).setPageBreak().run(),
    },
    {
      title: "Footnote",
      group: "layout",
      description: "Insert a footnote reference.",
      searchTerms: ["footnote", "reference", "citation", "note"],
      icon: IconSuperscript,
      command: ({ editor, range }: CommandProps) => {
        editor.chain().focus().deleteRange(range).run();
        editor.commands.addFootnote();
      },
    },
    {
      title: "Image",
      group: "common",
      description: "Upload any image from your device.",
      searchTerms: ["photo", "picture", "media", "file", "attachment"],
      icon: IconPhoto,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();

        const uploadTarget = getEditorUploadTarget(editor);
        if (!uploadTarget) return;

        // upload image
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/*";
        input.multiple = true;
        input.style.display = "none";
        document.body.appendChild(input);
        input.onchange = async () => {
          if (input.files?.length) {
            for (const file of input.files) {
              const pos = editor.view.state.selection.from;

              uploadImageAction(file, editor, pos, uploadTarget);
            }
          }

          input.remove();
        };
        input.click();
      },
    },
    {
      title: "Video",
      group: "common",
      description: "Upload any video from your device.",
      searchTerms: ["video", "mp4", "media", "file", "attachment"],
      icon: IconMovie,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();

        const uploadTarget = getEditorUploadTarget(editor);
        if (!uploadTarget) return;

        // upload video
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "video/*";
        input.multiple = true;
        input.style.display = "none";
        document.body.appendChild(input);
        input.onchange = async () => {
          if (input.files?.length) {
            for (const file of input.files) {
              const pos = editor.view.state.selection.from;

              uploadVideoAction(file, editor, pos, uploadTarget);
            }
          }

          input.remove();
        };
        input.click();
      },
    },
    {
      title: "Audio",
      group: "common",
      description: "Upload any audio from your device.",
      searchTerms: [
        "audio",
        "music",
        "sound",
        "mp3",
        "media",
        "file",
        "attachment",
      ],
      icon: IconMusic,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();

        const uploadTarget = getEditorUploadTarget(editor);
        if (!uploadTarget) return;

        // upload audio
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "audio/*";
        input.multiple = true;
        input.style.display = "none";
        document.body.appendChild(input);
        input.onchange = async () => {
          if (input.files?.length) {
            for (const file of input.files) {
              const pos = editor.view.state.selection.from;

              uploadAudioAction(file, editor, pos, uploadTarget);
            }
          }

          input.remove();
        };
        input.click();
      },
    },
    {
      title: "Embed PDF",
      group: "integrations",
      description: "Upload and embed a PDF file.",
      searchTerms: ["pdf", "document", "embed"],
      icon: IconFileTypePdf,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();

        const uploadTarget = getEditorUploadTarget(editor);
        if (!uploadTarget) return;

        const input = document.createElement("input");
        input.type = "file";
        input.accept = "application/pdf";
        input.style.display = "none";
        document.body.appendChild(input);
        input.onchange = async () => {
          if (input.files?.length) {
            for (const file of input.files) {
              const pos = editor.view.state.selection.from;

              uploadPdfAction(file, editor, pos, uploadTarget);
            }
          }

          input.remove();
        };
        input.click();
      },
    },
    {
      title: "File attachment",
      group: "common",
      description: "Upload any file from your device.",
      searchTerms: ["file", "attachment", "upload", "csv", "zip"],
      icon: IconPaperclip,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).run();

        const uploadTarget = getEditorUploadTarget(editor);
        if (!uploadTarget) return;

        // upload file
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "";
        input.multiple = true;
        input.style.display = "none";
        document.body.appendChild(input);
        input.onchange = async () => {
          if (input.files?.length) {
            for (const file of input.files) {
              const pos = editor.view.state.selection.from;

              uploadAttachmentAction(file, editor, pos, uploadTarget, true);
            }
          }

          input.remove();
        };
        input.click();
      },
    },
    {
      title: "Table",
      group: "common",
      description: "Insert a table.",
      searchTerms: ["table", "rows", "columns"],
      icon: IconTable,
      command: ({ editor, range }: CommandProps) =>
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
          .run(),
    },
    {
      title: "Base (Inline)",
      group: "bases",
      description: "Insert an inline base on this page",
      searchTerms: [
        "base",
        "database",
        "table",
        "grid",
        "spreadsheet",
        "多维表格",
        "数据表",
      ],
      icon: IconTable,
      command: ({ editor, range }: CommandProps) => {
        insertBaseEmbedBlock(editor, { range });
      },
    },
    {
      title: "Kanban",
      group: "bases",
      description: "Insert a kanban base on this page",
      searchTerms: ["kanban", "board", "看板"],
      icon: IconLayoutKanban,
      command: ({ editor, range }: CommandProps) => {
        insertBaseEmbedBlock(editor, { range, viewType: "kanban" });
      },
    },
    {
      title: "Gantt",
      group: "bases",
      description: "Insert a gantt base on this page",
      searchTerms: ["gantt", "timeline", "roadmap", "甘特图"],
      icon: IconTimeline,
      command: ({ editor, range }: CommandProps) => {
        insertBaseEmbedBlock(editor, { range, viewType: "gantt" });
      },
    },
    {
      title: "Gallery",
      group: "bases",
      description: "Insert a gallery base on this page",
      searchTerms: ["gallery", "cards", "画册", "图库"],
      icon: IconPhoto,
      command: ({ editor, range }: CommandProps) => {
        insertBaseEmbedBlock(editor, { range, viewType: "gallery" });
      },
    },
    {
      title: "Calendar",
      group: "bases",
      description: "Insert a calendar base on this page",
      searchTerms: ["calendar", "schedule", "日历"],
      icon: IconCalendarEvent,
      command: ({ editor, range }: CommandProps) => {
        insertBaseEmbedBlock(editor, { range, viewType: "calendar" });
      },
    },
    {
      title: "Form",
      group: "bases",
      description: "Insert a form base on this page",
      searchTerms: ["form", "survey", "表单"],
      icon: IconForms,
      command: ({ editor, range }: CommandProps) => {
        insertBaseEmbedBlock(editor, { range, viewType: "form" });
      },
    },
    {
      title: "Toggle block",
      group: "common",
      description: "Insert collapsible block.",
      searchTerms: ["collapsible", "block", "toggle", "details", "expand"],
      icon: IconCaretRightFilled,
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).setDetails().run(),
    },
    {
      title: "Tabs",
      group: "layout",
      description: "Insert a multi-tab content block.",
      searchTerms: ["tabs", "tabbed", "multi", "panel"],
      icon: IconLayoutNavbar,
      disable: (editor) => !editor.can().insertTabs(),
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).insertTabs().run(),
    },
    {
      title: "Callout",
      group: "common",
      description: "Insert callout notice.",
      searchTerms: [
        "callout",
        "notice",
        "panel",
        "info",
        "warning",
        "success",
        "error",
        "danger",
        // The name the block goes by in Feishu, and the one it had here before.
        "高亮块",
        "提示块",
        "highlight block",
      ],
      icon: IconInfoCircle,
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).toggleCallout().run(),
    },
    {
      title: "Button",
      group: "common",
      description: "Insert a button.",
      searchTerms: ["button", "link", "cta", "action", "url", "copy"],
      icon: IconClick,
      command: ({ editor, range }: CommandProps) => {
        // No focus() in this chain: Tiptap applies it a frame later, which
        // would take the focus back from the settings dialog that opens as
        // soon as the button is inserted.
        editor
          .chain()
          .deleteRange(range)
          .insertDocButton({ text: i18n.t("Open hyperlink") })
          .run();
        // The new button is selected; ask it to open its settings.
        const { selection } = editor.state;
        const node = (selection as { node?: { type: { name: string } } }).node;
        if (node?.type.name === "docButton") {
          requestDocButtonEdit(selection.from, true);
        }
      },
    },
    {
      title: "Math inline",
      group: "common",
      description: "Insert inline math equation.",
      searchTerms: [
        "math",
        "inline",
        "mathinline",
        "inlinemath",
        "inline math",
        "equation",
        "katex",
        "latex",
        "tex",
      ],
      icon: IconMathFunction,
      command: ({ editor, range }: CommandProps) =>
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setMathInline()
          .setNodeSelection(range.from)
          .run(),
    },
    {
      title: "Math block",
      group: "common",
      description: "Insert math equation",
      searchTerms: [
        "math",
        "block",
        "mathblock",
        "block math",
        "equation",
        "katex",
        "latex",
        "tex",
      ],
      icon: IconMath,
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).setMathBlock().run(),
    },
    {
      title: "Mermaid diagram",
      group: "drawing",
      description: "Insert mermaid diagram",
      searchTerms: ["mermaid", "diagrams", "chart", "uml"],
      icon: IconMermaid,
      command: ({ editor, range }: CommandProps) =>
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setCodeBlock({ language: "mermaid" })
          .insertContent("flowchart LR\n" + "    A --> B")
          .run(),
    },
    {
      title: "Draw.io (diagrams.net)",
      group: "drawing",
      description: "Insert and design Drawio diagrams",
      searchTerms: ["drawio", "diagrams", "charts", "uml", "whiteboard"],
      icon: IconDrawio,
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).setDrawio().run(),
    },
    {
      title: "Excalidraw (Whiteboard)",
      group: "drawing",
      description: "Draw and sketch excalidraw diagrams",
      searchTerms: ["diagrams", "draw", "sketch", "whiteboard"],
      icon: IconExcalidraw,
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).setExcalidraw().run(),
    },
    {
      title: "Mind map",
      group: "drawing",
      description: "Insert a mind map",
      searchTerms: ["mind", "map", "mindmap", "brainstorm", "tree"],
      icon: IconMindMap,
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).setMindmap().run(),
    },
    {
      title: "Date",
      group: "common",
      description: "Pick a date",
      searchTerms: ["Today", "Calendar"],
      icon: IconCalendar,
      command: ({ editor, range }: CommandProps) =>
        editor.chain().focus().deleteRange(range).insertDate().run(),
    },
    {
      title: "Time",
      group: "common",
      description: "Insert current time",
      searchTerms: ["time", "now", "clock"],
      icon: IconClock,
      command: ({ editor, range }: CommandProps) => {
        const currentTime = new Date().toLocaleTimeString(i18n.language, {
          hour: "numeric",
          minute: "numeric",
        });

        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertContent(currentTime)
          .run();
      },
    },
    {
      title: "Status",
      group: "common",
      description: "Insert inline status badge.",
      searchTerms: ["status", "badge", "label", "lozenge"],
      icon: IconTag,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setStatus({ text: "", color: "gray" })
          .run();
      },
    },
    {
      title: "Emoji",
      group: "common",
      description: "Insert emoji.",
      searchTerms: ["emoji", "icon", "smiley", "emoticon", "symbol", "reaction"],
      icon: IconMoodSmile,
      command: ({ editor, range }: CommandProps) => {
        editor.chain().focus().deleteRange(range).insertContent(":").run();
      },
    },
    {
      title: "Subpages (Child pages)",
      group: "common",
      description: "List all subpages of the current page",
      searchTerms: [
        "subpages",
        "child",
        "children",
        "nested",
        "hierarchy",
        "toc",
      ],
      icon: IconSitemap,
      command: ({ editor, range }: CommandProps) => {
        editor.chain().focus().deleteRange(range).insertSubpages().run();
      },
    },
    {
      title: "Recently updated",
      group: "pages",
      description: "List recently updated pages",
      searchTerms: ["recent pages", "updates", "activity", "recently-updated"],
      icon: IconClockHour3,
      command: ({ editor, range }: CommandProps) => {
        editor.chain().focus().deleteRange(range).insertRecentlyUpdated().run();
      },
    },
    {
      title: "Pages by label",
      group: "pages",
      description: "List pages that match selected labels.",
      searchTerms: ["tags", "labels", "pages", "content by label"],
      icon: IconTags,
      command: ({ editor, range }) => {
        editor.chain().focus().deleteRange(range).insertItemsByLabel().run();
      },
    },
    {
      title: "Synced block",
      group: "common",
      description: "Create a block that stays in sync across pages.",
      searchTerms: [
        "sync",
        "synced",
        "synced block",
        "excerpt",
        "transclusion",
        "reusable",
        "snippet",
      ],
      icon: IconRotate2,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertTransclusionSource()
          .run();
      },
    },
    {
      title: "2 Columns",
      group: "layout",
      description: "Split content into two columns.",
      searchTerms: ["columns", "layout", "split", "side"],
      icon: IconColumns2,
      command: ({ editor, range }: CommandProps) =>
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertColumns({ layout: "two_equal" })
          .run(),
    },
    {
      title: "3 Columns",
      group: "layout",
      description: "Split content into three columns.",
      searchTerms: ["columns", "layout", "split", "triple"],
      icon: IconColumns3,
      command: ({ editor, range }: CommandProps) =>
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertColumns({ layout: "three_equal" })
          .run(),
    },
    {
      title: "4 Columns",
      group: "layout",
      description: "Split content into four columns.",
      searchTerms: ["columns", "layout", "split"],
      icon: IconColumns4,
      command: ({ editor, range }: CommandProps) =>
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertColumns({ layout: "four_equal" })
          .run(),
    },
    {
      title: "5 Columns",
      group: "layout",
      description: "Split content into five columns.",
      searchTerms: ["columns", "layout", "split"],
      icon: IconColumns5,
      command: ({ editor, range }: CommandProps) =>
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertColumns({ layout: "five_equal" })
          .run(),
    },
    {
      title: "Iframe embed",
      group: "layout",
      description: "Embed any Iframe",
      searchTerms: ["iframe"],
      icon: IconAppWindow,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setEmbed({ provider: "iframe" })
          .run();
      },
    },
    {
      title: "Airtable",
      group: "integrations",
      description: "Embed Airtable",
      searchTerms: ["airtable"],
      icon: AirtableIcon,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setEmbed({ provider: "airtable" })
          .run();
      },
    },
    {
      title: "Loom",
      group: "integrations",
      description: "Embed Loom video",
      searchTerms: ["loom"],
      icon: LoomIcon,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setEmbed({ provider: "loom" })
          .run();
      },
    },
    {
      title: "Figma",
      group: "integrations",
      description: "Embed Figma files",
      searchTerms: ["figma"],
      icon: FigmaIcon,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setEmbed({ provider: "figma" })
          .run();
      },
    },
    {
      title: "Typeform",
      group: "integrations",
      description: "Embed Typeform",
      searchTerms: ["typeform"],
      icon: TypeformIcon,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setEmbed({ provider: "typeform" })
          .run();
      },
    },
    {
      title: "Miro",
      group: "integrations",
      description: "Embed Miro board",
      searchTerms: ["miro"],
      icon: MiroIcon,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setEmbed({ provider: "miro" })
          .run();
      },
    },
    {
      title: "YouTube",
      group: "integrations",
      description: "Embed YouTube video",
      searchTerms: ["youtube", "yt", "media", "video"],
      icon: YoutubeIcon,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setEmbed({ provider: "youtube" })
          .run();
      },
    },
    {
      title: "Vimeo",
      group: "integrations",
      description: "Embed Vimeo video",
      searchTerms: ["vimeo"],
      icon: VimeoIcon,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setEmbed({ provider: "vimeo" })
          .run();
      },
    },
    {
      title: "Framer",
      group: "integrations",
      description: "Embed Framer prototype",
      searchTerms: ["framer"],
      icon: FramerIcon,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setEmbed({ provider: "framer" })
          .run();
      },
    },
    {
      title: "Google Drive",
      group: "integrations",
      description: "Embed Google Docs, Sheets, Slides or Drive files",
      searchTerms: [
        "google drive",
        "gdrive",
        "google docs",
        "gdocs",
        "google sheets",
        "gsheets",
        "google slides",
        "gslides",
      ],
      icon: GoogleDriveIcon,
      command: ({ editor, range }: CommandProps) => {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setEmbed({ provider: "gdrive" })
          .run();
      },
    },
    {
      title: "SharePoint file",
      group: "integrations",
      description: "Embed a SharePoint file",
      searchTerms: ["sharepoint", "onedrive", "microsoft", "office", "word", "excel", "powerpoint", "m365"],
      icon: Microsoft365Icon,
      disable: () => isCloud(),
      command: ({ editor, range }: CommandProps) => {
        if (!isIntegrationInstalled("microsoft_365")) {
          notifications.show({
            message: i18n.t("Ask a workspace admin to install the Microsoft 365 integration first"),
            color: "red",
          });
          return;
        }
        const pendingKey = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        requestMicrosoftPicker(pendingKey);
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .setMicrosoftFile({ items: [], pendingKey })
          .run();
      },
    },
  ],
};

// The sections of the insert menu, in the order they are listed.
const GROUP_ORDER = [
  "basic",
  "common",
  "layout",
  "bases",
  "drawing",
  "pages",
  "template",
  "integrations",
] as const;

export const SLASH_MENU_GROUP_LABELS: Record<string, string> = {
  basic: "Basic",
  common: "Common",
  layout: "Layout",
  bases: "Bases",
  drawing: "Drawing",
  pages: "Pages",
  template: "Template",
  integrations: "Integrations",
};

// The editor can turn a typed apostrophe into a smart quote while searching.
const normalizeSearchText = (value: string) =>
  value.toLowerCase().replace(/[‘’]/g, "'");

export const getSuggestionItems = ({
  query,
  editor,
  excludeItems,
}: {
  query: string;
  editor?: Editor;
  excludeItems?: Set<string>;
}): SlashMenuGroupedItemsType => {
  const search = normalizeSearchText(query);
  const containsSearch = (value: string) =>
    normalizeSearchText(value).includes(search);

  const titleMatchRank = (title: string) =>
    Math.min(
      ...[title, i18n.t(title)].map((value) => {
        const normalized = normalizeSearchText(value);
        if (normalized === search) return 0;
        if (normalized.startsWith(search)) return 1;
        if (normalized.includes(search)) return 2;
        return 3;
      }),
    );

  const fuzzyMatch = (query: string, target: string) => {
    let queryIndex = 0;
    for (const char of normalizeSearchText(target)) {
      if (query[queryIndex] === char) queryIndex++;
      if (queryIndex === query.length) return true;
    }
    return false;
  };

  const byGroup = new Map<string, SlashMenuItemType[]>();
  for (const item of CommandGroups.basic) {
    if (excludeItems?.has(item.title)) continue;
    if (editor && item.disable?.(editor)) continue;
    const translatedTitle = i18n.t(item.title);
    const translatedDescription = i18n.t(item.description);
    const matches =
      fuzzyMatch(search, item.title) ||
      fuzzyMatch(search, translatedTitle) ||
      containsSearch(item.description) ||
      containsSearch(translatedDescription) ||
      (item.searchTerms &&
        item.searchTerms.some(
          (term: string) => containsSearch(term) || containsSearch(i18n.t(term)),
        ));
    if (!matches) continue;

    const group = item.group ?? "common";
    const list = byGroup.get(group);
    if (list) list.push(item);
    else byGroup.set(group, [item]);
  }

  const filteredGroups: SlashMenuGroupedItemsType = {};
  for (const group of GROUP_ORDER) {
    const list = byGroup.get(group);
    if (list?.length) {
      filteredGroups[group] = list.sort(
        (a, b) => titleMatchRank(a.title) - titleMatchRank(b.title),
      );
    }
  }

  return filteredGroups;
};

export default getSuggestionItems;
