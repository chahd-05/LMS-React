
import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse, delay } from "msw";

import { server } from "../../test/server";
import { queryKeys } from "../../lib/queryKeys";
import { useEnrollInCourse } from "../../features/learner/useEnrollInCourse";

const courseId = "507f1f77bcf86cd799439011";
const user = { id: "learner-123", role: "learner" };
const course = {
  id: courseId,
  title: "React Fundamentals",
};

const enrollmentQueryKey = queryKeys.enrollments.byLearner(user.id);

describe("useEnrollInCourse", () => {
  let queryClient;
  let wrapper;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    queryClient.setQueryData(enrollmentQueryKey, []);

    wrapper = ({ children }) => (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    );
  });

  it("keeps the optimistic enrollment when the API succeeds", async () => {
    server.use(
      http.post(
        `http://localhost:3000/api/courses/${courseId}/enroll`,
        async () => {
          await delay(100);

          return HttpResponse.json({
            enrollment: {
              course: { id: courseId },
              status: "active",
              progress: 0,
            },
          });
        }
      )
    );

    const { result } = renderHook(
      () => useEnrollInCourse({ courseId, user, course }),
      { wrapper }
    );

    act(() => {
      result.current.mutation.mutate();
    });

    // Optimistic update kayban 9bel ma API trje3.
    await waitFor(() => {
      const enrollments = queryClient.getQueryData(enrollmentQueryKey);

      expect(enrollments).toHaveLength(1);
      expect(enrollments[0].optimistic).toBe(true);
    });

    await waitFor(() => {
      expect(result.current.mutation.isSuccess).toBe(true);
    });

    expect(result.current.enrollmentStatus).toBe("enrolled");
  });

  it("rolls back the optimistic enrollment when the API fails", async () => {
    server.use(
      http.post(
        `http://localhost:3000/api/courses/${courseId}/enroll`,
        async () => {
          await delay(100);

          return HttpResponse.json(
            { message: "Simulated enrollment failure" },
            { status: 500 }
          );
        }
      )
    );

    const { result } = renderHook(
      () => useEnrollInCourse({ courseId, user, course }),
      { wrapper }
    );

    act(() => {
      result.current.mutation.mutate();
    });

    // Kanverifiw belli l'optimistic state qbel failure.
    await waitFor(() => {
      const enrollments = queryClient.getQueryData(enrollmentQueryKey);

      expect(enrollments).toHaveLength(1);
      expect(enrollments[0].optimistic).toBe(true);
    });

    await waitFor(() => {
      expect(result.current.mutation.isError).toBe(true);
    });

    // Rollback: cache khaso يرجع l array khawya.
    expect(queryClient.getQueryData(enrollmentQueryKey)).toEqual([]);
    expect(result.current.enrollmentStatus).toBe("error");
    expect(result.current.enrollmentError).toBe(
      "Simulated enrollment failure"
    );
  });
});
