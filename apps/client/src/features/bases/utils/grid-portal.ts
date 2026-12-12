/**
 * The grid's overlay editors are portalled into `#portal`, an element the
 * grid expects to find in the document. The grid gives the cell's position
 * in viewport coordinates, so the portal is fixed to the viewport: a static
 * one would place the editor by the document's origin and leave it behind as
 * soon as the document is scrolled.
 */
export function ensurePortal() {
  if (typeof document === "undefined") return;
  let portal = document.getElementById("portal");
  if (!portal) {
    portal = document.createElement("div");
    portal.id = "portal";
    document.body.appendChild(portal);
  }
  portal.style.position = "fixed";
  portal.style.top = "0";
  portal.style.left = "0";
  portal.style.width = "0";
  portal.style.height = "0";
  // Above the app's header, below its dialogs and popovers.
  portal.style.zIndex = "150";
}
