import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { Popover } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  getDocButtonDarkStyle,
  getDocButtonStyle,
  getValidButtonAction,
  resolveDocButtonColors,
  sanitizeButtonHref,
  type DocButtonHue,
  type DocButtonTone,
} from "@docmost/editor-ext";
import { extractPageSlugId } from "@/lib";
import { usePageQuery } from "@/features/page/queries/page-query.ts";
import CopyPageModal from "@/features/page/components/copy-page-modal.tsx";
import DocButtonForm, {
  type DocButtonFormValues,
} from "@/features/editor/components/doc-button/doc-button-form";
import {
  consumeDocButtonEdit,
  subscribeDocButtonEdit,
} from "@/features/editor/components/doc-button/doc-button-dialog";

/**
 * Renders the button block and owns its settings dialog.
 *
 * While editing, a plain click selects the block so its toolbar can act on
 * it (Cmd/Ctrl-click still runs the button). Readers get the button itself:
 * a link button opens its address, a copy button opens the copy dialog.
 */
export default function DocButtonView({
  node,
  editor,
  selected,
  getPos,
}: NodeViewProps) {
  const { t } = useTranslation();
  const { pageSlug } = useParams();
  const { text, href, action, align } = node.attrs;
  const { color, tone } = resolveDocButtonColors(node.attrs);
  const style = getDocButtonStyle(color, tone);
  const dark = getDocButtonDarkStyle(color, tone);
  const safeHref = sanitizeButtonHref(href);
  const buttonAction = getValidButtonAction(action);
  const editable = editor.isEditable;
  const label = typeof text === "string" && text.trim() ? text : t("Button");
  const unlinked = buttonAction === "link" && !safeHref;

  const [formOpen, setFormOpen] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  // The colour the button had when its settings were opened, to put back if
  // the dialog is closed without saving.
  const openedWith = useRef<{
    color: DocButtonHue;
    tone: DocButtonTone;
  } | null>(null);

  // The page is only looked up once someone asks to copy it, so a button on a
  // public page makes no request until it is clicked.
  const pageId = copyOpen ? extractPageSlugId(pageSlug) : undefined;
  const { data: page, isLoading } = usePageQuery({ pageId });

  const posOf = () => (typeof getPos === "function" ? getPos() : null);

  const openForm = (isFresh: boolean) => {
    // Read the colour from the document rather than from this render: a
    // request can arrive through the listener subscribed on the first one.
    const pos = posOf();
    const current = pos != null ? editor.state.doc.nodeAt(pos) : null;
    const now = resolveDocButtonColors(current?.attrs ?? node.attrs);
    openedWith.current = { color: now.color.id, tone: now.tone };
    setFresh(isFresh);
    setFormOpen(true);
  };

  useEffect(() => {
    const pos = posOf();
    if (pos == null) return;
    const waiting = consumeDocButtonEdit(pos);
    if (waiting) openForm(waiting.fresh);

    return subscribeDocButtonEdit((request) => {
      const current = posOf();
      if (current !== request.pos) return;
      consumeDocButtonEdit(current);
      openForm(request.fresh);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  useEffect(() => {
    if (!copyOpen || page?.id || isLoading) return;
    setCopyOpen(false);
    notifications.show({
      message: t("Sign in to copy this page"),
      color: "red",
    });
  }, [copyOpen, page?.id, isLoading, t]);

  const removeNode = () => {
    const pos = posOf();
    if (pos == null) return;
    editor
      .chain()
      .focus()
      .deleteRange({ from: pos, to: pos + node.nodeSize })
      .run();
  };

  /** Shows a colour on the button while its settings are open. */
  const showColor = (next: { color: DocButtonHue; tone: DocButtonTone }) => {
    const pos = posOf();
    if (pos == null) return;
    const current = editor.state.doc.nodeAt(pos);
    if (!current) return;
    // Written straight onto the node, so the selection stays where the user
    // put it; that matters when the dialog is closed by clicking into the text.
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(pos, undefined, {
        ...current.attrs,
        color: next.color,
        tone: next.tone,
        variant: null,
      }),
    );
  };

  /** Closed without saving: a button that was never saved goes away. */
  const dismiss = () => {
    setFormOpen(false);
    if (fresh) removeNode();
    else if (openedWith.current) showColor(openedWith.current);
    openedWith.current = null;
    setFresh(false);
  };

  const save = (values: DocButtonFormValues) => {
    const pos = posOf();
    if (pos == null) return;
    editor
      .chain()
      .setNodeSelection(pos)
      .updateDocButton(values)
      .focus()
      .run();
    setFormOpen(false);
    openedWith.current = null;
    setFresh(false);
  };

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (editable && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      const pos = posOf();
      if (pos != null) editor.commands.setNodeSelection(pos);
      return;
    }

    if (buttonAction === "copy") {
      event.preventDefault();
      setCopyOpen(true);
    } else if (!safeHref) {
      event.preventDefault();
    }
  };

  return (
    <NodeViewWrapper className="doc-button-wrap" data-align={align}>
      <Popover
        opened={formOpen}
        onChange={(opened) => {
          if (!opened) dismiss();
        }}
        position="bottom-start"
        offset={8}
        width={326}
        radius={8}
        shadow="md"
        withinPortal
      >
        <Popover.Target>
          <a
            className="doc-button doc-button"
            href={safeHref || undefined}
            target="_blank"
            rel="noopener noreferrer"
            contentEditable={false}
            data-color={color.id}
            data-tone={tone}
            // Readers have nothing to select; the ring would only linger
            // after a click.
            data-selected={(selected && editable) || undefined}
            data-unlinked={unlinked || undefined}
            title={unlinked && editable ? t("Add a link") : undefined}
            style={
              {
                "--doc-btn-bg": style.backgroundColor,
                "--doc-btn-text": style.color,
                "--doc-btn-bg-dark": dark.backgroundColor,
                "--doc-btn-text-dark": dark.color,
              } as CSSProperties
            }
            onClick={handleClick}
          >
            {label}
          </a>
        </Popover.Target>

        <Popover.Dropdown p={16}>
          <DocButtonForm
            initial={{
              text: typeof text === "string" ? text : "",
              href: safeHref,
              action: buttonAction,
              color: color.id,
              tone,
            }}
            onSubmit={save}
            onCancel={dismiss}
            onPreview={(nextColor, nextTone) =>
              showColor({ color: nextColor, tone: nextTone })
            }
          />
        </Popover.Dropdown>
      </Popover>

      {page?.id && (
        <CopyPageModal
          pageId={page.id}
          currentSpaceSlug={page.space?.slug}
          open={copyOpen}
          onClose={() => setCopyOpen(false)}
        />
      )}
    </NodeViewWrapper>
  );
}
