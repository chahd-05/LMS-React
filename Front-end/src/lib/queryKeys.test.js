import { describe, it, expect } from "vitest";
import { queryKeys } from "./queryKeys";

describe("queryKeys", () => {
  it("creates public catalog key", () => {
    expect(queryKeys.courses.publicCatalog()).toEqual([
      "courses",
      "public-catalog",
    ]);
  });

  it("creates course detail key", () => {
    expect(queryKeys.courses.detail("course-1")).toEqual([
      "courses",
      "detail",
      "course-1",
    ]);
  });

  it("creates filtered course list key", () => {
    const filters = { status: "published" };

    expect(queryKeys.courses.list(filters)).toEqual([
      "courses",
      "list",
      filters,
    ]);
  });

  it("creates learner enrollment key", () => {
    expect(queryKeys.enrollments.byLearner("learner-1")).toEqual([
      "enrollments",
      "learner",
      "learner-1",
    ]);
  });

  it("creates learning resource file key", () => {
    expect(queryKeys.learning.file("module-1", "resource-1")).toEqual([
      "learning",
      "file",
      "module-1",
      "resource-1",
    ]);
  });
});