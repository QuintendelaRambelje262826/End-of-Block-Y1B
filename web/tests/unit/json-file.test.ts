import { describe, expect, it } from "vitest";
import { compactJson } from "@/scripts/json-file";

describe("compactJson", () => {
  it("puts the smallest objects and lists on one line", () => {
    expect(compactJson({ teams: [{ id: "a", code: "AA" }], form: ["W", "L"], none: [] })).toBe(
      '{\n  "teams": [\n    { "id": "a", "code": "AA" }\n  ],\n  "form": ["W", "L"],\n  "none": []\n}\n',
    );
  });
  it("never changes a text", () => {
    const value = { names: ["[ x ]", "{  y  }", "two\nlines", " spaces "], one: { name: "[ z ]" } };
    expect(JSON.parse(compactJson(value))).toEqual(value);
  });
});
