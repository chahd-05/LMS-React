import client from "../api";

export const getCourseModulesApi = (courseId, { signal } = {}) => {
  return client.get(`/courses/${courseId}/modules`, { signal });
};

export const getModuleResourcesApi = (moduleId, { signal } = {}) => {
  return client.get(`/modules/${moduleId}/resources`, { signal });
};

export const getModuleResourceProgressApi = (moduleId, { signal } = {}) => {
  return client.get(`/modules/${moduleId}/resources/progress`, { signal });
};

export const getResourceFileApi = (moduleId, resourceId, { signal } = {}) => {
  return client.get(
    `/modules/${moduleId}/resources/${resourceId}/file`,
    { signal, responseType: "blob" },
  );
};

export const getCourseResumeApi = (courseId, { signal } = {}) => {
  return client.get(`/courses/${courseId}/resume`, { signal });
};

export const getCourseProgressApi = (courseId, { signal } = {}) => {
  return client.get(`/courses/${courseId}/progress`, { signal });
};

export const consultResourceApi = (resourceId) => {
  return client.post(`/modules/${resourceId}/consult`);
};

export const completeModuleApi = (moduleId) => {
  return client.post(`/modules/${moduleId}/complete`);
};
