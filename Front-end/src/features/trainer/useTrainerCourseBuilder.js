
import { useMemo } from "react";
import {
    useMutation,
    useQueries,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";
import { queryKeys } from "../../lib/queryKeys";
import { getCoursesApi } from "../../services/courses/api";
import {
    createModuleApi,
    createResourceApi,
    deleteResourceApi,
    getModuleResourcesApi,
    getTrainerCourseModulesApi,
    updateModuleApi,
    updateResourceApi,
    uploadResourceApi,
} from "../../services/modules/api";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

const getId = (entity) => {
    const id = entity?.id || entity?._id;
    return id == null ? "" : String(id);
};

const sameId = (first, second) =>
    String(first || "").toLowerCase() === String(second || "").toLowerCase();

const sortByOrder = (items) =>
    [...items].sort((first, second) => first.order - second.order);

const readListResponse = (response, label) => {
    const body = response?.data;

    if (
        !body ||
        !Number.isInteger(body.count) ||
        !Array.isArray(body.data) ||
        body.count !== body.data.length
    ) {
        throw new Error(`The server returned an unexpected ${label} response.`);
    }

    return body.data;
};

const getApiError = (error, fallback) => {
    const validationErrors = error.response?.data?.errors;

    const validationMessage = Array.isArray(validationErrors)
        ? validationErrors
            .map(({ field, message }) => `${field}: ${message}`)
            .join(" ")
        : "";

    return (
        validationMessage ||
        error.response?.data?.message ||
        error.message ||
        fallback
    );
};

const shouldRetry = (failureCount, error) => {
    const status = error.response?.status;

    if ([401, 403, 404].includes(status)) return false;

    return failureCount < 1;
};

function useTrainerCourseBuilder(courseId, onUnauthorized) {
    const queryClient = useQueryClient();
    const validCourseId = OBJECT_ID_PATTERN.test(courseId || "");

    // Trainer courses: reuse the same cache as course management.
    const coursesQuery = useQuery({
        queryKey: queryKeys.courses.list({ role: "trainer" }),
        queryFn: async ({ signal }) => {
            try {
                const response = await getCoursesApi("trainer", { signal });
                const body = response?.data;

                if (
                    !body ||
                    typeof body.message !== "string" ||
                    !Array.isArray(body.data)
                ) {
                    throw new Error("The server returned unexpected course details.");
                }

                return body.data;
            } catch (error) {
                if (error.response?.status === 401) onUnauthorized?.();
                throw error;
            }
        },
        enabled: validCourseId,
        retry: shouldRetry,
    });

    const course = useMemo(
        () =>
            coursesQuery.data?.find((item) =>
                sameId(getId(item), courseId)
            ) || null,
        [coursesQuery.data, courseId]
    );

    // Modules belonging to this course.
    const modulesQuery = useQuery({
        queryKey: queryKeys.modules.byCourse(courseId),
        queryFn: async ({ signal }) => {
            try {
                const response = await getTrainerCourseModulesApi(courseId, {
                    signal,
                });

                return readListResponse(response, "modules").map((module) => {
                    const id = getId(module);

                    if (
                        !id ||
                        !sameId(module.course, courseId) ||
                        !Number.isInteger(module.order)
                    ) {
                        throw new Error("The server returned an invalid course module.");
                    }

                    return { ...module, id };
                });
            } catch (error) {
                if (error.response?.status === 401) onUnauthorized?.();
                throw error;
            }
        },
        enabled: validCourseId,
        retry: shouldRetry,
    });

    const moduleList = useMemo(
        () => modulesQuery.data ?? [],
        [modulesQuery.data]
    );

    // Each module has its own resources query and cache.
    const resourceQueries = useQueries({
        queries: moduleList.map((module) => ({
            queryKey: queryKeys.resources.byModule(module.id),
            queryFn: async ({ signal }) => {
                try {
                    const response = await getModuleResourcesApi(module.id, {
                        signal,
                    });

                    return sortByOrder(
                        readListResponse(response, "resources").map((resource) => {
                            const id = getId(resource);

                            if (!id || !sameId(resource.module, module.id)) {
                                throw new Error(
                                    "The server returned a resource linked to another module."
                                );
                            }

                            return { ...resource, id };
                        })
                    );
                } catch (error) {
                    if (error.response?.status === 401) onUnauthorized?.();
                    throw error;
                }
            },
            enabled: Boolean(module.id),
            retry: shouldRetry,
        })),
    });

    const modules = useMemo(
        () =>
            sortByOrder(
                moduleList.map((module, index) => ({
                    ...module,
                    resources: resourceQueries[index]?.data || [],
                }))
            ),
        [moduleList, resourceQueries]
    );

    const resourceError = resourceQueries.find((query) => query.error)?.error;

    const error =
        coursesQuery.error ||
        modulesQuery.error ||
        resourceError ||
        (coursesQuery.isSuccess && !course
            ? new Error("Course not found in your trainer account.")
            : null);

    const isLoading =
        coursesQuery.isLoading ||
        modulesQuery.isLoading ||
        resourceQueries.some((query) => query.isLoading);

    const handleMutationError = (error) => {
        if (error.response?.status === 401) onUnauthorized?.();
    };

    const invalidateModules = () =>
        queryClient.invalidateQueries({
            queryKey: queryKeys.modules.byCourse(courseId),
        });

    const invalidateResources = (moduleId) =>
        queryClient.invalidateQueries({
            queryKey: queryKeys.resources.byModule(moduleId),
        });

    const createModuleMutation = useMutation({
        mutationFn: ({ courseId: id, payload }) =>
            createModuleApi(id, payload),
        onSuccess: async (response) => {
            const module = response?.data?.data;

            if (!module || !getId(module) || !sameId(module.course, courseId)) {
                throw new Error("The server returned an invalid module.");
            }

            await invalidateModules();
        },
        onError: handleMutationError,
    });

    const updateModuleMutation = useMutation({
        mutationFn: ({ moduleId, payload }) =>
            updateModuleApi(moduleId, payload),
        onSuccess: async (response) => {
            const module = response?.data?.data;

            if (!module || !getId(module) || !sameId(module.course, courseId)) {
                throw new Error("The server returned an invalid module.");
            }

            await invalidateModules();
        },
        onError: handleMutationError,
    });

    const createResourceMutation = useMutation({
        mutationFn: ({ moduleId, payload }) =>
            createResourceApi(moduleId, payload),
        onSuccess: async (response, variables) => {
            const resource = response?.data?.data;

            if (
                !resource ||
                !getId(resource) ||
                !sameId(resource.module, variables.moduleId)
            ) {
                throw new Error(
                    "The server returned a resource linked to another module."
                );
            }

            await invalidateResources(variables.moduleId);
        },
        onError: handleMutationError,
    });

    const updateResourceMutation = useMutation({
        mutationFn: ({ moduleId, resourceId, payload }) =>
            updateResourceApi(moduleId, resourceId, payload),
        onSuccess: async (response, variables) => {
            const resource = response?.data?.data;

            if (
                !resource ||
                !getId(resource) ||
                !sameId(resource.module, variables.moduleId)
            ) {
                throw new Error(
                    "The server returned a resource linked to another module."
                );
            }

            await invalidateResources(variables.moduleId);
        },
        onError: handleMutationError,
    });

    const uploadResourceMutation = useMutation({
        mutationFn: ({ moduleId, formData, onUploadProgress }) =>
            uploadResourceApi(moduleId, formData, {
                onUploadProgress,
            }),
        onSuccess: async (response, variables) => {
            const resource = response?.data?.data;

            if (
                !resource ||
                !getId(resource) ||
                !sameId(resource.module, variables.moduleId) ||
                !["document", "image"].includes(resource.type)
            ) {
                throw new Error("The server returned an invalid uploaded resource.");
            }

            await invalidateResources(variables.moduleId);
        },
        onError: handleMutationError,
    });

    const deleteResourceMutation = useMutation({
        mutationFn: ({ moduleId, resourceId }) =>
            deleteResourceApi(moduleId, resourceId),
        onSuccess: async (_response, variables) => {
            await invalidateResources(variables.moduleId);
        },
        onError: handleMutationError,
    });

    return {
        course,
        modules,
        isLoading,
        error: error ? getApiError(error, "Unable to load the course builder.") : "",
        refetch: () => Promise.all([
            coursesQuery.refetch(),
            modulesQuery.refetch(),
            ...resourceQueries.map((query) => query.refetch()),
        ]),

        createModule: (id, payload) =>
            createModuleMutation.mutateAsync({ courseId: id, payload }),

        updateModule: (moduleId, payload) =>
            updateModuleMutation.mutateAsync({ moduleId, payload }),

        createResource: (moduleId, payload) =>
            createResourceMutation.mutateAsync({ moduleId, payload }),

        updateResource: (moduleId, resourceId, payload) =>
            updateResourceMutation.mutateAsync({
                moduleId,
                resourceId,
                payload,
            }),

        uploadResource: (moduleId, formData, onUploadProgress) =>
            uploadResourceMutation.mutateAsync({
                moduleId,
                formData,
                onUploadProgress,
            }),

        deleteResource: (moduleId, resourceId) =>
            deleteResourceMutation.mutateAsync({ moduleId, resourceId }),
    };
}

export default useTrainerCourseBuilder;
