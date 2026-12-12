import { useAtom } from "jotai";
import { currentPageEditModeAtom } from "@/features/editor/atoms/editor-atoms.ts";
import { PageEditMode } from "@/features/user/types/user.types.ts";

/**
 * Whether the page is being edited or viewed. The mode starts from the
 * user's default and can be switched for the session; it is not saved.
 */
export function usePageEditMode() {
  const [editMode, setEditMode] = useAtom(currentPageEditModeAtom);

  return {
    editMode,
    changeEditMode: (mode: PageEditMode) => setEditMode(mode),
  };
}
