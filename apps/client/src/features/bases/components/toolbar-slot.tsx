import { createContext, useContext } from "react";
import { createPortal } from "react-dom";
import classes from "@/features/bases/styles/views.module.css";

const ToolbarSlotContext = createContext<HTMLElement | null>(null);
const ToolbarRightSlotContext = createContext<HTMLElement | null>(null);

/**
 * Where the controls of the view being shown go. The toolbar of a base
 * provides the places; a view that is shown without that toolbar (on its
 * own, in a harness) shows its controls in a row of its own.
 */
export const ToolbarSlotProvider = ToolbarSlotContext.Provider;
export const ToolbarRightSlotProvider = ToolbarRightSlotContext.Provider;

/** The controls a view adds to the toolbar, after "Add record". */
export function ViewToolbarSlot({ children }: { children: React.ReactNode }) {
  const slot = useContext(ToolbarSlotContext);
  if (slot) return createPortal(children, slot);
  return <div className={classes.viewHeader}>{children}</div>;
}

/** The controls a view adds to the right end of the toolbar. */
export function ViewToolbarRightSlot({
  children,
}: {
  children: React.ReactNode;
}) {
  const slot = useContext(ToolbarRightSlotContext);
  if (slot) return createPortal(children, slot);
  return (
    <>
      <span className={classes.viewHeaderSpacer} />
      {children}
    </>
  );
}
