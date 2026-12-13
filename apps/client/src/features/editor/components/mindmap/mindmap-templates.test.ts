import { describe, expect, it } from "vitest";
import {
  instantiateMindMap,
  mindMapTemplates,
} from "./mindmap-templates";

describe("the mind map templates", () => {
  it("are a topic with branches, every node with an id of its own", () => {
    for (const template of mindMapTemplates) {
      const data = instantiateMindMap(template, "zh-CN");
      const ids: string[] = [];
      const topics: string[] = [];
      const walk = (node: { id: string; topic: string; children?: any[] }) => {
        ids.push(node.id);
        topics.push(node.topic);
        node.children?.forEach(walk);
      };
      walk(data.nodeData);
      expect(topics.every(Boolean)).toBe(true);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBeGreaterThan(4);
    }
  });

  it("name their topics in the language of the app", () => {
    const [meeting] = mindMapTemplates;
    expect(instantiateMindMap(meeting, "zh-CN").nodeData.topic).toBe("会议纪要");
    expect(instantiateMindMap(meeting, "en-US").nodeData.topic).toBe(
      "Meeting minutes",
    );
  });

  it("give a new map a new set of ids each time", () => {
    const [meeting] = mindMapTemplates;
    expect(instantiateMindMap(meeting, "zh-CN").nodeData.id).not.toBe(
      instantiateMindMap(meeting, "zh-CN").nodeData.id,
    );
  });
});
