import { useEffect, useState } from "react";
import { Modal, UnstyledButton } from "@mantine/core";
import { convertToExcalidrawElements, exportScene } from "@excalidraw/excalidraw";
import { useTranslation } from "react-i18next";
import {
  boardTemplateCategories,
  boardTemplates,
  type BoardTemplate,
} from "./templates";
import classes from "../common/template-gallery.module.css";

// A preview is drawn from the template itself, so a template needs no image
// of its own; the result is kept for the next time the library opens.
const previews = new Map<string, string>();

async function templatePreview(template: BoardTemplate) {
  const cached = previews.get(template.id);
  if (cached) return cached;
  const svg = await exportScene({
    type: "svg",
    data: { elements: convertToExcalidrawElements(template.elements) },
    config: { theme: "light" },
  });
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    new XMLSerializer().serializeToString(svg),
  )}`;
  previews.set(template.id, url);
  return url;
}

function TemplateCard({
  template,
  onPick,
}: {
  template: BoardTemplate;
  onPick: (template: BoardTemplate) => void;
}) {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<string | null>(
    () => previews.get(template.id) ?? null,
  );

  useEffect(() => {
    let active = true;
    templatePreview(template)
      .then((url) => {
        if (active) setPreview(url);
      })
      .catch(() => {
        // A preview that cannot be drawn leaves the card's name alone.
      });
    return () => {
      active = false;
    };
  }, [template]);

  return (
    <UnstyledButton
      className={classes.card}
      onClick={() => onPick(template)}
      data-template={template.id}
    >
      <span className={classes.preview}>
        {preview && <img src={preview} alt="" />}
      </span>
      <span className={classes.name}>{t(`board.template.${template.id}`)}</span>
    </UnstyledButton>
  );
}

type TemplateGalleryProps = {
  opened: boolean;
  onClose: () => void;
  onPick: (template: BoardTemplate) => void;
};

export function TemplateGallery({
  opened,
  onClose,
  onPick,
}: TemplateGalleryProps) {
  const { t } = useTranslation();
  const [section, setSection] = useState<string>("all");
  const shown =
    section === "all"
      ? boardTemplates
      : boardTemplates.filter((template) => template.category === section);

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t("Template library")}
      size="xl"
      centered
      // The board's own dialog covers the page, so the library has to be drawn
      // within it rather than beside it.
      withinPortal={false}
      closeButtonProps={{ "aria-label": t("Close") }}
    >
      <div className={classes.gallery}>
        <div className={classes.sections} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={section === "all"}
            className={classes.section}
            data-active={section === "all" || undefined}
            onClick={() => setSection("all")}
          >
            {t("All templates")}
          </button>
          {boardTemplateCategories.map((category) => (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={section === category}
              className={classes.section}
              data-active={section === category || undefined}
              onClick={() => setSection(category)}
            >
              {t(`board.category.${category}`)}
            </button>
          ))}
        </div>
        <div className={classes.templates}>
          {shown.map((template) => (
            <TemplateCard key={template.id} template={template} onPick={onPick} />
          ))}
        </div>
      </div>
    </Modal>
  );
}
