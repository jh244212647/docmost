import { useEffect, useRef, useState } from "react";
import { Button, Group, useComputedColorScheme } from "@mantine/core";
import { IconCode, IconLayoutGrid } from "@tabler/icons-react";
import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  Excalidraw,
  exportScene,
  getCommonBounds,
  hashElementsVersion,
  loadFromBlob,
  useHandleLibrary,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import ReactClearModal from "react-clear-modal";
import { useTranslation } from "react-i18next";
import {
  type DiagramEditorProps,
  useDiagramDraft,
} from "../common/use-diagram-draft";
import { notifyDiagramSaveError } from "../common/diagram-save-error";
import { teamLibraryAdapter } from "./excalidraw-utils";
import { TemplateGallery } from "./template-gallery";
import type { BoardTemplate } from "./templates";

export function ExcalidrawEditor(props: DiagramEditorProps) {
  const { session } = props;
  const { t } = useTranslation();
  const theme = useComputedColorScheme();
  const [api, setApi] = useState<ExcalidrawImperativeAPI>(null);
  useHandleLibrary({ excalidrawAPI: api, adapter: teamLibraryAdapter });
  const [scene, setScene] = useState<
    Awaited<ReturnType<typeof loadFromBlob>> | null | undefined
  >(session.initial ? undefined : null);
  // A board that starts empty opens on the template library.
  const [galleryOpen, setGalleryOpen] = useState(() => !session.initial);
  const fingerprint = useRef<string | null>(null);
  const draft = useDiagramDraft(props);
  useEffect(() => {
    if (!session.initial) return;
    let active = true;
    loadFromBlob(session.initial, null, null)
      .then((data) => {
        if (active) setScene(data);
      })
      .catch((error) => {
        if (active) {
          notifyDiagramSaveError(error);
          props.onClose();
        }
      });
    return () => {
      active = false;
    };
  }, [session]);

  async function exportSvg() {
    if (!api) throw new Error("Diagram editor is still loading");
    const svg = await exportScene({
      type: "svg",
      data: { elements: api.getSceneElements(), files: api.getFiles() },
      config: { embedScene: true, theme: "light" },
    });
    return new XMLSerializer()
      .serializeToString(svg)
      .replace(
        /https:\/\/unpkg\.com\/@excalidraw\/excalidraw@undefined/g,
        "https://unpkg.com/@excalidraw/excalidraw@latest",
      );
  }

  useEffect(() => {
    if (!api) return;
    const timer = setInterval(
      () => draft.autosave(exportSvg),
      session.previousAttachmentId ? 60_000 : 30_000,
    );
    return () => clearInterval(timer);
  }, [api, session]);

  // A template lands under what the board already holds, level with its left edge.
  function insertTemplate(template: BoardTemplate) {
    if (!api) return;
    setGalleryOpen(false);
    const elements = convertToExcalidrawElements(template.elements);
    const existing = api.getSceneElements();
    const [x1, y1] = getCommonBounds(elements);
    const [left, , , bottom] = existing.length
      ? getCommonBounds(existing)
      : [x1, y1, x1, y1];
    const dx = left - x1;
    const dy = existing.length ? bottom + 80 - y1 : 0;
    const added = elements.map((element) => ({
      ...element,
      x: element.x + dx,
      y: element.y + dy,
    }));
    api.updateScene({
      elements: [...existing, ...added],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    api.setViewport({
      target: getCommonBounds(added),
      fit: "contain",
      animation: true,
      // clear of the toolbar and the side panels
      offsets: { ui: true },
    });
  }

  return (
    <ReactClearModal
      isOpen
      onRequestClose={draft.requestClose}
      disableCloseOnBgClick
      style={{ backgroundColor: "rgba(0, 0, 0, 0.5)", padding: 0, zIndex: 200 }}
      contentProps={{ style: { padding: 0, width: "90vw" } }}
    >
      <Group
        justify="space-between"
        wrap="nowrap"
        bg="var(--mantine-color-body)"
        p="xs"
      >
        <Group gap="xs" wrap="nowrap">
          <Button
            onClick={() => setGalleryOpen(true)}
            variant="default"
            size="compact-sm"
            leftSection={<IconLayoutGrid size={16} />}
            disabled={!api}
          >
            {t("Template library")}
          </Button>
          <Button
            onClick={() => api?.updateScene({ appState: { openDialog: { name: "ttd", tab: "mermaid" } } })}
            variant="default"
            size="compact-sm"
            leftSection={<IconCode size={16} />}
            disabled={!api}
          >
            {t("Mermaid")}
          </Button>
        </Group>
        <Group gap="xs" wrap="nowrap">
          <Button
            onClick={() => draft.publish(exportSvg)}
            size="compact-sm"
            disabled={!api}
            loading={draft.isPublishing}
          >
            {t("Save & Exit")}
          </Button>
          <Button
            onClick={draft.requestClose}
            disabled={draft.isPublishing}
            color="red"
            size="compact-sm"
          >
            {t("Exit")}
          </Button>
        </Group>
      </Group>
      <div style={{ height: "90vh" }}>
        {scene !== undefined && (
          <Excalidraw
            onExcalidrawAPI={setApi}
            interaction={!draft.isPublishing}
            initialData={{ ...scene, scrollToContent: true }}
            onChange={(elements, _state, files) => {
              const next = `${hashElementsVersion(elements)}:${Object.keys(files).length}`;
              if (fingerprint.current !== null && fingerprint.current !== next)
                draft.markChanged();
              fingerprint.current = next;
            }}
            theme={theme}
            // The AI trial of Excalidraw's own site is not offered here.
            aiEnabled={false}
          />
        )}
      </div>
      <TemplateGallery
        opened={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        onPick={insertTemplate}
      />
    </ReactClearModal>
  );
}
