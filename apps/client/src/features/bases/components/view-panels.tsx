import { useState } from "react";
import {
  ActionIcon,
  Button,
  Menu,
  MultiSelect,
  Popover,
  SegmentedControl,
  Select,
  Text,
  TextInput,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  IconArrowDown,
  IconArrowUp,
  IconChartBar,
  IconEye,
  IconEyeOff,
  IconFilter,
  IconArrowsSort,
  IconLayoutList,
  IconPlus,
  IconX,
} from "@tabler/icons-react";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import type {
  BaseProperty,
  BaseRow,
  BaseView,
  FilterOperator,
  FilterRule,
  SortRule,
  StatisticKind,
} from "@/features/bases/types";
import { getChoices } from "@/features/bases/utils/colors";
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

function RuleValue({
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

export function FilterPanel({ view, properties, mutations, ctx }: PanelProps) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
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
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-end"
      withinPortal
      shadow="md"
      radius="md"
      width={520}
    >
      <Popover.Target>
        <ToolbarButton
          icon={IconFilter}
          label={
            rules.length
              ? t("Filter by {{count}} conditions", { count: rules.length })
              : t("Filter")
          }
          active={rules.length > 0}
          tone="violet"
          aria-label={t("Filter")}
          onClick={() => setOpened((value) => !value)}
        />
      </Popover.Target>
      <Popover.Dropdown>
        <div className={classes.panel}>
          <Text size="xs" fw={500} c="dimmed">
            {t("Show records where")}
          </Text>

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
                    setRule(rule.id, {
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
                    setRule(rule.id, {
                      operator,
                      value: operatorNeedsValue(operator) ? rule.value : undefined,
                    });
                  }}
                />
                {operatorNeedsValue(rule.operator) && (
                  <RuleValue
                    property={property}
                    rule={rule}
                    ctx={ctx}
                    onChange={(value) => setRule(rule.id, { value })}
                  />
                )}
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="gray"
                  aria-label={t("Delete")}
                  onClick={() => update(rules.filter((entry) => entry.id !== rule.id))}
                >
                  <IconX size={14} />
                </ActionIcon>
              </div>
            );
          })}

          {!rules.length && (
            <Text size="xs" c="dimmed">
              {t("No conditions: every record is shown.")}
            </Text>
          )}

          <div className={classes.panelActions}>
            <Button
              size="xs"
              variant="subtle"
              color="gray"
              leftSection={<IconPlus size={14} />}
              onClick={addRule}
            >
              {t("Add condition")}
            </Button>
            {rules.length > 0 && (
              <Button
                size="xs"
                variant="subtle"
                color="gray"
                onClick={() => update([])}
              >
                {t("Clear")}
              </Button>
            )}
          </div>
        </div>
      </Popover.Dropdown>
    </Popover>
  );
}

export function SortPanel({ view, properties, mutations, ctx }: PanelProps) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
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
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-end"
      withinPortal
      shadow="md"
      radius="md"
      width={380}
    >
      <Popover.Target>
        <ToolbarButton
          icon={IconArrowsSort}
          label={
            rules.length
              ? t("Sort by {{count}} fields", { count: rules.length })
              : t("Sort")
          }
          active={rules.length > 0}
          tone="orange"
          aria-label={t("Sort")}
          onClick={() => setOpened((value) => !value)}
        />
      </Popover.Target>
      <Popover.Dropdown>
        <div className={classes.panel}>
          <Text size="xs" fw={500} c="dimmed">
            {t("Sort records by")}
          </Text>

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
              <ActionIcon
                size="sm"
                variant="subtle"
                color="gray"
                aria-label={t("Delete")}
                onClick={() => update(rules.filter((entry) => entry.id !== rule.id))}
              >
                <IconX size={14} />
              </ActionIcon>
            </div>
          ))}

          {!rules.length && (
            <Text size="xs" c="dimmed">
              {t("No sorting: records are in the order they were added.")}
            </Text>
          )}

          <div className={classes.panelActions}>
            <Button
              size="xs"
              variant="subtle"
              color="gray"
              leftSection={<IconPlus size={14} />}
              onClick={addRule}
            >
              {t("Add sort")}
            </Button>
            {rules.length > 0 && (
              <Button
                size="xs"
                variant="subtle"
                color="gray"
                onClick={() => update([])}
              >
                {t("Clear")}
              </Button>
            )}
          </div>
        </div>
      </Popover.Dropdown>
    </Popover>
  );
}

export function FieldsPanel({ view, properties, mutations, ctx }: PanelProps) {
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
    <Menu position="bottom-end" withinPortal shadow="md" radius="md">
      <Menu.Target>
        <ToolbarButton
          icon={IconEyeOff}
          label={
            hiddenCount
              ? t("{{count}} hidden", { count: hiddenCount })
              : t("Hidden fields")
          }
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

export function StatsPanel({ view, properties, mutations, ctx }: PanelProps) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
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
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-end"
      withinPortal
      shadow="md"
      radius="md"
      width={380}
    >
      <Popover.Target>
        <ToolbarButton
          icon={IconChartBar}
          label={t("Statistics")}
          active={configured.length > 0}
          aria-label={t("Statistics")}
          onClick={() => setOpened((value) => !value)}
        />
      </Popover.Target>
      <Popover.Dropdown>
        <div className={classes.panel}>
          <Text size="xs" fw={500} c="dimmed">
            {t("Summarize a field")}
          </Text>

          {configured.map((entry) => (
            <div className={classes.ruleRow} key={entry.id}>
              <span className={classes.statName}>{entry.name}</span>
              <span className={classes.statKind}>
                {t(STATISTIC_LABELS[stats[entry.id]])}
              </span>
              <ActionIcon
                size="sm"
                variant="subtle"
                color="gray"
                aria-label={t("Delete")}
                onClick={() => {
                  const next = { ...stats };
                  delete next[entry.id];
                  update(next);
                }}
              >
                <IconX size={14} />
              </ActionIcon>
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
      </Popover.Dropdown>
    </Popover>
  );
}

/** The field a table view groups its records by. */
export function GroupPanel({ view, properties, mutations }: PanelProps) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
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
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-end"
      withinPortal
      shadow="md"
      radius="md"
      width={260}
    >
      <Popover.Target>
        <ToolbarButton
          icon={IconLayoutList}
          label={
            current
              ? t("Grouped by {{field}}", { field: current.name })
              : t("Grouping")
          }
          active={!!current}
          aria-label={t("Group by")}
          onClick={() => setOpened((value) => !value)}
        />
      </Popover.Target>
      <Popover.Dropdown>
        <Select
          comboboxProps={{ withinPortal: false }}
          size="xs"
          label={t("Group by")}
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
      </Popover.Dropdown>
    </Popover>
  );
}

/**
 * The bar under a view: how many records it shows. The summaries of the
 * fields are in the row under the grid, one under each column.
 */
export function StatisticsBar({ rows }: { rows: BaseRow[] }) {
  const { t } = useTranslation();

  return (
    <div className={classes.statsBar}>
      <span className={classes.recordCount}>
        {t("{{count}} records", { count: rows.length })}
      </span>
    </div>
  );
}
