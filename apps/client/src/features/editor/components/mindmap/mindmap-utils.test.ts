import { describe, expect, it } from "vitest";
import { renderSvg } from "@erseco/mind-elixir-export-svg";
import { drawingSize } from "../common/diagram-size";
import {
  embedMindMap,
  mindMapFromSvg,
  newMindMap,
  sanitizeMindMap,
} from "./mindmap-utils";
import {
  instantiateMindMap,
  mindMapTemplates,
} from "./mindmap-templates";

const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>';

const fullMap = () => ({
  nodeData: {
    id: "root",
    topic: "中心主题",
    children: [
      {
        id: "a",
        topic: "分支",
        tags: ["标签"],
        icons: ["😀"],
        note: "备注",
        style: { color: "#3370ff" },
        children: [{ id: "b", topic: "子主题" }],
      },
    ],
  },
  arrows: [{ id: "r1", from: "a", to: "b", label: "关系" }],
  summaries: [{ id: "s1", label: "概要", parent: "root", start: 0, end: 0 }],
  direction: 2 as const,
  theme: {
    name: "Blue",
    palette: ["#3370ff"],
    cssVar: { "--root-bgcolor": "#3370ff" },
  },
});

describe("a mind map in its picture", () => {
  it("is found again, as it was put in", () => {
    const data = fullMap();
    expect(mindMapFromSvg(embedMindMap(PICTURE, data))).toEqual(data);
  });

  it("travels through the picture the editor draws", async () => {
    const data = instantiateMindMap(mindMapTemplates[0], "zh-CN");
    const { svg } = await renderSvg(data);
    const file = embedMindMap(svg, data);
    expect(mindMapFromSvg(file)).toEqual(data);
    const size = drawingSize(file);
    expect(size?.width).toBeGreaterThan(0);
    expect(size?.height).toBeGreaterThan(0);
  });

  it("is not found in a picture without one", () => {
    expect(mindMapFromSvg(PICTURE)).toBeNull();
  });

  it("is not found when what was put in is damaged", () => {
    const damaged = PICTURE.replace(
      "</svg>",
      '<metadata id="docmost-mindmap">not base64 json</metadata></svg>',
    );
    expect(mindMapFromSvg(damaged)).toBeNull();
  });

  it("is not put into what is no picture", () => {
    expect(() => embedMindMap("<p>text</p>", fullMap())).toThrow();
  });
});

describe("a new mind map", () => {
  it("is one topic with an id", () => {
    const data = newMindMap("主题");
    expect(data.nodeData.topic).toBe("主题");
    expect(data.nodeData.id).toBeTruthy();
    expect(data.nodeData.children ?? []).toEqual([]);
  });
});

describe("a mind map from a file", () => {
  it("is none when it is not one", () => {
    expect(sanitizeMindMap(null)).toBeNull();
    expect(sanitizeMindMap("map")).toBeNull();
    expect(sanitizeMindMap({})).toBeNull();
    expect(sanitizeMindMap({ nodeData: "root" })).toBeNull();
  });

  it("takes only what the editor draws", () => {
    const data = sanitizeMindMap({
      nodeData: {
        id: "root",
        topic: 42,
        dangerouslySetInnerHTML: "<img src=x onerror=alert(1)>",
        hyperLink: "javascript:alert(1)",
        metadata: { any: "thing" },
        children: [
          {
            id: "c",
            topic: "y",
            hyperLink: "https://example.com/a?b=1",
            image: { url: "javascript:alert(1)", width: 10, height: 10 },
            style: {
              color: "red; background:url(x)",
              background: "#fff",
              fontSize: "20",
            },
            tags: [{ text: "kept", className: "evil" }, "plain"],
          },
        ],
      },
      theme: {
        name: "T",
        palette: ["#fff", "url(x)"],
        cssVar: { "--bgcolor": "#fff", "--evil": "red", "--color": "red; }" },
      },
    })!;
    const child = data.nodeData.children![0];

    expect(data.nodeData.topic).toBe("");
    expect(data.nodeData.dangerouslySetInnerHTML).toBeUndefined();
    expect(data.nodeData.hyperLink).toBeUndefined();
    expect(data.nodeData.metadata).toBeUndefined();
    expect(child.hyperLink).toBe("https://example.com/a?b=1");
    expect(child.image).toBeUndefined();
    expect(child.style).toEqual({ background: "#fff", fontSize: "20" });
    expect(child.tags).toEqual(["kept", "plain"]);
    expect(data.theme).toEqual({
      name: "T",
      palette: ["#fff"],
      cssVar: { "--bgcolor": "#fff" },
    });
  });

  it("keeps a picture of a node only when it is one that can be shown", () => {
    const data = sanitizeMindMap({
      nodeData: {
        id: "root",
        topic: "x",
        image: { url: "/api/files/1/a.png", width: 20, height: 10 },
        children: [
          {
            id: "c",
            topic: "y",
            image: { url: "https://example.com/a.png", width: 20, height: 10 },
          },
        ],
      },
    })!;
    expect(data.nodeData.image).toEqual({
      url: "/api/files/1/a.png",
      width: 20,
      height: 10,
    });
    expect(data.nodeData.children![0].image?.url).toBe(
      "https://example.com/a.png",
    );
  });

  it("gives every node an id of its own", () => {
    const data = sanitizeMindMap({
      nodeData: {
        id: "same",
        topic: "x",
        children: [
          { id: "same", topic: "y" },
          { topic: "z", children: [{ id: "same", topic: "w" }] },
        ],
      },
    })!;
    const ids = [
      data.nodeData.id,
      data.nodeData.children![0].id,
      data.nodeData.children![1].id,
      data.nodeData.children![1].children![0].id,
    ];
    expect(new Set(ids).size).toBe(4);
  });

  it("keeps a relation and a summary only between its own nodes", () => {
    const data = sanitizeMindMap({
      nodeData: { id: "root", topic: "x", children: [{ id: "a", topic: "y" }] },
      arrows: [
        { id: "r1", from: "root", to: "a", label: "ok" },
        { id: "r2", from: "root", to: "gone", label: "no" },
      ],
      summaries: [
        { id: "s1", label: "ok", parent: "root", start: 0, end: 0 },
        { id: "s2", label: "no", parent: "gone", start: 0, end: 0 },
      ],
    })!;
    expect(data.arrows?.map((arrow) => arrow.id)).toEqual(["r1"]);
    expect(data.summaries?.map((summary) => summary.id)).toEqual(["s1"]);
  });

  it("stops where a map is too deep to draw", () => {
    let node: Record<string, unknown> = { id: "leaf", topic: "leaf" };
    for (let level = 0; level < 150; level++) {
      node = { id: `n${level}`, topic: `n${level}`, children: [node] };
    }
    let depth = 0;
    for (
      let current = sanitizeMindMap({ nodeData: node })!.nodeData;
      current.children?.length;
      current = current.children[0]
    ) {
      depth++;
    }
    expect(depth).toBeLessThanOrEqual(100);
  });
});
