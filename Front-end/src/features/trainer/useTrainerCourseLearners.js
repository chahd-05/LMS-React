
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "../../lib/queryKeys";
import { getCourseLearnersApi } from "../../services/trainer/api";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

const getLearnerId = (learner) => learner?.id || learner?._id;

const readLearners = (response) => {
  const body = response?.data;

  if (
    !body ||
    typeof body.message !== "string" ||
    !Array.isArray(body.data)
  ) {
    throw new Error("The server returned an unexpected learners response.");
  }

  return body.data.map((enrollment) => {
    const learner = enrollment?.learner;
    const id = getLearnerId(learner);

    if (
      !id ||
      typeof learner.name !== "string" ||
      typeof learner.email !== "string" ||
      !["active", "completed"].includes(enrollment.status) ||
      typeof enrollment.progress !== "number" ||
      !Number.isFinite(enrollment.progress) ||
      enrollment.progress < 0 ||
      enrollment.progress > 100
    ) {
      throw new Error("The server returned invalid learner enrollment data.");
    }

    return {
      id: String(id),
      name: learner.name,
      email: learner.email,
      enrollmentStatus: enrollment.status,
      progress: enrollment.progress,
      enrolledAt: enrollment.createdAt,
    };
  });
};

const shouldRetry = (failureCount, error) => {
  if ([401, 403, 404].includes(error.response?.status)) return false;
  return failureCount < 1;
};

function useTrainerCourseLearners(courseId, onUnauthorized) {
  return useQuery({
    queryKey: queryKeys.trainer.courseLearners(courseId),
    queryFn: async ({ signal }) => {
      try {
        const response = await getCourseLearnersApi(courseId, { signal });
        return readLearners(response);
      } catch (error) {
        if (error.response?.status === 401) onUnauthorized?.();
        throw error;
      }
    },
    enabled: OBJECT_ID_PATTERN.test(courseId || ""),
    retry: shouldRetry,
  });
}

export default useTrainerCourseLearners;
