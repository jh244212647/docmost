import {
  Menu,
  Text,
  useComputedColorScheme,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  IconEye,
  IconEyeOff,
  IconLayoutGrid,
  IconPlus,
  IconSettings,
} from "@tabler/icons-react";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import type {
  BaseProperty,
  BaseRow,
  BaseView,
  GalleryConfig,
  GallerySize,
} from "@/features/bases/types";
import { cellValue, type BaseContext } from "@/features/bases/utils/cells";
import { FIELD_TYPE_ICONS } from "@/features/bases/utils/field-icons";
import { isEmptyValue, isPersonType } from "@/features/bases/utils/view-engine";
import {
  CellValue,
  recordTitle,
} from "@/features/bases/components/cell-display";
import { ToolbarButton } from "@/features/bases/components/toolbar-button";
import { ViewToolbarSlot } from "@/features/bases/components/toolbar-slot";
import classes from "@/features/bases/styles/views.module.css";

const SIZES: Array<{ value: GallerySize; label: string }> = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
];

interface GalleryViewProps {
  properties: BaseProperty[];
  rows: BaseRow[];
  view: BaseView;
  editable: boolean;
  mutations: BaseMutations;
  ctx: BaseContext;
  onOpenRecord: (rowId: string) => void;
}

/** The records as cards in a grid, each showing the fields chosen for it. */
export default function GalleryView({
  properties,
  rows,
  view,
  editable,
  mutations,
  ctx,
  onOpenRecord,
}: GalleryViewProps) {
  const { t } = useTranslation();
  const dark = useComputedColorScheme("light") === "dark";
  const config: GalleryConfig = view.config.gallery ?? {};
  const size = config.size ?? "medium";
  const primary = properties.find((property) => property.isPrimary);
  const candidates = properties.filter((property) => !property.isPrimary);

  const cardFields = (
    config.cardFields ??
    candidates
      .filter((property) => !view.config.fields?.[property.id]?.hidden)
      .slice(0, 4)
      .map((property) => property.id)
  )
    .map((id) => candidates.find((property) => property.id === id))
    .filter((property): property is BaseProperty => !!property);

  const patchConfig = (patch: GalleryConfig) => {
    void mutations.patchView(view.id, {
      config: { ...view.config, gallery: { ...config, ...patch } },
    });
  };

  const toggleCardField = (propertyId: string) => {
    const next = cardFields.some((property) => property.id === propertyId)
      ? cardFields
          .filter((property) => property.id !== propertyId)
          .map((property) => property.id)
      : [...cardFields.map((property) => property.id), propertyId];
    patchConfig({ cardFields: next });
  };

  return (
    <div className={classes.gallery}>
      <ViewToolbarSlot>
        {candidates.length > 0 && (
          <Menu position="bottom-start" withinPortal shadow="md" radius="md">
            <Menu.Target>
              <ToolbarButton icon={IconSettings} label={t("Card settings")} />
            </Menu.Target>
            <Menu.Dropdown mah={320} style={{ overflowY: "auto" }}>
              <Menu.Label>{t("Card fields")}</Menu.Label>
              {candidates.map((property) => {
                const shown = cardFields.some((entry) => entry.id === property.id);
                return (
                  <Menu.Item
                    key={property.id}
                    leftSection={
                      shown ? <IconEye size={15} /> : <IconEyeOff size={15} />
                    }
                    onClick={() => toggleCardField(property.id)}
                  >
                    {property.name}
                  </Menu.Item>
                );
              })}
            </Menu.Dropdown>
          </Menu>
        )}

        <Menu position="bottom-start" withinPortal shadow="md" radius="md">
          <Menu.Target>
            <ToolbarButton
              icon={IconLayoutGrid}
              label={t("Card size: {{size}}", { size: t(SIZES.find((entry) => entry.value === size)?.label ?? "Medium") })}
            />
          </Menu.Target>
          <Menu.Dropdown>
            {SIZES.map((entry) => (
              <Menu.Item
                key={entry.value}
                rightSection={entry.value === size ? <span aria-hidden>✓</span> : undefined}
                onClick={() => patchConfig({ size: entry.value })}
              >
                {t(entry.label)}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      </ViewToolbarSlot>

      {!rows.length ? (
        <div className={classes.emptyState}>
          <Text size="sm" c="dimmed">
            {t("No records yet")}
          </Text>
        </div>
      ) : (
        <div className={classes.galleryGrid} data-size={size}>
          {rows.map((row) => (
            <button
              type="button"
              key={row.id}
              className={classes.galleryCard}
              onClick={() => onOpenRecord(row.id)}
            >
              <div
                className={classes.galleryCardTitle}
                data-untitled={!recordTitle(row, primary, "", ctx) || undefined}
              >
                {recordTitle(row, primary, t("Untitled record"), ctx)}
              </div>
              {cardFields.map((property) => {
                if (isEmptyValue(cellValue(row, property, ctx))) return null;
                const Icon = FIELD_TYPE_ICONS[property.type];
                return (
                  <div
                    className={classes.galleryCardField}
                    data-person={isPersonType(property.type) || undefined}
                    data-long={property.type === "longText" || undefined}
                    key={property.id}
                  >
                    <div className={classes.galleryCardFieldLabel}>
                      <Icon size={16} stroke={1.75} />
                      <span>{t("Field label", { field: property.name })}</span>
                    </div>
                    <div className={classes.galleryCardFieldValue}>
                      <CellValue
                        property={property}
                        row={row}
                        dark={dark}
                        ctx={ctx}
                      />
                    </div>
                  </div>
                );
              })}
            </button>
          ))}
        </div>
      )}

      {editable && (
        <div className={classes.galleryFooter}>
          <button
            type="button"
            className={classes.galleryAdd}
            onClick={() => void mutations.addRow()}
          >
            <IconPlus size={16} />
            {t("Add record")}
          </button>
        </div>
      )}
    </div>
  );
}
