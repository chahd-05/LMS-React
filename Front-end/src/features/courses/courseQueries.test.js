import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchCourseDetails } from "./courseQueries";
import { getCourseByIdApi } from "../../services/courses/api";

vi.mock("../../services/courses/api", () => ({
  getCourseByIdApi: vi.fn(),
}));

describe("fetchCourseDetails", () => {
  const courseId = "507f1f77bcf86cd799439011";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns course details when the API response is valid", async () => {
    const course = {
      _id: courseId,
      title: "React Fundamentals",
    };

    getCourseByIdApi.mockResolvedValue({
      data: { data: course },
    });

    const result = await fetchCourseDetails(courseId);

    expect(getCourseByIdApi).toHaveBeenCalledWith(courseId, {
      signal: undefined,
    });
    expect(result).toEqual({
      ...course,
      id: courseId,
    });
  });

  it("supports an API response using the id field", async () => {
    const course = {
      id: courseId,
      title: "React Fundamentals",
    };

    getCourseByIdApi.mockResolvedValue({
      data: { data: course },
    });

    const result = await fetchCourseDetails(courseId);

    expect(result.id).toBe(courseId);
  });

  it("throws when the API returns a different course id", async () => {
    getCourseByIdApi.mockResolvedValue({
      data: {
        data: {
          id: "another-course",
          title: "Other course",
        },
      },
    });

    await expect(fetchCourseDetails(courseId)).rejects.toThrow(
      "Unexpected course details response."
    );
  });

  it("throws when the API response has no course", async () => {
    getCourseByIdApi.mockResolvedValue({
      data: { data: null },
    });

    await expect(fetchCourseDetails(courseId)).rejects.toThrow(
      "Unexpected course details response."
    );
  });

  it("forwards the abort signal to the API", async () => {
    const controller = new AbortController();

    getCourseByIdApi.mockResolvedValue({
      data: {
        data: {
          id: courseId,
          title: "React Fundamentals",
        },
      },
    });

    await fetchCourseDetails(courseId, {
      signal: controller.signal,
    });

    expect(getCourseByIdApi).toHaveBeenCalledWith(courseId, {
      signal: controller.signal,
    });
  });
});