import { useEffect, useState } from "react";
import { Modal, UnstyledButton } from "@mantine/core";
import { renderSvg } from "@erseco/mind-elixir-export-svg";
import { useTranslation } from "react-i18next";
import {
  instantiateMindMap,
  mindMapTemplates,
  type MindMapTemplate,
} from "./mindmap-templates";
import classes from "../common/template-gallery.module.css";

// A preview is drawn from the template itself, and kept for the next time.
const previews = new Map<string, string>();

async function templatePreview(template: MindMapTemplate, language: string) {
  const key = `${template.id}:${language}`;
  const cached = previews.get(key);
  if (cached) return cached;
  const { svg } = await renderSvg(instantiateMindMap(template, language));
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  previews.set(key, url);
  return url;
}

function TemplateCard({
  template,
  onPick,
}: {
  template: MindMapTemplate;
  onPick: (template: MindMapTemplate) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const [preview, setPreview] = useState<string | null>(
    () => previews.get(`${template.id}:${language}`) ?? null,
  );

  useEffect(() => {
    let active = true;
    templatePreview(template, language)
      .then((url) => {
        if (active) setPreview(url);
      })
      .catch(() => {
        // A preview that cannot be drawn leaves the card's name alone.
      });
    return () => {
      active = false;
    };
  }, [template, language]);

  return (
    <UnstyledButton
      className={classes.card}
      onClick={() => onPick(template)}
      data-template={template.id}
    >
      <span className={classes.preview}>
        {preview && <img src={preview} alt="" />}
      </span>
      <span className={classes.name}>
        {t(`mindmap.template.${template.id}`)}
      </span>
    </UnstyledButton>
  );
}

type MindMapGalleryProps = {
  opened: boolean;
  onClose: () => void;
  onPick: (template: MindMapTemplate) => void;
};

export function MindMapGallery({
  opened,
  onClose,
  onPick,
}: MindMapGalleryProps) {
  const { t } = useTranslation();

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t("Mind map templates")}
      size="xl"
      centered
      // The editor's own dialog covers the page, so the gallery has to be
      // drawn within it rather than beside it.
      withinPortal={false}
      closeButtonProps={{ "aria-label": t("Close") }}
    >
      <div className={classes.gallery}>
        <div className={classes.templates}>
          {mindMapTemplates.map((template) => (
            <TemplateCard key={template.id} template={template} onPick={onPick} />
          ))}
        </div>
      </div>
    </Modal>
  );
}
