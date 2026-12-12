import { useEffect, useState } from "react";
import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  Popover,
  Select,
  Text,
  Textarea,
  TextInput,
  useComputedColorScheme,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  Icon123,
  IconAlignLeft,
  IconArrowDown,
  IconArrowUp,
  IconCalendar,
  IconCircleDot,
  IconLetterT,
  IconLink,
  IconClock,
  IconClockEdit,
  IconMail,
  IconMathFunction,
  IconMaximize,
  IconPlus,
  IconRelationManyToMany,
  IconSquareCheck,
  IconTags,
  IconTrash,
  IconUser,
  IconUserEdit,
  IconUserPlus,
  IconX,
} from "@tabler/icons-react";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import { useBasesQuery } from "@/features/bases/queries/base-query";
import type {
  BaseChoice,
  BaseProperty,
  BasePropertyType,
} from "@/features/bases/types";
import {
  CHOICE_FAMILIES,
  CHOICE_SHADES,
  choiceColor,
  getChoicePalette,
  getChoices,
  nextChoiceColor,
} from "@/features/bases/utils/colors";
import { makeChoiceId, uniqueName } from "@/features/bases/utils/format";
import {
  inferFormulaType,
  type BaseContext,
} from "@/features/bases/utils/cells";
import { FORMULA_FUNCTIONS } from "@/features/bases/utils/formula";
import classes from "@/features/bases/styles/base.module.css";

export interface Anchor {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const FIELD_TYPES: Array<{
  type: BasePropertyType;
  label: string;
  icon: typeof IconLetterT;
}> = [
  { type: "text", label: "Text", icon: IconLetterT },
  { type: "longText", label: "Long text", icon: IconAlignLeft },
  { type: "number", label: "Number", icon: Icon123 },
  { type: "select", label: "Single select", icon: IconCircleDot },
  { type: "multiSelect", label: "Multi select", icon: IconTags },
  { type: "date", label: "Date", icon: IconCalendar },
  { type: "checkbox", label: "Checkbox", icon: IconSquareCheck },
  { type: "url", label: "URL", icon: IconLink },
  { type: "email", label: "Email", icon: IconMail },
  { type: "person", label: "Person", icon: IconUser },
  { type: "relation", label: "Relation", icon: IconRelationManyToMany },
  { type: "formula", label: "Formula", icon: IconMathFunction },
  { type: "createdTime", label: "Created time", icon: IconClock },
  { type: "updatedTime", label: "Last updated time", icon: IconClockEdit },
  { type: "createdBy", label: "Created by", icon: IconUserPlus },
  { type: "updatedBy", label: "Last updated by", icon: IconUserEdit },
];

export type RelationOptions = {
  baseId: string;
  multiple: boolean;
  twoWay: boolean;
};

export function defaultTypeOptions(
  type: BasePropertyType,
): Record<string, unknown> | undefined {
  switch (type) {
    case "select":
    case "multiSelect":
      return { choices: [] };
    case "number":
      return { precision: 0, format: "number" };
    case "date":
    case "createdTime":
    case "updatedTime":
      return { includeTime: false };
    case "person":
      return { multiple: false };
    case "formula":
      return { expression: "", resultType: "text", precision: 0 };
    default:
      return undefined;
  }
}

/** What a new relation field points at, asked for before it is made. */
function RelationDraft({
  pageId,
  onCreate,
  onCancel,
}: {
  pageId: string;
  onCreate: (options: RelationOptions) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const bases = useBasesQuery();
  const [baseId, setBaseId] = useState<string | null>(null);
  const [multiple, setMultiple] = useState(true);
  const [twoWay, setTwoWay] = useState(false);

  return (
    <div className={classes.fieldPopover}>
      <Select
        size="xs"
        label={t("Related base")}
        placeholder={t("Choose a base")}
        comboboxProps={{ withinPortal: false }}
        data={(bases.data ?? []).map((base) => ({
          value: base.id,
          label: base.title || t("Untitled base"),
        }))}
        value={baseId}
        onChange={(value) => setBaseId(value)}
        searchable
      />
      <Checkbox
        size="xs"
        label={t("Allow multiple records")}
        checked={multiple}
        onChange={(event) => setMultiple(event.currentTarget.checked)}
      />
      <Checkbox
        size="xs"
        label={t("Two-way relation")}
        description={t("Shows the linked records from the other side too")}
        checked={twoWay && baseId !== pageId}
        disabled={baseId === pageId}
        onChange={(event) => setTwoWay(event.currentTarget.checked)}
      />
      <div className={classes.popoverActions}>
        <Button size="xs" variant="subtle" color="gray" onClick={onCancel}>
          {t("Cancel")}
        </Button>
        <Button
          size="xs"
          variant="subtle"
          disabled={!baseId}
          onClick={() =>
            baseId &&
            onCreate({
              baseId,
              multiple,
              twoWay: twoWay && baseId !== pageId,
            })
          }
        >
          {t("Create")}
        </Button>
      </div>
    </div>
  );
}

/** The formula a field computes, and what it gives. */
function FormulaOptions({
  property,
  ctx,
  onChange,
}: {
  property: BaseProperty;
  ctx: BaseContext;
  onChange: (typeOptions: Record<string, unknown>) => void;
}) {
  const { t } = useTranslation();
  const stored = String(property.typeOptions?.expression ?? "");
  const [expression, setExpression] = useState(stored);

  useEffect(() => {
    setExpression(String(property.typeOptions?.expression ?? ""));
  }, [property.id, property.typeOptions?.expression]);

  const save = () => {
    const next = expression.trim();
    if (next === stored) return;
    const typeOptions: Record<string, unknown> = {
      ...property.typeOptions,
      expression: next,
    };
    // The result type is what the formula gives the records it is saved with.
    typeOptions.resultType = inferFormulaType(
      { ...property, typeOptions } as BaseProperty,
      ctx.rows,
      ctx,
    );
    onChange(typeOptions);
  };

  const resultType = String(property.typeOptions?.resultType ?? "text");

  return (
    <div>
      <Text className={classes.fieldPopoverLabel} mb={4}>
        {t("Formula")}
      </Text>
      <Textarea
        size="xs"
        autosize
        minRows={2}
        maxRows={6}
        classNames={{ input: classes.formulaInput }}
        placeholder={'{预算} * 1.1'}
        value={expression}
        onChange={(event) => setExpression(event.currentTarget.value)}
        onBlur={save}
      />
      <Text size="xs" c="dimmed" mt={4}>
        {t("Refer to a field with {its name}.")}
      </Text>
      <Text size="xs" c="dimmed" mt={2} className={classes.formulaHelp}>
        {t("Functions")}: {FORMULA_FUNCTIONS.join(", ")}
      </Text>
      {resultType === "number" && (
        <Select
          size="xs"
          mt="xs"
          label={t("Decimals")}
          value={String(property.typeOptions?.precision ?? 0)}
          allowDeselect={false}
          data={["0", "1", "2", "3", "4"].map((value) => ({
            value,
            label: value,
          }))}
          onChange={(value) =>
            onChange({ ...property.typeOptions, precision: Number(value) })
          }
        />
      )}
    </div>
  );
}

function AnchoredPopover({
  opened,
  anchor,
  onClose,
  children,
}: {
  opened: boolean;
  anchor: Anchor;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Popover
      opened={opened}
      onDismiss={onClose}
      position="bottom-start"
      withinPortal
      shadow="md"
      radius="md"
      transitionProps={{ duration: 0 }}
    >
      <Popover.Target>
        <div
          className={classes.anchor}
          style={{
            left: anchor.left,
            top: anchor.top,
            width: anchor.width,
            height: anchor.height,
          }}
        />
      </Popover.Target>
      <Popover.Dropdown>{children}</Popover.Dropdown>
    </Popover>
  );
}

/** The colour of an option: ten families in five shades each. */
function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  const { t } = useTranslation();
  const dark = useComputedColorScheme("light") === "dark";
  const [opened, setOpened] = useState(false);

  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-start"
      // Inside the field popover, not in a portal: a click in a portalled
      // dropdown counts as a click outside the field popover, which would
      // close it before the colour is chosen.
      withinPortal={false}
      shadow="md"
      radius="md"
      transitionProps={{ duration: 0 }}
    >
      <Popover.Target>
        <button
          type="button"
          className={classes.choiceSwatch}
          title={t("Change color")}
          aria-label={t("Change color")}
          style={{ backgroundColor: getChoicePalette(value, dark).bg }}
          onClick={() => setOpened((open) => !open)}
        />
      </Popover.Target>
      <Popover.Dropdown>
        <div className={classes.colorGrid}>
          {CHOICE_FAMILIES.map((family) => (
            <div className={classes.colorColumn} key={family}>
              {CHOICE_SHADES.map((shade) => {
                const name = choiceColor(family, shade);
                return (
                  <button
                    type="button"
                    key={name}
                    className={classes.colorCell}
                    data-selected={name === value || undefined}
                    style={{ backgroundColor: getChoicePalette(name, dark).bg }}
                    aria-label={name}
                    onClick={() => {
                      onChange(name);
                      setOpened(false);
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </Popover.Dropdown>
    </Popover>
  );
}

function ChoiceList({
  property,
  onChange,
}: {
  property: BaseProperty;
  onChange: (choices: BaseChoice[]) => void;
}) {
  const { t } = useTranslation();
  const choices = getChoices(property.typeOptions);
  const [local, setLocal] = useState(choices);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    setLocal(getChoices(property.typeOptions));
  }, [property.typeOptions]);

  const add = () => {
    const name = draft.trim();
    if (!name) return;
    const next = [
      ...local,
      { id: makeChoiceId(), name, color: nextChoiceColor(local) },
    ];
    setLocal(next);
    setDraft("");
    onChange(next);
  };

  return (
    <>
      <div className={classes.choiceList}>
        {local.map((choice, index) => (
          <div className={classes.choiceRow} key={choice.id}>
            <ColorPicker
              value={choice.color}
              onChange={(color) => {
                const next = local.map((entry, i) =>
                  i === index ? { ...entry, color } : entry,
                );
                setLocal(next);
                onChange(next);
              }}
            />
            <input
              className={classes.choiceName}
              value={choice.name}
              aria-label={t("Option name")}
              onChange={(event) => {
                const name = event.target.value;
                setLocal(
                  local.map((entry, i) =>
                    i === index ? { ...entry, name } : entry,
                  ),
                );
              }}
              onBlur={() => {
                const name = choice.name.trim();
                if (!name) {
                  const next = local.filter((_, i) => i !== index);
                  setLocal(next);
                  onChange(next);
                  return;
                }
                if (name !== choice.name) {
                  const next = local.map((entry, i) =>
                    i === index ? { ...entry, name } : entry,
                  );
                  setLocal(next);
                  onChange(next);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
            <ActionIcon
              size="sm"
              variant="subtle"
              color="gray"
              aria-label={t("Delete option")}
              onClick={() => {
                const next = local.filter((_, i) => i !== index);
                setLocal(next);
                onChange(next);
              }}
            >
              <IconX size={14} />
            </ActionIcon>
          </div>
        ))}
      </div>
      <TextInput
        size="xs"
        placeholder={t("Add an option")}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            add();
          }
        }}
        rightSection={<IconPlus size={14} />}
      />
    </>
  );
}

export function FieldPopover({
  property,
  anchor,
  existingNames,
  pageId,
  ctx,
  onClose,
  mutations,
  onInserted,
}: {
  property: BaseProperty;
  anchor: Anchor;
  existingNames: string[];
  pageId: string;
  ctx: BaseContext;
  onClose: () => void;
  mutations: BaseMutations;
  onInserted: (property: BaseProperty, anchor: Anchor) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(property.name);
  // A field becomes a relation only once the base it points at is chosen.
  const [relationDraft, setRelationDraft] = useState(false);

  useEffect(() => {
    setName(property.name);
  }, [property.name]);

  const saveName = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setName(property.name);
      return;
    }
    if (trimmed !== property.name) {
      void mutations.patchProperty(property.id, { name: trimmed });
    }
  };

  const isChoice =
    property.type === "select" || property.type === "multiSelect";
  const numberOptions = property.typeOptions ?? {};

  const insert = async (position: "before" | "after") => {
    const created = await mutations.addProperty({
      name: uniqueName(t("Text"), existingNames),
      type: "text",
      targetId: property.id,
      position,
    });
    if (created) onInserted(created, anchor);
  };

  if (relationDraft) {
    return (
      <AnchoredPopover opened anchor={anchor} onClose={onClose}>
        <RelationDraft
          pageId={pageId}
          onCancel={() => setRelationDraft(false)}
          onCreate={(options) => {
            setRelationDraft(false);
            void mutations.patchProperty(property.id, {
              type: "relation",
              typeOptions: options,
            });
          }}
        />
      </AnchoredPopover>
    );
  }

  return (
    <AnchoredPopover opened anchor={anchor} onClose={onClose}>
      <div className={classes.fieldPopover}>
        <div>
          <Text className={classes.fieldPopoverLabel} mb={4}>
            {t("Field name")}
          </Text>
          <TextInput
            size="xs"
            value={name}
            autoFocus
            data-autofocus
            onChange={(event) => setName(event.target.value)}
            onBlur={saveName}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                saveName();
                onClose();
              }
            }}
          />
        </div>

        <div>
          <Text className={classes.fieldPopoverLabel} mb={4}>
            {t("Field type")}
          </Text>
          <Select
            size="xs"
            value={property.type}
            data={FIELD_TYPES.map((entry) => ({
              value: entry.type,
              label: t(entry.label),
            }))}
            allowDeselect={false}
            onChange={(value) => {
              if (!value || value === property.type) return;
              if (value === "relation") {
                setRelationDraft(true);
                return;
              }
              void mutations.patchProperty(property.id, {
                type: value as BasePropertyType,
                typeOptions: defaultTypeOptions(value as BasePropertyType) ?? null,
              });
            }}
          />
        </div>

        {isChoice && (
          <div>
            <Text className={classes.fieldPopoverLabel} mb={4}>
              {t("Options")}
            </Text>
            <ChoiceList
              property={property}
              onChange={(choices) =>
                void mutations.patchProperty(property.id, {
                  typeOptions: { ...property.typeOptions, choices },
                })
              }
            />
          </div>
        )}

        {property.type === "number" && (
          <Group grow gap="xs">
            <Select
              size="xs"
              label={t("Format")}
              value={String(numberOptions.format ?? "number")}
              allowDeselect={false}
              data={[
                { value: "number", label: t("Number") },
                { value: "currency", label: t("Currency") },
                { value: "percent", label: t("Percent") },
              ]}
              onChange={(value) =>
                void mutations.patchProperty(property.id, {
                  typeOptions: { ...numberOptions, format: value },
                })
              }
            />
            <Select
              size="xs"
              label={t("Decimals")}
              value={String(numberOptions.precision ?? 0)}
              allowDeselect={false}
              data={["0", "1", "2", "3", "4"].map((value) => ({
                value,
                label: value,
              }))}
              onChange={(value) =>
                void mutations.patchProperty(property.id, {
                  typeOptions: { ...numberOptions, precision: Number(value) },
                })
              }
            />
          </Group>
        )}

        {(property.type === "date" ||
          property.type === "createdTime" ||
          property.type === "updatedTime") && (
          <Checkbox
            size="xs"
            label={t("Include time")}
            checked={numberOptions.includeTime === true}
            onChange={(event) =>
              void mutations.patchProperty(property.id, {
                typeOptions: {
                  ...property.typeOptions,
                  includeTime: event.currentTarget.checked,
                },
              })
            }
          />
        )}

        {property.type === "person" && (
          <Checkbox
            size="xs"
            label={t("Allow multiple people")}
            checked={numberOptions.multiple === true}
            onChange={(event) =>
              void mutations.patchProperty(property.id, {
                typeOptions: {
                  ...property.typeOptions,
                  multiple: event.currentTarget.checked,
                },
              })
            }
          />
        )}

        {property.type === "relation" && (
          <div>
            <Text className={classes.fieldPopoverLabel} mb={4}>
              {t("Related base")}
            </Text>
            <Text size="xs" c="dimmed" mb="xs">
              {ctx.relations[property.id]?.baseTitle || t("Unknown base")}
            </Text>
            <Checkbox
              size="xs"
              label={t("Allow multiple records")}
              checked={numberOptions.multiple !== false}
              onChange={(event) =>
                void mutations.patchProperty(property.id, {
                  typeOptions: {
                    ...property.typeOptions,
                    multiple: event.currentTarget.checked,
                  },
                })
              }
            />
          </div>
        )}

        {property.type === "formula" && (
          <FormulaOptions
            property={property}
            ctx={ctx}
            onChange={(typeOptions) =>
              void mutations.patchProperty(property.id, { typeOptions })
            }
          />
        )}

        <div className={classes.popoverActions}>
          <Button
            size="xs"
            variant="subtle"
            color="gray"
            leftSection={<IconArrowUp size={14} />}
            onClick={() => void insert("before")}
          >
            {t("Insert left")}
          </Button>
          <Button
            size="xs"
            variant="subtle"
            color="gray"
            leftSection={<IconArrowDown size={14} />}
            onClick={() => void insert("after")}
          >
            {t("Insert right")}
          </Button>
        </div>

        <Button
          size="xs"
          variant="subtle"
          color="red"
          leftSection={<IconTrash size={14} />}
          disabled={property.isPrimary}
          title={
            property.isPrimary ? t("The primary field cannot be deleted") : undefined
          }
          onClick={() => {
            void mutations.removeProperty(property.id);
            onClose();
          }}
        >
          {t("Delete field")}
        </Button>
      </div>
    </AnchoredPopover>
  );
}

export function AddFieldPopover({
  anchor,
  existingNames,
  targetId,
  position,
  pageId,
  onClose,
  mutations,
  onCreated,
}: {
  anchor: Anchor;
  existingNames: string[];
  targetId?: string;
  position?: "before" | "after";
  pageId: string;
  onClose: () => void;
  mutations: BaseMutations;
  onCreated: (property: BaseProperty, anchor: Anchor) => void;
}) {
  const { t } = useTranslation();
  const [relationDraft, setRelationDraft] = useState(false);

  const create = async (
    type: BasePropertyType,
    label: string,
    typeOptions?: Record<string, unknown>,
  ) => {
    const created = await mutations.addProperty({
      name: uniqueName(t(label), existingNames),
      type,
      typeOptions: typeOptions ?? defaultTypeOptions(type) ?? null,
      targetId,
      position,
    });
    if (created) onCreated(created, anchor);
  };

  if (relationDraft) {
    return (
      <AnchoredPopover opened anchor={anchor} onClose={onClose}>
        <RelationDraft
          pageId={pageId}
          onCancel={() => setRelationDraft(false)}
          onCreate={(options) => {
            setRelationDraft(false);
            void create("relation", "Relation", options);
          }}
        />
      </AnchoredPopover>
    );
  }

  return (
    <AnchoredPopover opened anchor={anchor} onClose={onClose}>
      <div className={classes.typeList}>
        {FIELD_TYPES.map((entry) => {
          const Icon = entry.icon;
          return (
            <button
              type="button"
              key={entry.type}
              className={classes.typeItem}
              onClick={() => {
                if (entry.type === "relation") setRelationDraft(true);
                else void create(entry.type, entry.label);
              }}
            >
              <Icon size={16} stroke={1.75} />
              {t(entry.label)}
            </button>
          );
        })}
      </div>
    </AnchoredPopover>
  );
}

export function RowPopover({
  anchor,
  onClose,
  onOpen,
  onInsertAbove,
  onInsertBelow,
  onDelete,
}: {
  anchor: Anchor;
  onClose: () => void;
  onOpen?: () => void;
  onInsertAbove: () => void;
  onInsertBelow: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  return (
    <AnchoredPopover opened anchor={anchor} onClose={onClose}>
      <div className={classes.rowMenu}>
        {onOpen && (
          <button
            type="button"
            className={classes.typeItem}
            onClick={() => {
              onOpen();
              onClose();
            }}
          >
            <IconMaximize size={16} stroke={1.75} />
            {t("Open record")}
          </button>
        )}
        <button
          type="button"
          className={classes.typeItem}
          onClick={() => {
            onInsertAbove();
            onClose();
          }}
        >
          <IconArrowUp size={16} stroke={1.75} />
          {t("Insert record above")}
        </button>
        <button
          type="button"
          className={classes.typeItem}
          onClick={() => {
            onInsertBelow();
            onClose();
          }}
        >
          <IconArrowDown size={16} stroke={1.75} />
          {t("Insert record below")}
        </button>
        <button
          type="button"
          className={classes.typeItem}
          style={{ color: "var(--mantine-color-red-6)" }}
          onClick={() => {
            onDelete();
            onClose();
          }}
        >
          <IconTrash size={16} stroke={1.75} />
          {t("Delete record")}
        </button>
      </div>
    </AnchoredPopover>
  );
}
