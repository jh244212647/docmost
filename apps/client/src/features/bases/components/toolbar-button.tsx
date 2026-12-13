import clsx from "clsx";
import type { TablerIcon } from "@tabler/icons-react";
import classes from "@/features/bases/styles/base.module.css";

interface ToolbarButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  icon: TablerIcon;
  label: string;
  /** The feature is in use: the button is filled. */
  active?: boolean;
  onClick?: () => void;
  ref?: React.Ref<HTMLButtonElement>;
}

/** An icon with a label, as the view toolbar has them. */
export function ToolbarButton({
  icon: Icon,
  label,
  active = false,
  onClick,
  className,
  ref,
  ...rest
}: ToolbarButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={clsx(
        classes.toolbarButton,
        active && classes.toolbarButtonActive,
        className,
      )}
      onClick={onClick}
      {...rest}
    >
      <Icon size={16} stroke={1.75} />
      <span className={classes.toolbarButtonLabel}>{label}</span>
    </button>
  );
}

interface ToolbarIconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  icon: TablerIcon;
  onClick?: () => void;
  ref?: React.Ref<HTMLButtonElement>;
}

/** A toolbar button without a label, for the tools that need none. */
export function ToolbarIconButton({
  icon: Icon,
  onClick,
  className,
  ref,
  ...rest
}: ToolbarIconButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={clsx(classes.toolbarIconButton, className)}
      onClick={onClick}
      {...rest}
    >
      <Icon size={16} stroke={1.75} />
    </button>
  );
}
