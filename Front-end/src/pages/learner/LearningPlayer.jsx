
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Button from "../../components/common/Button";
import ErrorMessage from "../../components/common/ErrorMessage";
import Loading from "../../components/common/Loading";
import { queryKeys } from "../../lib/queryKeys";
import { getCourseByIdApi } from "../../services/courses/api";
import {
  completeModuleApi,
  consultResourceApi,
  getCourseModulesApi,
  getCourseProgressApi,
  getModuleResourceProgressApi,
  getCourseResumeApi,
  getModuleResourcesApi,
  getResourceFileApi,
} from "../../services/learning/api";

const isObjectId = (id) => /^[a-f\d]{24}$/i.test(id || "");
const entityId = (entity) => entity?.id || entity?._id || "";

const getErrorMessage = (error, fallback) =>
  error.response?.data?.message || error.message || fallback;

const getModuleStatus = (moduleIndex, currentIndex, resume, hasConsulted) => {
  if (resume.courseCompleted) return "completed";
  if (moduleIndex < currentIndex) return "completed";
  if (moduleIndex > currentIndex) return "locked";
  return hasConsulted ? "in_progress" : "accessible";
};

const statusLabels = {
  accessible: "Accessible",
  in_progress: "In progress",
  completed: "Completed",
  locked: "Locked",
};

function readProgress(progress) {
  const numericFields = [
    "percentage",
    "completedModules",
    "totalModules",
    "consultedResources",
    "totalResources",
  ];

  if (
    !progress ||
    numericFields.some((field) => typeof progress[field] !== "number") ||
    progress.percentage < 0 ||
    progress.percentage > 100
  ) {
    throw new Error("The server returned an unexpected course progress response.");
  }

  return progress;
}

function readCourse(response, courseId) {
  const course = response?.data?.data;
  const id = entityId(course);

  if (
    !course ||
    String(id).toLowerCase() !== courseId.toLowerCase() ||
    typeof course.title !== "string"
  ) {
    throw new Error("The server returned unexpected course details.");
  }

  return course;
}

function readModules(response) {
  const modules = response?.data?.data;

  if (!Array.isArray(modules)) {
    throw new Error("The server returned an unexpected modules response.");
  }

  return modules.map((module) => {
    const id = entityId(module);

    if (!isObjectId(id) || typeof module.title !== "string") {
      throw new Error("The server returned an invalid course module.");
    }

    return { ...module, id: String(id) };
  });
}

function readResume(response, courseId, modules) {
  const resume = response?.data?.data;

  if (
    !resume ||
    String(resume.courseId).toLowerCase() !== courseId.toLowerCase() ||
    typeof resume.courseCompleted !== "boolean"
  ) {
    throw new Error("The server returned an unexpected course progression response.");
  }

  readProgress(resume.progress);

  const currentModuleId = entityId(resume.currentModule);
  const currentIndex = currentModuleId
    ? modules.findIndex(
      (module) => module.id.toLowerCase() === currentModuleId.toLowerCase()
    )
    : -1;

  if (
    (currentModuleId && currentIndex < 0) ||
    (!currentModuleId && modules.length > 0 && !resume.courseCompleted)
  ) {
    throw new Error("The course progression response does not match its modules.");
  }

  return { ...resume, currentIndex };
}

function readResources(response, moduleId) {
  const resources = response?.data?.data;

  if (!Array.isArray(resources)) {
    throw new Error("The server returned an unexpected resources response.");
  }

  return resources.map((resource) => {
    const id = entityId(resource);

    if (
      !isObjectId(id) ||
      String(resource.module).toLowerCase() !== moduleId.toLowerCase()
    ) {
      throw new Error("The server returned an invalid course resource.");
    }

    return { ...resource, id: String(id) };
  });
}

function readResourceProgress(response, moduleId, resources) {
  const progress = response?.data?.data;

  if (
    String(response?.data?.moduleId).toLowerCase() !== moduleId.toLowerCase() ||
    !Array.isArray(progress) ||
    progress.length !== resources.length
  ) {
    throw new Error("The server returned unexpected resource progress.");
  }

  const resourceIds = new Set(
    resources.map((resource) => resource.id.toLowerCase())
  );
  const progressByResource = {};

  for (const item of progress) {
    const resourceId = String(item.resourceId || "").toLowerCase();

    if (
      !resourceIds.has(resourceId) ||
      typeof item.consulted !== "boolean" ||
      Object.hasOwn(progressByResource, resourceId)
    ) {
      throw new Error("The server returned invalid resource progress.");
    }

    progressByResource[resourceId] = item.consulted;
  }

  return progressByResource;
}

function isHttpUrl(value) {
  return /^https?:\/\//i.test(value || "");
}

function UploadedResourceContent({ moduleId, resource, onUnauthorized }) {
  const [fileState, setFileState] = useState({
    blob: null,
    url: "",
  });

  const objectUrl =
    fileState.blob === fileQuery.data?.data ? fileState.url : "";

  const fileQuery = useQuery({
    queryKey: queryKeys.learning.file(moduleId, resource.id),
    queryFn: ({ signal }) =>
      getResourceFileApi(moduleId, resource.id, { signal }),
    enabled: Boolean(moduleId && resource.id),
  });

  useEffect(() => {
    if (fileQuery.error?.response?.status === 401) {
      onUnauthorized?.();
    }
  }, [fileQuery.error, onUnauthorized]);

  useEffect(() => {
  const blob = fileQuery.data?.data;

  if (!blob) return undefined;

  const url = URL.createObjectURL(blob);
  setFileState({ blob, url });

  return () => URL.revokeObjectURL(url);
}, [fileQuery.data]);

  if (fileQuery.isPending) {
    return <p role="status">Loading protected resource...</p>;
  }

  if (fileQuery.isError) {
    return (
      <ErrorMessage
        message={getErrorMessage(
          fileQuery.error,
          "Unable to load this uploaded resource."
        )}
      />
    );
  }

  if (!objectUrl) {
    return <p role="status">Preparing protected resource...</p>;
  }

  if (resource.type === "image") {
    return (
      <img
        className="learning-resource-media"
        src={objectUrl}
        alt={resource.originalName || "Course resource"}
      />
    );
  }

  if (resource.type === "document") {
    return (
      <iframe
        className="learning-resource-document"
        src={objectUrl}
        title={resource.originalName || "Course document"}
      />
    );
  }

  return <p role="status">This uploaded resource type is not supported.</p>;
}

function ResourceContent({ moduleId, resource, onUnauthorized }) {
  if (resource.fileAvailable) {
    return (
      <UploadedResourceContent
        moduleId={moduleId}
        resource={resource}
        onUnauthorized={onUnauthorized}
      />
    );
  }

  const url = typeof resource.url === "string" ? resource.url.trim() : "";
  const title =
    resource.originalName ||
    `${resource.type || "Resource"} ${resource.order || ""}`.trim();

  if (!url || !isHttpUrl(url)) {
    return (
      <p role="status">
        This resource has no external URL or available uploaded file.
      </p>
    );
  }

  if (resource.type === "video") {
    return (
      <div>
        <video
          className="learning-resource-media"
          controls
          preload="metadata"
          src={url}
        >
          Your browser cannot play this video.
        </video>
        <p>
          <a href={url} target="_blank" rel="noopener noreferrer">
            Open video in a new tab
          </a>
        </p>
      </div>
    );
  }

  if (resource.type === "image") {
    return <img className="learning-resource-media" src={url} alt={title} />;
  }

  if (resource.type === "document" || resource.type === "link") {
    return (
      <p>
        <a href={url} target="_blank" rel="noopener noreferrer">
          Open {resource.type === "document" ? "document" : "external resource"} in
          a new tab
        </a>
      </p>
    );
  }

  return (
    <p role="status">
      The backend does not provide a viewer for the “{resource.type}” resource
      type.
    </p>
  );
}

function LearningPlayer({ onUnauthorized }) {
  const { courseId, moduleId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedResourceIndex, setSelectedResourceIndex] = useState(0);
  const [resourceMessage, setResourceMessage] = useState("");
  const [resourceError, setResourceError] = useState("");
  const [progressError, setProgressError] = useState("");
  const [moduleMessage, setModuleMessage] = useState("");
  const [moduleError, setModuleError] = useState("");

  const validCourseId = isObjectId(courseId);
  const validModuleId = !moduleId || isObjectId(moduleId);

  const courseQuery = useQuery({
    queryKey: queryKeys.learning.course(courseId),
    queryFn: ({ signal }) =>
      getCourseByIdApi(courseId, { signal }).then((response) =>
        readCourse(response, courseId)
      ),
    enabled: validCourseId,
  });

  const modulesQuery = useQuery({
    queryKey: queryKeys.learning.modules(courseId),
    queryFn: ({ signal }) =>
      getCourseModulesApi(courseId, { signal }).then(readModules),
    enabled: validCourseId,
  });

  const resumeQuery = useQuery({
    queryKey: queryKeys.learning.resume(courseId),
    queryFn: ({ signal }) =>
      getCourseResumeApi(courseId, { signal }).then((response) =>
        readResume(response, courseId, modulesQuery.data)
      ),
    enabled: validCourseId && modulesQuery.isSuccess,
  });

  const selectedModuleIndex = modulesQuery.data?.findIndex(
    (module) => module.id.toLowerCase() === (moduleId || "").toLowerCase()
  ) ?? -1;

  const selectedModule =
    selectedModuleIndex >= 0
      ? modulesQuery.data[selectedModuleIndex]
      : null;

  const isLocked =
    Boolean(selectedModule && resumeQuery.data) &&
    getModuleStatus(
      selectedModuleIndex,
      resumeQuery.data.currentIndex,
      resumeQuery.data,
      false
    ) === "locked";

  const resourcesQuery = useQuery({
    queryKey: queryKeys.learning.resources(selectedModule?.id),
    queryFn: ({ signal }) =>
      getModuleResourcesApi(selectedModule.id, { signal }).then((response) =>
        readResources(response, selectedModule.id)
      ),
    enabled: Boolean(
      selectedModule && resumeQuery.isSuccess && !isLocked
    ),
  });

  const resourceProgressQuery = useQuery({
    queryKey: queryKeys.learning.resourceProgress(selectedModule?.id),
    queryFn: ({ signal }) =>
      getModuleResourceProgressApi(selectedModule.id, { signal }).then(
        (response) =>
          readResourceProgress(
            response,
            selectedModule.id,
            resourcesQuery.data
          )
      ),
    enabled: Boolean(
      selectedModule &&
      resourcesQuery.isSuccess &&
      !isLocked
    ),
  });

  const progressQuery = useQuery({
    queryKey: queryKeys.learning.progress(courseId),
    queryFn: ({ signal }) =>
      getCourseProgressApi(courseId, { signal }).then((response) =>
        readProgress(response?.data?.data)
      ),
    enabled: false,
  });

  const consultMutation = useMutation({
    mutationFn: (resourceId) => consultResourceApi(resourceId),
  });

  const completeMutation = useMutation({
    mutationFn: (id) => completeModuleApi(id),
  });

  const isLoading =
    courseQuery.isPending ||
    modulesQuery.isPending ||
    (modulesQuery.isSuccess && resumeQuery.isPending) ||
    (Boolean(selectedModule) &&
      !isLocked &&
      (resourcesQuery.isPending || resourceProgressQuery.isPending));

  const queries = [
    courseQuery,
    modulesQuery,
    resumeQuery,
    resourcesQuery,
    resourceProgressQuery,
    progressQuery,
  ];

  const queryError = queries.find(
    (query) => query.isError && query.error
  )?.error;

  useEffect(() => {
    if (
      queryError?.response?.status === 401 ||
      consultMutation.error?.response?.status === 401 ||
      completeMutation.error?.response?.status === 401
    ) {
      onUnauthorized?.();
    }
  }, [
    queryError,
    consultMutation.error,
    completeMutation.error,
    onUnauthorized,
  ]);

  useEffect(() => {
    if (
      !moduleId &&
      resumeQuery.isSuccess &&
      resumeQuery.data.currentModule
    ) {
      navigate(
        `/learn/${courseId}/modules/${entityId(resumeQuery.data.currentModule)}`,
        { replace: true }
      );
    }
  }, [courseId, moduleId, navigate, resumeQuery.data, resumeQuery.isSuccess]);

  useEffect(() => {
  const timeoutId = setTimeout(() => {
    setSelectedResourceIndex(0);
    setResourceMessage("");
    setResourceError("");
    setProgressError("");
    setModuleMessage("");
    setModuleError("");
  }, 0);

  return () => clearTimeout(timeoutId);
}, [courseId, moduleId]);

  const resources = resourcesQuery.data || [];
  const consultedResources = resourceProgressQuery.data || {};
  const currentResource = resources[selectedResourceIndex] || null;

  const hasConsultedCurrentModule = resources.some(
    (resource) => consultedResources[resource.id.toLowerCase()]
  );

  const currentModuleStatus =
  selectedModule && resumeQuery.data
    ? getModuleStatus(
        selectedModuleIndex,
        resumeQuery.data.currentIndex,
        resumeQuery.data,
        hasConsultedCurrentModule
      )
    : "";

  const handleConsultResource = async () => {
    if (
      !currentResource ||
      consultedResources[currentResource.id.toLowerCase()] ||
      consultMutation.isPending
    ) {
      return;
    }

    setResourceMessage("");
    setResourceError("");
    setProgressError("");

    try {
      const response = await consultMutation.mutateAsync(currentResource.id);
      const progress = response?.data?.data;

      if (
        !progress ||
        String(progress.resource).toLowerCase() !==
        currentResource.id.toLowerCase() ||
        progress.consulted !== true
      ) {
        throw new Error("The server did not confirm resource consultation.");
      }

      setResourceMessage("The backend recorded this resource as consulted.");

      await queryClient.invalidateQueries({
        queryKey: queryKeys.learning.resourceProgress(selectedModule.id),
      });

      try {
        await progressQuery.refetch();
      } catch (error) {
        setProgressError(
          getErrorMessage(
            error,
            "The resource was recorded, but course progress could not be refreshed."
          )
        );
      }
    } catch (error) {
      if (error.response?.status === 401) {
        onUnauthorized?.();
        return;
      }

      setResourceError(
        getErrorMessage(error, "Unable to mark this resource as completed.")
      );
    }
  };

  const handleCompleteModule = async () => {
    if (
      !selectedModule ||
      currentModuleStatus === "completed" ||
      completeMutation.isPending
    ) {
      return;
    }

    setModuleMessage("");
    setModuleError("");

    try {
      const response = await completeMutation.mutateAsync(selectedModule.id);
      const completion = response?.data?.data;

      if (
        !completion ||
        completion.status !== "completed" ||
        String(completion.module).toLowerCase() !==
        selectedModule.id.toLowerCase()
      ) {
        throw new Error("The server did not confirm module completion.");
      }

      const updatedResumeResponse = await getCourseResumeApi(courseId);
      const updatedResume = readResume(
        updatedResumeResponse,
        courseId,
        modulesQuery.data
      );

      queryClient.setQueryData(
        queryKeys.learning.resume(courseId),
        updatedResume
      );

      if (updatedResume.progress) {
        queryClient.setQueryData(
          queryKeys.learning.progress(courseId),
          updatedResume.progress
        );
      }

      setModuleMessage("Module completion was confirmed by the backend.");

      if (updatedResume.currentModule) {
        const nextModuleId = entityId(updatedResume.currentModule);

        if (nextModuleId.toLowerCase() !== selectedModule.id.toLowerCase()) {
          navigate(`/learn/${courseId}/modules/${nextModuleId}`);
        }
      }
    } catch (error) {
      if (error.response?.status === 401) {
        onUnauthorized?.();
        return;
      }

      setModuleError(
        getErrorMessage(error, "Unable to complete this module.")
      );
    }
  };

  if (!validCourseId || !validModuleId) {
    return (
      <main className="page">
        <h1>Learning content not found</h1>
        <ErrorMessage message="The course or module ID is invalid or unavailable." />
        <Link to="/learner">Back to My Courses</Link>
      </main>
    );
  }

  if (isLoading) {
    return <Loading message="Loading your course and progress..." />;
  }

  if (queryError) {
    const notFound = [400, 404].includes(queryError.response?.status);

    if (notFound) {
      return (
        <main className="page">
          <h1>Learning content not found</h1>
          <ErrorMessage message="The course or module ID is invalid or unavailable." />
          <Link to="/learner">Back to My Courses</Link>
        </main>
      );
    }

    const message =
      queryError.response?.status === 403
        ? "You need an active enrollment in this course to use the Learning Player."
        : getErrorMessage(queryError, "Unable to load the Learning Player.");

    return (
      <main className="page">
        <h1>Learning Player</h1>
        <ErrorMessage message={message} />
        <Button
          onClick={() => {
            void queryClient.invalidateQueries({
              queryKey: queryKeys.learning.all,
            });
          }}
        >
          Retry
        </Button>
      </main>
    );
  }

  if (!courseQuery.data || !modulesQuery.data || !resumeQuery.data) {
    return null;
  }

  if (moduleId && !selectedModule) {
    return (
      <main className="page">
        <h1>Learning content not found</h1>
        <ErrorMessage message="The course or module ID is invalid or unavailable." />
        <Link to="/learner">Back to My Courses</Link>
      </main>
    );
  }

  if (!moduleId && resumeQuery.data.currentModule) {
    return <Loading message="Opening your current module..." />;
  }

  const progress = progressQuery.data || resumeQuery.data.progress;

  const getStatusForModule = (module, index) =>
    getModuleStatus(
      index,
      resumeQuery.data.currentIndex,
      resumeQuery.data,
      module.id === selectedModule?.id && hasConsultedCurrentModule
    );

  return (
    <main className="page learning-player-page">
      <p>
        <Link to="/learner">My Courses</Link>
      </p>

      <header className="page-header">
        <div>
          <h1>{courseQuery.data.title}</h1>
          <p>
            {selectedModule
              ? selectedModule.title
              : resumeQuery.data.courseCompleted
                ? "Course completed"
                : "Course modules"}
          </p>
        </div>

        <div className="learning-progress" aria-label="Course progress">
          <strong>{progress.percentage}% complete</strong>
          <progress max="100" value={progress.percentage}>
            {progress.percentage}%
          </progress>
          <span>
            {progress.completedModules} of {progress.totalModules} modules
            completed · {progress.consultedResources} of{" "}
            {progress.totalResources} resources consulted
          </span>
        </div>
      </header>

      <div className="learning-player">
        <aside className="learning-sidebar" aria-label="Course modules">
          <h2>Modules</h2>

          {modulesQuery.data.length === 0 ? (
            <p>This course does not have any published modules yet.</p>
          ) : (
            <ol className="learning-module-list">
              {modulesQuery.data.map((module, index) => {
                const status = getStatusForModule(module, index);
                const selected = module.id === selectedModule?.id;

                return (
                  <li key={module.id}>
                    <button
                      type="button"
                      className="learning-module-button"
                      disabled={status === "locked"}
                      aria-current={selected ? "page" : undefined}
                      onClick={() =>
                        navigate(`/learn/${courseId}/modules/${module.id}`)
                      }
                    >
                      <span>{module.title}</span>
                      <small>{statusLabels[status]}</small>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </aside>

        <section className="learning-content-panel">
          {resumeQuery.data.courseCompleted && !selectedModule ? (
            <div className="empty-state">
              <h2>Course completed</h2>
              <p>The backend confirms that all published modules are complete.</p>
            </div>
          ) : !selectedModule ? (
            <div className="empty-state">
              <h2>No learning modules available</h2>
              <p>
                There are no published modules to display for this course yet.
              </p>
            </div>
          ) : isLocked ? (
            <div className="empty-state" role="status">
              <h2>Module locked</h2>
              <p>
                The backend has not advanced the course to this module yet.
                Complete the current module first.
              </p>
            </div>
          ) : (
            <>
              <div className="learning-module-heading">
                <div>
                  <h2>{selectedModule.title}</h2>
                  <p>
                    Module status:{" "}
                    <strong>{statusLabels[currentModuleStatus]}</strong>
                  </p>
                </div>
                <span>
                  Module {selectedModuleIndex + 1} of {modulesQuery.data.length}
                </span>
              </div>

              {selectedModule.description && <p>{selectedModule.description}</p>}

              {resources.length === 0 ? (
                <div className="empty-state">
                  <h3>No resources in this module</h3>
                  <p>
                    You can ask the backend to complete this module; any
                    mandatory quiz requirements are enforced there.
                  </p>
                </div>
              ) : (
                <>
                  <nav
                    className="learning-resource-navigation"
                    aria-label="Resources"
                  >
                    {resources.map((resource, index) => (
                      <button
                        key={resource.id}
                        type="button"
                        aria-current={
                          index === selectedResourceIndex ? "page" : undefined
                        }
                        onClick={() => setSelectedResourceIndex(index)}
                      >
                        Resource {index + 1}
                        {consultedResources[resource.id.toLowerCase()]
                          ? " · Consulted"
                          : ""}
                      </button>
                    ))}
                  </nav>

                  {currentResource && (
                    <article className="learning-resource-viewer">
                      <header>
                        <h3>
                          {currentResource.originalName ||
                            `${currentResource.type || "Resource"} ${currentResource.order || selectedResourceIndex + 1
                            }`}
                        </h3>
                        <span>
                          {selectedResourceIndex + 1} of {resources.length}
                        </span>
                      </header>

                      <ResourceContent
                        moduleId={selectedModule.id}
                        resource={currentResource}
                        onUnauthorized={onUnauthorized}
                      />

                      <div className="learning-resource-actions">
                        {currentModuleStatus !== "completed" && (
                          <Button
                            onClick={handleConsultResource}
                            disabled={
                              consultMutation.isPending ||
                              Boolean(
                                consultedResources[
                                currentResource.id.toLowerCase()
                                ]
                              )
                            }
                          >
                            {consultMutation.isPending
                              ? "Saving..."
                              : consultedResources[
                                currentResource.id.toLowerCase()
                              ]
                                ? "Marked as completed"
                                : "Mark as completed"}
                          </Button>
                        )}

                        <div>
                          <Button
                            variant="secondary"
                            disabled={selectedResourceIndex === 0}
                            onClick={() =>
                              setSelectedResourceIndex((index) => index - 1)
                            }
                          >
                            Previous resource
                          </Button>

                          <Button
                            variant="secondary"
                            disabled={
                              selectedResourceIndex >= resources.length - 1
                            }
                            onClick={() =>
                              setSelectedResourceIndex((index) => index + 1)
                            }
                          >
                            Next resource
                          </Button>
                        </div>
                      </div>

                      <p className="learning-api-note">
                        Resource consultation state is loaded from the backend
                        and restored when you return to this module.
                      </p>

                      {resourceMessage && (
                        <p role="status">{resourceMessage}</p>
                      )}
                      {resourceError && (
                        <ErrorMessage message={resourceError} />
                      )}
                      {progressError && (
                        <ErrorMessage message={progressError} />
                      )}
                    </article>
                  )}
                </>
              )}

              {currentModuleStatus === "completed" ? (
                <p role="status">This module is completed.</p>
              ) : (
                <div className="learning-module-actions">
                  <Button
                    onClick={handleCompleteModule}
                    disabled={completeMutation.isPending}
                  >
                    {completeMutation.isPending
                      ? "Completing..."
                      : "Complete module"}
                  </Button>

                  {moduleMessage && <p role="status">{moduleMessage}</p>}
                  {moduleError && <ErrorMessage message={moduleError} />}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export default LearningPlayer;
