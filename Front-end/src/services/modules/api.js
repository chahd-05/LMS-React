import client from "../api";

export const getTrainerCourseModulesApi = (courseId, { signal } = {}) =>
  client.get(`/trainer/courses/${courseId}/modules`, { signal });

export const getModuleResourcesApi = (moduleId, { signal } = {}) =>
  client.get(`/modules/${moduleId}/resources`, { signal });

export const createModuleApi = (courseId, moduleData) =>
  client.post(`/courses/${courseId}/modules`, moduleData);

export const updateModuleApi = (moduleId, moduleData) =>
  client.put(`/courses/modules/${moduleId}`, moduleData);

export const createResourceApi = (moduleId, resourceData) =>
  client.post(`/modules/${moduleId}/resources`, resourceData);

export const uploadResourceApi = (moduleId, formData, config = {}) =>
  client.post(`/modules/${moduleId}/resources/upload`, formData, config);

export const updateResourceApi = (moduleId, resourceId, resourceData) =>
  client.put(`/modules/${moduleId}/resources/${resourceId}`, resourceData);

export const deleteResourceApi = (moduleId, resourceId) =>
  client.delete(`/modules/${moduleId}/resources/${resourceId}`);
