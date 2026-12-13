import { useEffect, useRef, useState } from "react";
import {
  Button,
  Group,
  Menu,
  Text,
  useComputedColorScheme,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import {
  IconChevronDown,
  IconLayoutGrid,
  IconPalette,
  IconSitemap,
} from "@tabler/icons-react";
import MindElixir, { type MindElixirData, type Theme } from "mind-elixir";
import { en, zh_CN } from "mind-elixir/i18n";
import "mind-elixir/style.css";
import { renderSvg } from "@erseco/mind-elixir-export-svg";
import ReactClearModal from "react-clear-modal";
import { useTranslation } from "react-i18next";
import {
  type DiagramEditorProps,
  useDiagramDraft,
} from "../common/use-diagram-draft";
import { notifyDiagramSaveError } from "../common/diagram-save-error";
import { MindMapGallery } from "./mindmap-gallery";
import {
  instantiateMindMap,
  type MindMapTemplate,
} from "./mindmap-templates";
import { embedMindMap, mindMapFromSvg, newMindMap } from "./mindmap-utils";

/** The looks a map can take, the first two being the editor's own. */
const THEMES: { id: string; theme: Theme }[] = [
  { id: "default", theme: MindElixir.THEME },
  { id: "dark", theme: MindElixir.DARK_THEME },
  {
    id: "blue",
    theme: {
      name: "Blue",
      palette: ["#4e6ceb", "#3370ff", "#5b8cff", "#7aa5ff", "#9dbdff", "#3a56c4"],
      cssVar: {
        "--main-color": "#1f2329",
        "--main-bgcolor": "#e2e8fc",
        "--root-bgcolor": "#3370ff",
        "--root-color": "#ffffff",
      },
    },
  },
  {
    id: "green",
    theme: {
      name: "Green",
      palette: ["#2ea25a", "#3bb76a", "#5fcf8a", "#8adca8", "#b4e9c6", "#1f7a43"],
      cssVar: {
        "--main-color": "#1f2329",
        "--main-bgcolor": "#dff3e6",
        "--root-bgcolor": "#2ea25a",
        "--root-color": "#ffffff",
      },
    },
  },
  {
    id: "orange",
    theme: {
      name: "Orange",
      palette: ["#e8822a", "#f09a4a", "#f5b273", "#f9c99b", "#fcddc2", "#c26a17"],
      cssVar: {
        "--main-color": "#1f2329",
        "--main-bgcolor": "#ffe9d2",
        "--root-bgcolor": "#e8822a",
        "--root-color": "#ffffff",
      },
    },
  },
  {
    id: "purple",
    theme: {
      name: "Purple",
      palette: ["#8a4fd0", "#9d68dc", "#b187e8", "#c5a6f1", "#d9c5f7", "#6c38ad"],
      cssVar: {
        "--main-color": "#1f2329",
        "--main-bgcolor": "#efe3fb",
        "--root-bgcolor": "#8a4fd0",
        "--root-color": "#ffffff",
      },
    },
  },
];

/** The ways a map can grow, in the order they are listed. */
const STRUCTURES = [
  { id: "side", direction: MindElixir.SIDE },
  { id: "right", direction: MindElixir.RIGHT },
  { id: "left", direction: MindElixir.LEFT },
  { id: "down", direction: MindElixir.DOWN },
] as const;

export function MindmapEditor(props: DiagramEditorProps) {
  const { session } = props;
  const { t, i18n } = useTranslation();
  const colorScheme = useComputedColorScheme();
  const draft = useDiagramDraft(props);
  // The dialog this editor sits in renders its content a render later, so the
  // board is found through a callback ref rather than an object ref.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const editor = useRef<MindElixir | null>(null);
  const markChanged = useRef(draft.markChanged);
  markChanged.current = draft.markChanged;
  const [initial, setInitial] = useState<MindElixirData | null>(
    session.initial ? null : newMindMap(t("Central topic")),
  );
  const [ready, setReady] = useState(false);
  // A map that starts empty opens on the templates.
  const [galleryOpen, setGalleryOpen] = useState(() => !session.initial);
  const [edited, setEdited] = useState(false);
  const [themeId, setThemeId] = useState("default");
  const [structure, setStructure] = useState<string>("side");

  useEffect(() => {
    if (!session.initial) return;
    let active = true;
    session.initial
      .text()
      .then((svg) => {
        if (!active) return;
        const data = mindMapFromSvg(svg);
        if (!data) throw new Error("The file holds no mind map");
        setInitial(data);
      })
      .catch((error) => {
        if (!active) return;
        notifyDiagramSaveError(error);
        props.onClose();
      });
    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    if (!initial || !container) return;
    const fallback = colorScheme === "dark" ? "dark" : "default";
    const instance = new MindElixir({
      el: container,
      direction: initial.direction ?? MindElixir.SIDE,
      editable: true,
      toolBar: true,
      keypress: true,
      newTopicName: t("New topic"),
      contextMenu: {
        locale: i18n.language.startsWith("zh") ? zh_CN : en,
        focus: true,
        link: true,
      },
      theme:
        initial.theme ??
        THEMES.find((entry) => entry.id === fallback)!.theme,
    });
    editor.current = instance;
    setThemeId(
      THEMES.find((entry) => entry.theme.name === initial.theme?.name)?.id ??
        fallback,
    );
    setStructure(
      STRUCTURES.find((entry) => entry.direction === initial.direction)?.id ??
        "side",
    );

    let active = true;
    const onOperation = () => {
      setEdited(true);
      markChanged.current();
    };
    instance.bus.addListener("operation", onOperation);
    void instance.init(initial).then((error) => {
      if (!active) return;
      if (error) {
        notifyDiagramSaveError(error);
        props.onClose();
        return;
      }
      instance.scaleFit();
      setReady(true);
    });
    return () => {
      active = false;
      instance.bus.removeListener("operation", onOperation);
      instance.destroy();
      editor.current = null;
      setReady(false);
    };
  }, [initial, container]);

  async function exportSvg() {
    const instance = editor.current;
    if (!instance || !ready)
      throw new Error("Mind map editor is still loading");
    const data: MindElixirData = {
      ...instance.getData(),
      theme: instance.theme,
      direction: instance.direction,
    };
    const { svg } = await renderSvg(data, {
      padding: 24,
      limits: { maxImageBytes: 1_000_000, maxImages: 20 },
    });
    return embedMindMap(svg, data);
  }

  useEffect(() => {
    if (!ready) return;
    const timer = setInterval(
      () => draft.autosave(exportSvg),
      session.previousAttachmentId ? 60_000 : 30_000,
    );
    return () => clearInterval(timer);
  }, [ready, session]);

  function applyTemplate(template: MindMapTemplate) {
    const instance = editor.current;
    if (!instance) return;
    setGalleryOpen(false);
    instance.refresh(instantiateMindMap(template, i18n.language));
    instance.clearHistory?.();
    instance.scaleFit();
    setEdited(false);
    markChanged.current();
  }

  function pickTemplate(template: MindMapTemplate) {
    if (!edited) {
      applyTemplate(template);
      return;
    }
    setGalleryOpen(false);
    modals.openConfirmModal({
      title: t("Replace the mind map?"),
      children: (
        <Text size="sm">
          {t("The current mind map will be replaced by the template.")}
        </Text>
      ),
      centered: true,
      labels: { confirm: t("Replace"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => applyTemplate(template),
    });
  }

  function changeTheme(id: string) {
    const instance = editor.current;
    const entry = THEMES.find((candidate) => candidate.id === id);
    if (!instance || !entry) return;
    instance.changeTheme(entry.theme);
    setThemeId(id);
    setEdited(true);
    markChanged.current();
  }

  function changeStructure(id: string) {
    const instance = editor.current;
    const entry = STRUCTURES.find((candidate) => candidate.id === id);
    if (!instance || !entry) return;
    const turn = [
      instance.initLeft,
      instance.initRight,
      instance.initSide,
      instance.initDown,
    ][entry.direction];
    turn.call(instance);
    instance.clearHistory?.();
    instance.scaleFit();
    setStructure(id);
    setEdited(true);
    markChanged.current();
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
            disabled={!ready}
          >
            {t("Templates")}
          </Button>
          <Menu position="bottom-start" withinPortal={false}>
            <Menu.Target>
              <Button
                variant="default"
                size="compact-sm"
                leftSection={<IconSitemap size={16} />}
                rightSection={<IconChevronDown size={14} />}
                disabled={!ready}
              >
                {t("Structure")}
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              {STRUCTURES.map((entry) => (
                <Menu.Item
                  key={entry.id}
                  onClick={() => changeStructure(entry.id)}
                  color={structure === entry.id ? "blue" : undefined}
                >
                  {t(`mindmap.structure.${entry.id}`)}
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
          <Menu position="bottom-start" withinPortal={false}>
            <Menu.Target>
              <Button
                variant="default"
                size="compact-sm"
                leftSection={<IconPalette size={16} />}
                rightSection={<IconChevronDown size={14} />}
                disabled={!ready}
              >
                {t("Theme")}
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              {THEMES.map((entry) => (
                <Menu.Item
                  key={entry.id}
                  onClick={() => changeTheme(entry.id)}
                  color={themeId === entry.id ? "blue" : undefined}
                >
                  {t(`mindmap.theme.${entry.id}`)}
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
        </Group>
        <Group gap="xs" wrap="nowrap">
          <Button
            onClick={() => draft.publish(exportSvg)}
            size="compact-sm"
            disabled={!ready}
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
      <div ref={setContainer} style={{ height: "90vh" }} />
      <MindMapGallery
        opened={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        onPick={pickTemplate}
      />
    </ReactClearModal>
  );
}
