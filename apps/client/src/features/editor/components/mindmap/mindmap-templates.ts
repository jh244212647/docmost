import { generateUUID, type MindElixirData, type NodeObj } from "mind-elixir";

/** A topic of a template in both languages the app ships. */
type Topic = [zh: string, en: string];
type TemplateNode = { topic: Topic; children?: TemplateNode[] };

export type MindMapTemplate = {
  id: string;
  root: TemplateNode;
};

const topic = (zh: string, en: string, children: TemplateNode[] = []) => ({
  topic: [zh, en] as Topic,
  children,
});

/** What a new mind map can start from, in the order they are listed. */
export const mindMapTemplates: MindMapTemplate[] = [
  {
    id: "meeting",
    root: topic("会议纪要", "Meeting minutes", [
      topic("议题", "Topics", [topic("议题一", "Topic 1"), topic("议题二", "Topic 2")]),
      topic("结论", "Decisions"),
      topic("待办", "To-do", [topic("负责人", "Owner"), topic("截止时间", "Due date")]),
    ]),
  },
  {
    id: "brainstorm",
    root: topic("头脑风暴", "Brainstorm", [
      topic("想法一", "Idea 1"),
      topic("想法二", "Idea 2"),
      topic("想法三", "Idea 3"),
      topic("想法四", "Idea 4"),
    ]),
  },
  {
    id: "project",
    root: topic("项目规划", "Project plan", [
      topic("目标", "Goal"),
      topic("里程碑", "Milestones", [
        topic("M1", "M1"),
        topic("M2", "M2"),
        topic("M3", "M3"),
      ]),
      topic("资源", "Resources"),
      topic("风险", "Risks"),
    ]),
  },
  {
    id: "reading",
    root: topic("读书笔记", "Reading notes", [
      topic("核心观点", "Key ideas"),
      topic("论据", "Evidence"),
      topic("疑问", "Questions"),
      topic("行动", "Actions"),
    ]),
  },
  {
    id: "analysis",
    root: topic("问题分析", "Problem analysis", [
      topic("问题", "Problem"),
      topic("原因", "Causes", [
        topic("人", "People"),
        topic("流程", "Process"),
        topic("工具", "Tools"),
        topic("环境", "Environment"),
      ]),
      topic("对策", "Countermeasures"),
    ]),
  },
  {
    id: "weekly",
    root: topic("本周计划", "Weekly plan", [
      topic("重点", "Priorities"),
      topic("待办", "To-do"),
      topic("会议", "Meetings"),
      topic("复盘", "Review"),
    ]),
  },
];

/** A new map from a template: every node gets an id of its own. */
export function instantiateMindMap(
  template: MindMapTemplate,
  language: string,
): MindElixirData {
  const english = !language.startsWith("zh");
  const build = (node: TemplateNode): NodeObj => ({
    id: generateUUID(),
    topic: node.topic[english ? 1 : 0],
    ...(node.children?.length
      ? { children: node.children.map(build) }
      : {}),
  });
  return { nodeData: build(template.root) };
}
