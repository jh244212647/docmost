import { cloneElement, useState } from "react";
import {
  ActionIcon,
  Button,
  Menu,
  MultiSelect,
  Popover,
  SegmentedControl,
  Select,
  TextInput,
  useComputedColorScheme,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  IconArrowDown,
  IconArrowUp,
  IconArrowsSort,
  IconBan,
  IconEye,
  IconEyeOff,
  IconFilter,
  IconHelpCircle,
  IconLayoutList,
  IconLineHeight,
  IconPaint,
  IconPlus,
  IconSettings,
  IconX,
} from "@tabler/icons-react";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import type {
  BaseProperty,
  BaseRow,
  BaseView,
  ColorRule,
  FilterOperator,
  FilterRule,
  RowHeight,
  SortRule,
  StatisticKind,
} from "@/features/bases/types";
import {
  CHOICE_FAMILIES,
  choiceColor,
  getChoiceSolid,
  getChoices,
  type ChoiceShade,
} from "@/features/bases/utils/colors";
import { userLabel, type BaseContext } from "@/features/bases/utils/cells";
import {
  canGroupBy,
  defaultOperator,
  FILTER_OPERATOR_LABELS,
  FILTER_OPERATORS,
  getRules,
  makeRuleId,
  operatorNeedsValue,
  STATISTIC_LABELS,
  STATISTICS,
} from "@/features/bases/utils/view-engine";
import { ToolbarButton } from "@/features/bases/components/toolbar-button";
import classes from "@/features/bases/styles/views.module.css";

interface PanelProps {
  view: BaseView;
  properties: BaseProperty[];
  mutations: BaseMutations;
  ctx: BaseContext;
}

/** The popover every panel is shown in: a title, then what it configures. */
function Panel({
  title,
  width = 520,
  target,
  children,
}: {
  title: string;
  width?: number;
  target: React.ReactElement<{ onClick?: () => void }>;
  children: React.ReactNode;
}) {
  const [opened, setOpened] = useState(false);
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-start"
      withinPortal
      shadow="md"
      radius="md"
      width={width}
      offset={4}
      transitionProps={{ duration: 0 }}
    >
      <Popover.Target>
        {cloneElement(target, { onClick: () => setOpened((value) => !value) })}
      </Popover.Target>
      <Popover.Dropdown>
        <div className={classes.panel}>
          <div className={classes.panelTitle}>
            {title}
            <IconHelpCircle size={16} stroke={1.75} />
          </div>
          {children}
        </div>
      </Popover.Dropdown>
    </Popover>
  );
}

/** The row that adds another condition to a panel. */
function AddCondition({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className={classes.panelAdd} onClick={onClick}>
      <IconPlus size={16} stroke={1.75} />
      {label}
    </button>
  );
}

function DeleteRule({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <ActionIcon
      size="sm"
      variant="subtle"
      color="gray"
      aria-label={t("Delete")}
      onClick={onClick}
    >
      <IconX size={14} />
    </ActionIcon>
  );
}

export function RuleValue({
  property,
  rule,
  ctx,
  onChange,
}: {
  property: BaseProperty;
  rule: FilterRule;
  ctx: BaseContext;
  onChange: (value: unknown) => void;
}) {
  const { t } = useTranslation();
  const choices = getChoices(property.typeOptions).map((choice) => ({
    value: choice.id,
    label: choice.name,
  }));

  switch (property.type) {
    case "person":
    case "createdBy":
    case "updatedBy":
      return (
        <MultiSelect
          comboboxProps={{ withinPortal: false }}
          size="xs"
          w={160}
          data={ctx.users.map((user) => ({
            value: user.id,
            label: userLabel(user) || user.email || user.id,
          }))}
          value={Array.isArray(rule.value) ? (rule.value as string[]) : []}
          placeholder={t("Choose members")}
          onChange={onChange}
        />
      );
    case "relation":
      return (
        <MultiSelect
          comboboxProps={{ withinPortal: false }}
          size="xs"
          w={160}
          data={(ctx.relations[property.id]?.rows ?? []).map((entry) => ({
            value: entry.id,
            label: entry.title || t("Untitled"),
          }))}
          value={Array.isArray(rule.value) ? (rule.value as string[]) : []}
          placeholder={t("Choose records")}
          onChange={onChange}
        />
      );
    case "select":
    case "multiSelect": {
      const many =
        property.type === "multiSelect" ||
        rule.operator === "isAnyOf" ||
        rule.operator === "isNoneOf";
      if (many) {
        return (
          <MultiSelect
            comboboxProps={{ withinPortal: false }}
            size="xs"
            w={160}
            data={choices}
            value={Array.isArray(rule.value) ? (rule.value as string[]) : []}
            placeholder={t("Choose options")}
            onChange={onChange}
          />
        );
      }
      return (
        <Select
          comboboxProps={{ withinPortal: false }}
          size="xs"
          w={160}
          data={choices}
          value={typeof rule.value === "string" ? rule.value : null}
          placeholder={t("Choose an option")}
          onChange={onChange}
        />
      );
    }
    case "number":
      return (
        <TextInput
          size="xs"
          w={110}
          inputMode="decimal"
          value={rule.value === undefined || rule.value === null ? "" : String(rule.value)}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      );
    case "date":
    case "createdTime":
    case "updatedTime":
      return (
        <TextInput
          size="xs"
          w={140}
          type="date"
          value={typeof rule.value === "string" ? rule.value.slice(0, 10) : ""}
          onChange={(event) => onChange(event.currentTarget.value || undefined)}
        />
      );
    default:
      return (
        <TextInput
          size="xs"
          w={150}
          value={typeof rule.value === "string" ? rule.value : ""}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      );
  }
}

/** The field and the operator of a rule, as two selects. */
function RuleTarget({
  property,
  rule,
  properties,
  onChange,
}: {
  property: BaseProperty;
  rule: FilterRule;
  properties: BaseProperty[];
  onChange: (patch: Partial<FilterRule>) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <Select
        comboboxProps={{ withinPortal: false }}
        size="xs"
        w={130}
        allowDeselect={false}
        data={properties.map((entry) => ({
          value: entry.id,
          label: entry.name,
        }))}
        value={rule.propertyId}
        onChange={(value) => {
          const next = properties.find((entry) => entry.id === value);
          if (!next) return;
          onChange({
            propertyId: next.id,
            operator: defaultOperator(next),
            value: undefined,
          });
        }}
      />
      <Select
        comboboxProps={{ withinPortal: false }}
        size="xs"
        w={140}
        allowDeselect={false}
        data={FILTER_OPERATORS[property.type].map((operator) => ({
          value: operator,
          label: t(FILTER_OPERATOR_LABELS[operator]),
        }))}
        value={rule.operator}
        onChange={(value) => {
          if (!value) return;
          const operator = value as FilterOperator;
          onChange({
            operator,
            value: operatorNeedsValue(operator) ? rule.value : undefined,
          });
        }}
      />
    </>
  );
}

export function FilterPanel({ view, properties, mutations, ctx }: PanelProps) {
  const { t } = useTranslation();
  const rules = getRules(view.config.filters, properties);

  const update = (
    next: FilterRule[],
    conjunction = view.config.filterConjunction,
  ) => {
    void mutations.patchView(view.id, {
      config: { ...view.config, filters: next, filterConjunction: conjunction },
    });
  };

  const addRule = () => {
    const property = properties[0];
    if (!property) return;
    update([
      ...rules,
      {
        id: makeRuleId(),
        propertyId: property.id,
        operator: defaultOperator(property),
      },
    ]);
  };

  const setRule = (id: string, patch: Partial<FilterRule>) =>
    update(rules.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)));

  return (
    <Panel
      title={t("Set filter conditions")}
      target={
        <ToolbarButton
          icon={IconFilter}
          label={
            rules.length
              ? t("{{count}} filters", { count: rules.length })
              : t("Filter")
          }
          active={rules.length > 0}
          aria-label={t("Filter")}
        />
      }
    >
      {rules.length > 1 && (
        <SegmentedControl
          size="xs"
          data={[
            { value: "and", label: t("all conditions are met") },
            { value: "or", label: t("any condition is met") },
          ]}
          value={view.config.filterConjunction ?? "and"}
          onChange={(value) => update(rules, value as "and" | "or")}
        />
      )}

      {rules.map((rule) => {
        const property = properties.find(
          (entry) => entry.id === rule.propertyId,
        );
        if (!property) return null;
        return (
          <div className={classes.ruleRow} key={rule.id}>
            <RuleTarget
              property={property}
              rule={rule}
              properties={properties}
              onChange={(patch) => setRule(rule.id, patch)}
            />
            {operatorNeedsValue(rule.operator) && (
              <RuleValue
                property={property}
                rule={rule}
                ctx={ctx}
                onChange={(value) => setRule(rule.id, { value })}
              />
            )}
            <DeleteRule
              onClick={() => update(rules.filter((entry) => entry.id !== rule.id))}
            />
          </div>
        );
      })}

      <AddCondition label={t("Add condition")} onClick={addRule} />
    </Panel>
  );
}

export function SortPanel({ view, properties, mutations }: PanelProps) {
  const { t } = useTranslation();
  const rules = getRules(view.config.sorts, properties);

  const update = (next: SortRule[]) => {
    void mutations.patchView(view.id, {
      config: { ...view.config, sorts: next },
    });
  };

  const addRule = () => {
    const property =
      properties.find(
        (entry) => !rules.some((rule) => rule.propertyId === entry.id),
      ) ?? properties[0];
    if (!property) return;
    update([
      ...rules,
      { id: makeRuleId(), propertyId: property.id, desc: false },
    ]);
  };

  return (
    <Panel
      title={t("Set sort conditions")}
      width={400}
      target={
        <ToolbarButton
          icon={IconArrowsSort}
          label={
            rules.length
              ? t("{{count}} sorts", { count: rules.length })
              : t("Sort")
          }
          active={rules.length > 0}
          aria-label={t("Sort")}
        />
      }
    >
      {rules.map((rule, index) => (
        <div className={classes.ruleRow} key={rule.id}>
          {index > 0 && <span className={classes.ruleThen}>{t("then")}</span>}
          <Select
            comboboxProps={{ withinPortal: false }}
            size="xs"
            w={170}
            allowDeselect={false}
            data={properties.map((entry) => ({
              value: entry.id,
              label: entry.name,
            }))}
            value={rule.propertyId}
            onChange={(value) =>
              value &&
              update(
                rules.map((entry) =>
                  entry.id === rule.id ? { ...entry, propertyId: value } : entry,
                ),
              )
            }
          />
          <Button
            size="xs"
            variant="default"
            leftSection={
              rule.desc ? <IconArrowDown size={14} /> : <IconArrowUp size={14} />
            }
            onClick={() =>
              update(
                rules.map((entry) =>
                  entry.id === rule.id ? { ...entry, desc: !entry.desc } : entry,
                ),
              )
            }
          >
            {rule.desc ? t("Descending") : t("Ascending")}
          </Button>
          <DeleteRule
            onClick={() => update(rules.filter((entry) => entry.id !== rule.id))}
          />
        </div>
      ))}

      <AddCondition label={t("Add sort")} onClick={addRule} />
    </Panel>
  );
}

export function FieldsPanel({ view, properties, mutations }: PanelProps) {
  const { t } = useTranslation();
  const isHidden = (property: BaseProperty) =>
    view.config.fields?.[property.id]?.hidden === true;

  const hiddenCount = properties.filter(isHidden).length;

  const toggle = (property: BaseProperty) => {
    void mutations.patchView(view.id, {
      config: {
        ...view.config,
        fields: {
          ...view.config.fields,
          [property.id]: {
            ...view.config.fields?.[property.id],
            hidden: !isHidden(property),
          },
        },
      },
    });
  };

  return (
    <Menu position="bottom-start" withinPortal shadow="md" radius="md" offset={4}>
      <Menu.Target>
        <ToolbarButton
          icon={IconSettings}
          label={t("Field settings")}
          active={hiddenCount > 0}
          aria-label={t("Fields")}
        />
      </Menu.Target>
      <Menu.Dropdown mah={360} style={{ overflowY: "auto" }}>
        <Menu.Label>{t("Fields shown in this view")}</Menu.Label>
        {properties.map((property) => (
          <Menu.Item
            key={property.id}
            closeMenuOnClick={false}
            disabled={property.isPrimary}
            leftSection={
              isHidden(property) ? <IconEyeOff size={15} /> : <IconEye size={15} />
            }
            onClick={() => toggle(property)}
          >
            {property.name}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}

/** The summaries of the fields of a table view, as the view settings show them. */
export function StatsSettings({ view, properties, mutations }: PanelProps) {
  const { t } = useTranslation();
  const [propertyId, setPropertyId] = useState<string | null>(null);
  const [kind, setKind] = useState<StatisticKind>("count");
  const stats = view.config.statistics ?? {};
  const property =
    properties.find((entry) => entry.id === propertyId) ?? properties[0];
  const kinds = property ? STATISTICS[property.type] : [];

  const update = (next: Record<string, StatisticKind>) => {
    void mutations.patchView(view.id, {
      config: { ...view.config, statistics: next },
    });
  };

  const configured = properties.filter((entry) => stats[entry.id]);

  return (
    <div className={classes.panelSection}>
      <div className={classes.panelLabel}>{t("Summarize a field")}</div>

      {configured.map((entry) => (
        <div className={classes.ruleRow} key={entry.id}>
          <span className={classes.statName}>{entry.name}</span>
          <span className={classes.statKind}>
            {t(STATISTIC_LABELS[stats[entry.id]])}
          </span>
          <DeleteRule
            onClick={() => {
              const next = { ...stats };
              delete next[entry.id];
              update(next);
            }}
          />
        </div>
      ))}

      {property && (
        <div className={classes.ruleRow}>
          <Select
            comboboxProps={{ withinPortal: false }}
            size="xs"
            w={150}
            allowDeselect={false}
            data={properties.map((entry) => ({
              value: entry.id,
              label: entry.name,
            }))}
            value={property.id}
            onChange={(value) => {
              const next = properties.find((entry) => entry.id === value);
              setPropertyId(value);
              if (next && !STATISTICS[next.type].includes(kind)) {
                setKind("count");
              }
            }}
          />
          <Select
            comboboxProps={{ withinPortal: false }}
            size="xs"
            w={120}
            allowDeselect={false}
            data={kinds.map((entry) => ({
              value: entry,
              label: t(STATISTIC_LABELS[entry]),
            }))}
            value={kinds.includes(kind) ? kind : "count"}
            onChange={(value) => value && setKind(value as StatisticKind)}
          />
          <Button
            size="xs"
            variant="subtle"
            color="gray"
            onClick={() => update({ ...stats, [property.id]: kind })}
          >
            {t("Add")}
          </Button>
        </div>
      )}
    </div>
  );
}

/** The field a table view groups its records by. */
export function GroupPanel({ view, properties, mutations }: PanelProps) {
  const { t } = useTranslation();
  const groupable = properties.filter(canGroupBy);
  const current = groupable.find(
    (property) => property.id === view.config.table?.groupBy,
  );
  if (!groupable.length) return null;

  const update = (groupBy: string | undefined) => {
    void mutations.patchView(view.id, {
      config: {
        ...view.config,
        table: { ...view.config.table, groupBy, collapsed: [] },
      },
    });
  };

  return (
    <Panel
      title={t("Set group conditions")}
      width={260}
      target={
        <ToolbarButton
          icon={IconLayoutList}
          label={current ? t("{{count}} groups", { count: 1 }) : t("Grouping")}
          active={!!current}
          aria-label={t("Group by")}
        />
      }
    >
      <Select
        comboboxProps={{ withinPortal: false }}
        size="xs"
        allowDeselect={false}
        data={[
          { value: "", label: t("None") },
          ...groupable.map((property) => ({
            value: property.id,
            label: property.name,
          })),
        ]}
        value={current?.id ?? ""}
        onChange={(value) => update(value || undefined)}
      />
    </Panel>
  );
}

const ROW_HEIGHT_LABELS: Array<{ value: RowHeight; label: string }> = [
  { value: "short", label: "Row height: low" },
  { value: "medium", label: "Row height: medium" },
  { value: "tall", label: "Row height: high" },
  { value: "extraTall", label: "Row height: extra high" },
];

/** Rows of the height a level gives, as the row height menu shows them. */
function RowHeightGlyph({ level }: { level: number }) {
  const gap = [3.5, 4.5, 5.5, 6.5][level] ?? 3.5;
  const thick = [1.2, 1.4, 1.8, 2.2][level] ?? 1.2;
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      {[0, 1, 2].map((row) => (
        <rect
          key={row}
          x={2}
          y={8 - gap + row * gap - thick / 2}
          width={12}
          height={thick}
          rx={thick / 2}
        />
      ))}
    </svg>
  );
}

/** How tall the rows of a table view are. */
export function RowHeightPanel({ view, mutations }: PanelProps) {
  const { t } = useTranslation();
  const current = view.config.rowHeight ?? "short";

  return (
    <Panel
      title={t("Set row height")}
      width={200}
      target={
        <ToolbarButton
          icon={IconLineHeight}
          label={t("Row height")}
          aria-label={t("Row height")}
        />
      }
    >
      {ROW_HEIGHT_LABELS.map((option, level) => (
        <button
          type="button"
          key={option.value}
          className={classes.optionRow}
          data-selected={option.value === current || undefined}
          onClick={() =>
            void mutations.patchView(view.id, {
              config: { ...view.config, rowHeight: option.value },
            })
          }
        >
          <RowHeightGlyph level={level} />
          {t(option.label)}
        </button>
      ))}
    </Panel>
  );
}

/** A colour chosen from a few shades of every family, or none. */
function ColorMenu({
  value,
  shades,
  label,
  onChange,
}: {
  value: string | undefined;
  shades: ChoiceShade[];
  label: string;
  onChange: (value: string | undefined) => void;
}) {
  return (
    // Not in a portal: the palette is then part of the panel it is opened
    // from, which stays open while a colour is picked.
    <Menu
      position="bottom-start"
      withinPortal={false}
      shadow="md"
      radius="md"
      offset={4}
    >
      <Menu.Target>
        <button
          type="button"
          className={classes.swatchButton}
          aria-label={label}
          title={label}
        >
          {value ? (
            <span
              className={classes.swatch}
              style={{ backgroundColor: getChoiceSolid(value, false) }}
            />
          ) : (
            <IconBan size={14} />
          )}
        </button>
      </Menu.Target>
      <Menu.Dropdown>
        <div className={classes.swatchGrid}>
          <button
            type="button"
            className={classes.swatchNone}
            aria-label={label}
            onClick={() => onChange(undefined)}
          >
            <IconBan size={14} />
          </button>
          {CHOICE_FAMILIES.flatMap((family) =>
            shades.map((shade) => {
              const name = choiceColor(family, shade);
              return (
                <button
                  type="button"
                  key={name}
                  className={classes.swatch}
                  data-selected={name === value || undefined}
                  aria-label={name}
                  style={{ backgroundColor: getChoiceSolid(name, false) }}
                  onClick={() => onChange(name)}
                />
              );
            }),
          )}
        </div>
      </Menu.Dropdown>
    </Menu>
  );
}

/**
 * The rules that paint the cells of a table view: a cell of the rule's field
 * that matches the condition takes the fill and the text colour.
 */
export function ColorPanel({ view, properties, mutations, ctx }: PanelProps) {
  const { t } = useTranslation();
  const dark = useComputedColorScheme("light") === "dark";
  const rules = getRules<ColorRule>(view.config.colorRules, properties);

  const update = (next: ColorRule[]) => {
    void mutations.patchView(view.id, {
      config: { ...view.config, colorRules: next },
    });
  };

  const addRule = () => {
    const property = properties[0];
    if (!property) return;
    update([
      ...rules,
      {
        id: makeRuleId(),
        propertyId: property.id,
        operator: defaultOperator(property),
        bg: "yellowLight1",
      },
    ]);
  };

  const setRule = (id: string, patch: Partial<ColorRule>) =>
    update(rules.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)));

  return (
    <Panel
      title={t("Set colour conditions")}
      target={
        <ToolbarButton
          icon={IconPaint}
          label={
            rules.length
              ? t("{{count}} colour fills", { count: rules.length })
              : t("Colour fill")
          }
          active={rules.length > 0}
          aria-label={t("Colour fill")}
        />
      }
    >
      {rules.map((rule) => {
        const property = properties.find(
          (entry) => entry.id === rule.propertyId,
        );
        if (!property) return null;
        return (
          <div className={classes.colorRule} key={rule.id}>
            <div className={classes.ruleRow}>
              <RuleTarget
                property={property}
                rule={rule}
                properties={properties}
                onChange={(patch) => setRule(rule.id, patch)}
              />
              {operatorNeedsValue(rule.operator) && (
                <RuleValue
                  property={property}
                  rule={rule}
                  ctx={ctx}
                  onChange={(value) => setRule(rule.id, { value })}
                />
              )}
              <DeleteRule
                onClick={() => update(rules.filter((entry) => entry.id !== rule.id))}
              />
            </div>
            <div className={classes.ruleRow}>
              <span className={classes.colorLabel}>{t("Fill colour")}</span>
              <ColorMenu
                value={rule.bg}
                shades={["Light2", "Light1"]}
                label={t("Fill colour")}
                onChange={(bg) => setRule(rule.id, { bg })}
              />
              <span className={classes.colorLabel}>{t("Text colour")}</span>
              <ColorMenu
                value={rule.text}
                shades={["Bright", "", "Dark1"]}
                label={t("Text colour")}
                onChange={(text) => setRule(rule.id, { text })}
              />
              {rule.bg && (
                <span
                  className={classes.colorSample}
                  style={{
                    backgroundColor: getChoiceSolid(rule.bg, dark),
                    color: rule.text
                      ? getChoiceSolid(rule.text, dark)
                      : undefined,
                  }}
                >
                  {t("Sample")}
                </span>
              )}
            </div>
          </div>
        );
      })}

      <AddCondition label={t("Add condition")} onClick={addRule} />
    </Panel>
  );
}

/**
 * The bar under a view: how many records it shows. The summaries of the
 * fields are in the row under the grid, one under each column.
 */
export function StatisticsBar({
  rows,
  hidden = false,
}: {
  rows: BaseRow[];
  hidden?: boolean;
}) {
  const { t } = useTranslation();

  if (hidden) return null;

  return (
    <div className={classes.statsBar}>
      <span className={classes.recordCount}>
        {t("{{count}} records", { count: rows.length })}
      </span>
    </div>
  );
}
