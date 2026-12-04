
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMyEnrollmentsApi } from "../../services/enrollments/api";
import { queryKeys } from "../../lib/queryKeys";

export function useLearnerEnrollments(user) {
  const userId = user?.id || user?._id;

  const query = useQuery({
    queryKey: queryKeys.enrollments.byLearner(userId || "current"),
    queryFn: async ({ signal }) => {
      const enrollments = await getMyEnrollmentsApi({ signal });

      if (!Array.isArray(enrollments)) {
        throw new Error("Unexpected enrollment response.");
      }

      return enrollments;
    },
    enabled: user?.role === "learner" && Boolean(userId),
  });

  const enrolledCourses = useMemo(() => {
    return (query.data || [])
      .filter((enrollment) => {
        const course = enrollment?.course;
        return course && typeof course === "object" &&
          (course.id || course._id);
      })
      .map((enrollment) => ({
        ...enrollment.course,
        id: enrollment.course.id || enrollment.course._id,
        enrollmentStatus: enrollment.status,
        progress: enrollment.progress ?? 0,
      }));
  }, [query.data]);

  const warning = useMemo(() => {
    const skippedCount = (query.data || []).length - enrolledCourses.length;

    if (skippedCount <= 0) return "";

    const label = skippedCount === 1 ? "record" : "records";

    return `${skippedCount} enrollment ${label} did not include usable course details and could not be displayed.`;
  }, [query.data, enrolledCourses.length]);

  return {
    ...query,
    enrolledCourses,
    warning,
  };
}
