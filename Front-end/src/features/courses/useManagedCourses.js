import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { queryKeys } from "../../lib/queryKeys";

import {
  getCoursesApi,
  createCourseApi,
  updateCourseApi,
  updateCourseStatusApi,
} from "../../services/courses/api";

const normalizeCourseStatus = (course) => {
  const rawStatus =
    course.status || course.publicationStatus || "draft";

  const status = String(rawStatus).trim().toLowerCase();

  return ["draft", "published", "archived"].includes(status)
    ? status
    : "draft";
};

const fetchManagedCourses = async ({ queryKey, signal }) => {
  const role = queryKey[2]?.role;

  if (role !== "trainer" && role !== "admin") {
    throw new Error("Unable to load courses for this user role.");
  }

  const response = await getCoursesApi(role, { signal });
  const responseData = response.data;
  const responseCourses = responseData?.data;

  const hasExpectedResponseShape =
    role !== "trainer" ||
    typeof responseData?.message === "string";

  const hasCompleteCourses =
    Array.isArray(responseCourses) &&
    responseCourses.every((course) => {
      const rawStatus =
        course?.status || course?.publicationStatus;

      return (
        course &&
        typeof course === "object" &&
        (course.id || course._id) &&
        ["draft", "published", "archived"].includes(
          String(rawStatus || "").trim().toLowerCase()
        )
      );
    });

  if (!hasExpectedResponseShape || !hasCompleteCourses) {
    throw new Error("Unexpected courses response.");
  }

  return responseCourses.map((course) => ({
    ...course,
    id: course.id || course._id,
    status: normalizeCourseStatus(course),
  }));
};

export function useManagedCourses(role, onError) {
  const queryClient = useQueryClient();

  const coursesQuery = useQuery({
  queryKey: queryKeys.courses.list({ role }),
  queryFn: async (context) => {
    try {
      return await fetchManagedCourses(context);
    } catch (error) {
      onError?.(error);
      throw error;
    }
  },
  enabled: role === "trainer" || role === "admin",
  retry: (failureCount, error) => {
    const status = error.response?.status;

    if (status === 401 || status === 403) {
      return false;
    }

    return failureCount < 1;
  },
});

  
  const invalidateCourseLists = () =>
    queryClient.invalidateQueries({
      queryKey: queryKeys.courses.lists(),
    });

  const invalidateCourseDetail = (courseId) => {
    if (!courseId) return Promise.resolve();

    return queryClient.invalidateQueries({
      queryKey: queryKeys.courses.detail(courseId),
      exact: true,
    });
  };

  const mutationOptions = {
    onError,
  };

  const createCourseMutation = useMutation({
    mutationFn: async (courseData) => {
      const response = await createCourseApi(courseData);
      return response.data;
    },
    ...mutationOptions,
    onSuccess: invalidateCourseLists,
  });

  const updateCourseMutation = useMutation({
    mutationFn: async ({ courseId, courseData }) => {
      const response = await updateCourseApi(courseId, courseData);
      return response.data;
    },
    ...mutationOptions,
    onSuccess: async (_data, variables) => {
      await Promise.all([
        invalidateCourseLists(),
        invalidateCourseDetail(variables.courseId),
      ]);
    },
  });

  const updateCourseStatusMutation = useMutation({
    mutationFn: async ({ courseId, status }) => {
      const response = await updateCourseStatusApi(courseId, status);
      const updatedCourse = response.data?.data;

      const updatedCourseId =
        updatedCourse?.id || updatedCourse?._id;

      if (
        !updatedCourse ||
        String(updatedCourseId) !== String(courseId)
      ) {
        throw new Error(
          "The course status response was invalid."
        );
      }

      const normalizedStatus = normalizeCourseStatus(updatedCourse);

      if (normalizedStatus !== status) {
        throw new Error(
          "The server returned an unexpected course status."
        );
      }

      return response.data;
    },
    ...mutationOptions,
    onSuccess: async (_data, variables) => {
      await Promise.all([
        invalidateCourseLists(),
        invalidateCourseDetail(variables.courseId),
        queryClient.invalidateQueries({
          queryKey: queryKeys.courses.publicCatalog(),
          exact: true,
        }),
      ]);
    },
  });

  return {
    coursesQuery,
    createCourseMutation,
    updateCourseMutation,
    updateCourseStatusMutation,
  };
}
