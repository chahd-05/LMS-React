
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { queryKeys } from "../../lib/queryKeys";
import { enrollInCourseApi } from "../../services/enrollments/api";


export function useEnrollInCourse({
  courseId,
  user,
  course,
  onUnauthorized,
}) {
  const queryClient = useQueryClient();
  const [enrollmentStatus, setEnrollmentStatus] = useState("idle");
  const [enrollmentError, setEnrollmentError] = useState("");

  const enrollmentQueryKey = queryKeys.enrollments.byLearner(
    user?.id || user?._id || "current"
  );

  const mutation = useMutation({
    mutationFn: async () => {
      const response = await enrollInCourseApi(courseId);
      const enrollment = response?.enrollment;

      const enrolledCourseId =
        enrollment?.course && typeof enrollment.course === "object"
          ? enrollment.course.id || enrollment.course._id
          : enrollment?.course;

      if (
        !enrollment ||
        String(enrolledCourseId).toLowerCase() !== courseId.toLowerCase() ||
        enrollment.status !== "active" ||
        typeof enrollment.progress !== "number"
      ) {
        throw new Error("Unexpected enrollment response.");
      }

      return enrollment;
    },

    onMutate: async () => {
      await queryClient.cancelQueries({
        queryKey: enrollmentQueryKey,
        exact: true,
      });

      const previousEnrollments =
        queryClient.getQueryData(enrollmentQueryKey);

      // Optimistic update: n'affichiwch enrollment direct.
      queryClient.setQueryData(enrollmentQueryKey, (old = []) => {
        if (!Array.isArray(old)) return old;

        const alreadyExists = old.some((item) => {
          const existingCourseId =
            item?.course?.id || item?.course?._id || item?.course;

          return String(existingCourseId) === String(courseId);
        });

        if (alreadyExists) return old;

        return [
          ...old,
          {
            course: { ...course, id: courseId },
            status: "active",
            progress: 0,
            optimistic: true,
          },
        ];
      });

      setEnrollmentError("");
      setEnrollmentStatus("idle");

      return { previousEnrollments };
    },

    onSuccess: () => {
      setEnrollmentStatus("enrolled");
      setEnrollmentError("");
    },

    onError: (error, variables, context) => {
      // Rollback: nrj3o cache l'état li kan 9bel request.
      if (context?.previousEnrollments === undefined) {
        queryClient.removeQueries({
          queryKey: enrollmentQueryKey,
          exact: true,
        });
      } else {
        queryClient.setQueryData(
          enrollmentQueryKey,
          context.previousEnrollments
        );
      }

      const status = error.response?.status;

      if (status === 409) {
        setEnrollmentStatus("already-enrolled");
        setEnrollmentError("");
        return;
      }

      if (status === 401) {
        onUnauthorized?.();
        return;
      }

      setEnrollmentStatus(
        status === 400 || status === 404 ? "unavailable" : "error"
      );

      setEnrollmentError(
        error.response?.data?.message ||
          error.message ||
          "Unable to enroll in this course. Please try again."
      );
    },

    onSettled: () => {
      // Server response howa l source of truth.
      return queryClient.invalidateQueries({
        queryKey: enrollmentQueryKey,
        exact: true,
      });
    },
  });

  return {
    mutation,
    enrollmentStatus,
    enrollmentError,
  };
}
