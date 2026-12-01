import client from "../api";

export const getCourseLearnersApi = (courseId, { signal } = {}) =>
  client.get(`/trainer/courses/${courseId}/learners`, { signal });
