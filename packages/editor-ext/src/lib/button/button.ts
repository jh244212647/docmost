import { mergeAttributes, Node } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { ReactNodeViewRenderer } from "@tiptap/react";
import {
  DocButtonAttributes,
  getDocButtonStyle,
  getValidButtonAction,
  getValidButtonAlign,
  getValidButtonHue,
  getValidButtonTone,
  resolveDocButtonColors,
  sanitizeButtonHref,
} from "./utils";

export interface DocButtonOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    docButton: {
      insertDocButton: (attributes?: Partial<DocButtonAttributes>) => ReturnType;
      updateDocButton: (
        attributes: Partial<DocButtonAttributes>,
      ) => ReturnType;
    };
  }
}

/**
 * A button block: one label, one action. It is an atom, so the label, the
 * colour and the action live in attributes rather than in the document text.
 */
export const DocButton = Node.create<DocButtonOptions>({
  name: "docButton",

  addOptions() {
    return {
      HTMLAttributes: {},
      view: null,
    };
  },

  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      text: {
        default: "Button",
        parseHTML: (element) => element.textContent?.trim() || "Button",
        renderHTML: () => ({}),
      },
      href: {
        default: "",
        parseHTML: (element) => sanitizeButtonHref(element.getAttribute("href")),
        // Written in renderHTML, after sanitizing, so an unsafe value that
        // never passed through a command cannot reach exported HTML either.
        renderHTML: () => ({}),
      },
      action: {
        default: "link",
        parseHTML: (element) =>
          getValidButtonAction(element.getAttribute("data-action")),
        renderHTML: (attributes) => ({ "data-action": attributes.action }),
      },
      color: {
        default: "blue",
        parseHTML: (element) =>
          getValidButtonHue(element.getAttribute("data-color")),
        renderHTML: (attributes) => ({ "data-color": attributes.color }),
      },
      tone: {
        default: "light",
        parseHTML: (element) =>
          getValidButtonTone(element.getAttribute("data-tone")),
        renderHTML: (attributes) => ({ "data-tone": attributes.tone }),
      },
      align: {
        default: "left",
        parseHTML: (element) =>
          getValidButtonAlign(element.getAttribute("data-align")),
        renderHTML: (attributes) => ({ "data-align": attributes.align }),
      },
      // Deprecated: only read, so that buttons made before colours existed
      // keep their look. Never written by the commands.
      variant: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-variant"),
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{ tag: `a[data-type="${this.name}"]` }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const { text, align } = node.attrs;
    const href = sanitizeButtonHref(node.attrs.href);
    const { color, tone } = resolveDocButtonColors(node.attrs);
    const style = getDocButtonStyle(color, tone);
    // The colour attributes are written from the resolved values, so that a
    // button which only carries a legacy variant reads back with its look.
    const {
      "data-color": _color,
      "data-tone": _tone,
      ...rest
    } = HTMLAttributes;
    return [
      "div",
      { class: "doc-button-wrap", "data-align": align },
      [
        "a",
        mergeAttributes(
          {
            "data-type": this.name,
            class: "doc-button",
            target: "_blank",
            rel: "noopener noreferrer",
            style: `background-color: ${style.backgroundColor}; color: ${style.color}`,
            "data-color": color.id,
            "data-tone": tone,
            ...(href ? { href } : {}),
          },
          this.options.HTMLAttributes,
          rest,
        ),
        text || "Button",
      ],
    ];
  },

  addCommands() {
    return {
      insertDocButton:
        (attributes = {}) =>
        ({ commands, tr }) => {
          const insertPos = tr.selection.from;
          const stepsBefore = tr.steps.length;
          // The node is created here and handed over, so that it can be
          // recognized in the document afterwards.
          const node = this.type.create({
            text: attributes.text ?? "Button",
            href: sanitizeButtonHref(attributes.href),
            action: getValidButtonAction(attributes.action),
            color: getValidButtonHue(attributes.color),
            tone: getValidButtonTone(attributes.tone),
            align: getValidButtonAlign(attributes.align),
          });
          const inserted = commands.insertContent(node);
          if (!inserted) return false;

          // Select the new button so its toolbar opens straight away. Its
          // position cannot be read off the step map: with the caret at the
          // start of or inside a paragraph, the paragraph is split around
          // the button and the caret's old position no longer points at it.
          // Look for the node that was just inserted instead; a neighbouring
          // button cannot be mistaken for it.
          let buttonPos: number | null = null;
          tr.doc.descendants((child, pos) => {
            if (child !== node) return buttonPos === null;
            buttonPos = pos;
            return false;
          });
          if (buttonPos === null) {
            // Should the node ever be copied on its way in, fall back to the
            // insertion point, which is right for the plain cases.
            const mapped = tr.mapping.slice(stepsBefore).map(insertPos, -1);
            if (tr.doc.nodeAt(mapped)?.type === this.type) buttonPos = mapped;
          }
          if (buttonPos !== null) {
            tr.setSelection(NodeSelection.create(tr.doc, buttonPos));
          }
          return true;
        },

      updateDocButton:
        (attributes) =>
        ({ commands }) => {
          const patch: Record<string, unknown> = { ...attributes };
          if ("href" in attributes) patch.href = sanitizeButtonHref(attributes.href);
          if ("action" in attributes)
            patch.action = getValidButtonAction(attributes.action);
          if ("color" in attributes) {
            patch.color = getValidButtonHue(attributes.color);
            patch.variant = null;
          }
          if ("tone" in attributes) {
            patch.tone = getValidButtonTone(attributes.tone);
            patch.variant = null;
          }
          if ("align" in attributes)
            patch.align = getValidButtonAlign(attributes.align);
          if ("text" in attributes) patch.text = attributes.text ?? "";
          return commands.updateAttributes(this.name, patch);
        },
    };
  },

  addNodeView() {
    if (!this.options.view) return null;
    // Force the react node view to render immediately using flush sync.
    this.editor.isInitialized = true;

    return ReactNodeViewRenderer(this.options.view);
  },
});
