
import { getCourseByIdApi } from "../../services/courses/api";

export const fetchCourseDetails = async (courseId, { signal } = {}) => {
  const response = await getCourseByIdApi(courseId, { signal });
  const course = response.data?.data;
  const responseCourseId = course?.id || course?._id;

  if (
    !course ||
    typeof course !== "object" ||
    String(responseCourseId).toLowerCase() !== courseId.toLowerCase()
  ) {
    throw new Error("Unexpected course details response.");
  }

  return {
    ...course,
    id: responseCourseId,
  };
};
