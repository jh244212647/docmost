/**
 * A small hand-off between the places that want a button's settings opened
 * (the slash menu, the button's own toolbar) and the button's view, which
 * owns the dialog.
 */
export interface DocButtonEditRequest {
  /** Position of the button in the document. */
  pos: number;
  /** True when the button was just inserted and has never been saved. */
  fresh: boolean;
}

let pending: DocButtonEditRequest | null = null;
const listeners = new Set<(request: DocButtonEditRequest) => void>();

export function requestDocButtonEdit(pos: number, fresh: boolean): void {
  const request = { pos, fresh };
  pending = request;
  listeners.forEach((listener) => listener(request));
}

/** Takes a request for the button at `pos`, if one is waiting. */
export function consumeDocButtonEdit(pos: number): DocButtonEditRequest | null {
  if (pending?.pos !== pos) return null;
  const request = pending;
  pending = null;
  return request;
}

export function subscribeDocButtonEdit(
  listener: (request: DocButtonEditRequest) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
