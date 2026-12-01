import client from "../api";

export const enrollInCourseApi = async (courseId) => {
  const response = await client.post(`/courses/${courseId}/enroll`);
  return response.data;
};

export const getMyEnrollmentsApi = async ({ signal } = {}) => {
  const response = await client.get("/enrollments/me", { signal });
  return response.data;
};