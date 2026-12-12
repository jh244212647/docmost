/**
 * Presses and drags inside an embedded base that the editor must keep out of.
 *
 * A press on the document normally makes the editor take a selection on the
 * block under the pointer. That is right for the grid, but a view that drags
 * on mousedown (the gantt: bars, resize handles, dependency links) would
 * have its drag taken over by the editor. Those views mark the parts they
 * own with these attributes.
 */
const PRESS_TARGETS = [
  "data-timeline-bar",
  "data-timeline-creatable",
  "data-timeline-resize",
  "data-timeline-link",
  "data-timeline-remove-dependency",
  "data-dependency-arrow",
  "data-kanban-card",
]
  .map((attribute) => `[${attribute}]`)
  .join(", ");

export function isEmbedPress(event: Event): boolean {
  return (
    event.type === "mousedown" &&
    event.target instanceof Element &&
    event.target.closest(PRESS_TARGETS) !== null
  );
}

/** The drag type a kanban card carries, so a column can tell its own drag. */
export const ROW_DRAG_TYPE = "application/x-base-row";

const DRAG_EVENTS = new Set([
  "dragover",
  "dragenter",
  "dragleave",
  "drop",
  "dragend",
]);

/**
 * A drag the base started. Left alone, the editor would take the block's
 * selection for the thing being dragged and move the whole embed when the
 * card is dropped.
 */
export function isEmbedDrag(event: Event): boolean {
  if (event.type === "dragstart") {
    return (
      event.target instanceof Element &&
      event.target.closest("[data-kanban-card], [data-calendar-event]") !== null
    );
  }
  return (
    DRAG_EVENTS.has(event.type) &&
    event instanceof DragEvent &&
    Array.from(event.dataTransfer?.types ?? []).includes(ROW_DRAG_TYPE)
  );
}
