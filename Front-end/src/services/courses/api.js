import client from "../api";

export const getCoursesApi = (role, { signal } = {}) => {
  if (role === "admin") {
    return client.get("/courses/catalog", { signal });
  }

  if (role === "trainer") {
    return client.get("/trainer/courses", { signal });
  }

  throw new Error(`Unsupported course role: ${String(role)}`);
};

export const getCourseByIdApi = (courseId, { signal } = {}) => {
  return client.get(`/courses/${courseId}`, { signal });
};

export const createCourseApi = (courseData) => {
  return client.post("/courses", courseData);
};

export const updateCourseApi = (courseId, courseData) => {
  return client.put(`/courses/${courseId}`, courseData);
};

export const updateCourseStatusApi = (courseId, status) => {
  return client.patch(`/courses/${courseId}/${status}`);
};