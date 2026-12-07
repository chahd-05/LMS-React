import { describe, expect, it } from "vitest";
import { getHomePath } from "./roleHomePath";

describe("getHomePath", () => {
  it.each([
    ["learner", "/learner"],
    ["trainer", "/trainer/courses"],
    ["admin", "/admin/courses"],
  ])("routes %s to its dashboard", (role, path) => {
    expect(getHomePath(role)).toBe(path);
  });

  it("does not default an unknown role to trainer routes", () => {
    expect(getHomePath("unknown")).toBe("/login");
  });
});
