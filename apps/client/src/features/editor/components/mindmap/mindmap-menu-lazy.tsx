import { Suspense } from "react";
import { lazyWithPrefetch } from "@/lib/lazy-prefetch.ts";
import { EditorMenuProps } from "@/features/editor/components/table/types/types.ts";

const MindmapMenu = lazyWithPrefetch(
  () => import("@/features/editor/components/mindmap/mindmap-menu.tsx"),
);

export default function MindmapMenuLazy(props: EditorMenuProps) {
  return (
    <Suspense fallback={null}>
      <MindmapMenu {...props} />
    </Suspense>
  );
}
