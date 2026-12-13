import { Suspense } from "react";
import { lazyWithPrefetch } from "@/lib/lazy-prefetch.ts";
import { NodeViewProps } from "@tiptap/react";

const MindmapView = lazyWithPrefetch(
  () => import("@/features/editor/components/mindmap/mindmap-view.tsx"),
);

export default function MindmapViewLazy(props: NodeViewProps) {
  return (
    <Suspense fallback={null}>
      <MindmapView {...props} />
    </Suspense>
  );
}
