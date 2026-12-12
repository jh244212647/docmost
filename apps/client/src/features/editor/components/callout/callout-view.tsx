import { NodeViewContent, NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import {
  IconAlertTriangleFilled,
  IconBulbFilled,
  IconCircleCheckFilled,
  IconCircleXFilled,
  IconInfoCircleFilled,
} from "@tabler/icons-react";
import type { CSSProperties } from "react";
import clsx from "clsx";
import classes from "./callout.module.css";
import {
  CalloutType,
  getReadableTextColor,
  sanitizeCalloutColor,
} from "@docmost/editor-ext";

export default function CalloutView(props: NodeViewProps) {
  const { node } = props;
  const { type, icon, backgroundColor, borderColor, textColor } = node.attrs;

  const background = sanitizeCalloutColor(backgroundColor);
  const border = sanitizeCalloutColor(borderColor);
  // A custom fill without an explicit text colour picks black or white, so the
  // block stays readable whichever theme the reader is on.
  const text =
    sanitizeCalloutColor(textColor) ??
    (background ? getReadableTextColor(background) : null);

  const style = {
    ...(background && { "--callout-bg": background }),
    ...(border && { "--callout-border": border }),
    ...(text && { "--callout-text": text }),
    // A custom fill makes the type's accent colour meaningless (a blue icon on
    // a blue panel), so the icon follows the text colour instead.
    ...(background && { "--callout-accent": text ?? "currentColor" }),
  } as CSSProperties;

  return (
    <NodeViewWrapper>
      <div
        className={clsx(
          classes.root,
          type === "default" ? classes.typeDefault : classes[type] ?? classes.info,
        )}
        style={style}
        data-callout-type={type}
      >
        <span className={classes.icon} contentEditable={false}>
          {getCalloutIcon(type, icon)}
        </span>
        <NodeViewContent className={classes.content} />
      </div>
    </NodeViewWrapper>
  );
}

function getCalloutIcon(type: CalloutType, customIcon?: string) {
  if (customIcon && customIcon.trim() !== "") {
    return <span className={classes.emoji}>{customIcon}</span>;
  }

  switch (type) {
    case "info":
      return <IconInfoCircleFilled />;
    case "note":
      return <IconBulbFilled />;
    case "success":
      return <IconCircleCheckFilled />;
    case "warning":
      return <IconAlertTriangleFilled />;
    case "danger":
      return <IconCircleXFilled />;
    default:
      return <IconInfoCircleFilled />;
  }
}
