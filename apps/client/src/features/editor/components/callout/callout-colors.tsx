import { useState } from "react";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import {
  ActionIcon,
  Button,
  ColorSwatch,
  Popover,
  Stack,
  Text,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import { IconCheck, IconPalette } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

interface PaletteColor {
  name: string;
  fill: string;
  border: string;
  text: string;
}

// One hue, three roles. The fill and border are light tints so the block
// stays calm on a white sheet; the text colour is the dark shade of the hue.
export const CALLOUT_PALETTE: PaletteColor[] = [
  { name: "Gray", fill: "#f2f3f5", border: "#dee0e3", text: "#1f2329" },
  { name: "Red", fill: "#fdecee", border: "#f9c6c9", text: "#a82e2e" },
  { name: "Orange", fill: "#fff4e0", border: "#ffd591", text: "#a85a00" },
  { name: "Yellow", fill: "#fffbe0", border: "#fce59a", text: "#8a6100" },
  { name: "Green", fill: "#e8f7ee", border: "#b4e3c5", text: "#1e7a3c" },
  { name: "Blue", fill: "#e8f3ff", border: "#b8d8ff", text: "#1d5fd6" },
  { name: "Purple", fill: "#f3ecff", border: "#d9c6ff", text: "#6a35c9" },
  { name: "Cyan", fill: "#e6f7f7", border: "#b2e3e3", text: "#0f6e6e" },
];

type ColorRole = "fill" | "border" | "text";

const ROLE_ATTR: Record<ColorRole, "backgroundColor" | "borderColor" | "textColor"> = {
  fill: "backgroundColor",
  border: "borderColor",
  text: "textColor",
};

interface CalloutColorsProps {
  editor: Editor;
}

/**
 * Fill, border and text colour pickers for the callout under the cursor, plus
 * a reset that hands the block back to its type's colours.
 */
export function CalloutColors({ editor }: CalloutColorsProps) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);

  const state = useEditorState({
    editor,
    selector: (ctx) => {
      const attrs = ctx.editor.getAttributes("callout");
      return {
        backgroundColor: attrs.backgroundColor || "",
        borderColor: attrs.borderColor || "",
        textColor: attrs.textColor || "",
      };
    },
  });

  const setColor = (role: ColorRole, color: string | null) => {
    editor
      .chain()
      .focus(undefined, { scrollIntoView: false })
      .updateCalloutColors({ [ROLE_ATTR[role]]: color })
      .run();
  };

  const reset = () => {
    editor
      .chain()
      .focus(undefined, { scrollIntoView: false })
      .resetCalloutColors()
      .run();
    setOpened(false);
  };

  const rows: { role: ColorRole; label: string; current: string }[] = [
    { role: "fill", label: t("Fill color"), current: state?.backgroundColor ?? "" },
    { role: "border", label: t("Border color"), current: state?.borderColor ?? "" },
    { role: "text", label: t("Text color"), current: state?.textColor ?? "" },
  ];

  return (
    <Popover
      width={232}
      position="bottom"
      opened={opened}
      onChange={setOpened}
      withArrow
      transitionProps={{ transition: "pop" }}
    >
      <Popover.Target>
        <Tooltip label={t("Colors")} withinPortal={false}>
          <ActionIcon
            variant="subtle"
            size="lg"
            aria-label={t("Colors")}
            onClick={() => setOpened(!opened)}
          >
            <IconPalette size={18} />
          </ActionIcon>
        </Tooltip>
      </Popover.Target>

      <Popover.Dropdown>
        <Stack gap="sm">
          {rows.map((row) => (
            <div key={row.role}>
              <Text size="xs" c="dimmed" mb={6}>
                {row.label}
              </Text>
              <div style={{ display: "flex", gap: 6 }}>
                {CALLOUT_PALETTE.map((item) => {
                  const color = item[row.role];
                  const selected = row.current.toLowerCase() === color;
                  return (
                    <UnstyledButton
                      key={item.name}
                      onClick={() => setColor(row.role, selected ? null : color)}
                      aria-label={t(item.name)}
                      title={t(item.name)}
                    >
                      <ColorSwatch
                        color={color}
                        size={20}
                        style={{
                          cursor: "pointer",
                          border: "1px solid rgba(0, 0, 0, 0.12)",
                        }}
                      >
                        {selected && (
                          <IconCheck
                            size={14}
                            style={{
                              color: row.role === "text" ? "#ffffff" : "#1f2329",
                            }}
                          />
                        )}
                      </ColorSwatch>
                    </UnstyledButton>
                  );
                })}
              </div>
            </div>
          ))}

          <Button variant="subtle" color="gray" size="xs" onClick={reset}>
            {t("Reset to default")}
          </Button>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
