import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { DiagramPlaceholder } from "../common/diagram-placeholder";
import { useDiagramEditor } from "../common/use-diagram-editor";
import { MindmapEditor } from "./mindmap-editor";

export default function MindmapView({
  editor,
  node,
  selected,
  getPos,
}: NodeViewProps) {
  const editing = useDiagramEditor(editor, "mindmap");
  return (
    <NodeViewWrapper data-drag-handle>
      <DiagramPlaceholder
        editor={editor}
        node={node}
        selected={selected}
        type="mindmap"
        onOpen={(name) => void editing.open(node, getPos, name)}
      />
      {editing.session && (
        <MindmapEditor session={editing.session} onClose={editing.close} />
      )}
    </NodeViewWrapper>
  );
}
