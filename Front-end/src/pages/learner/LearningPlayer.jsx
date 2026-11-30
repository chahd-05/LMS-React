import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import Button from "../../components/common/Button";
import ErrorMessage from "../../components/common/ErrorMessage";
import Loading from "../../components/common/Loading";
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

function readResume(response, courseId, modules) {
  const resume = response?.data?.data;
  const progress = resume?.progress;

  if (
    !resume ||
    String(resume.courseId).toLowerCase() !== courseId.toLowerCase() ||
    typeof resume.courseCompleted !== "boolean"
  ) {
    throw new Error("The server returned an unexpected course progression response.");
  }
  readProgress(progress);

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

  const resourceIds = new Set(resources.map((resource) => resource.id.toLowerCase()));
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
  const requestKey = `${moduleId}:${resource.id}`;
  const [fileState, setFileState] = useState({
    requestKey: "",
    url: "",
    error: "",
  });
  const currentFileState =
    fileState.requestKey === requestKey ? fileState : null;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let objectUrl = "";

    getResourceFileApi(moduleId, resource.id, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(response.data);
        setFileState({ requestKey, url: objectUrl, error: "" });
      })
      .catch((error) => {
        if (!active || controller.signal.aborted || error.code === "ERR_CANCELED") {
          return;
        }
        if (error.response?.status === 401) {
          onUnauthorized?.();
          return;
        }
        setFileState({
          requestKey,
          url: "",
          error:
            error.response?.data?.message ||
            "Unable to load this uploaded resource.",
        });
      });

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [moduleId, onUnauthorized, requestKey, resource.id]);

  if (!currentFileState) {
    return <p role="status">Loading protected resource...</p>;
  }

  if (currentFileState.error) {
    return <ErrorMessage message={currentFileState.error} />;
  }

  if (!currentFileState.url) {
    return <p role="status">Preparing protected resource...</p>;
  }

  if (resource.type === "image") {
    return (
      <img
        className="learning-resource-media"
        src={currentFileState.url}
        alt={resource.originalName || "Course resource"}
      />
    );
  }

  if (resource.type === "document") {
    return (
      <iframe
        className="learning-resource-document"
        src={currentFileState.url}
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
        <video className="learning-resource-media" controls preload="metadata" src={url}>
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
  const [retryCount, setRetryCount] = useState(0);
  const [pageState, setPageState] = useState({
    loading: true,
    error: "",
    notFound: false,
    data: null,
  });
  const [selectedResourceIndex, setSelectedResourceIndex] = useState(0);
  const [consultedResources, setConsultedResources] = useState({});
  const [resourceAction, setResourceAction] = useState({
    loadingId: "",
    error: "",
    message: "",
  });
  const [progressError, setProgressError] = useState("");
  const [moduleAction, setModuleAction] = useState({
    loading: false,
    error: "",
    message: "",
  });
  const pendingResources = useRef(new Set());
  const requestKey = `${courseId}:${moduleId || "current"}:${retryCount}`;
  const validCourseId = isObjectId(courseId);
  const validModuleId = !moduleId || isObjectId(moduleId);

  useEffect(() => {
    if (!validCourseId || !validModuleId) return undefined;

    const controller = new AbortController();
    let active = true;

    const loadPlayer = async () => {
      setPageState({ loading: true, error: "", notFound: false, data: null });
      setSelectedResourceIndex(0);
      setConsultedResources({});
      setResourceAction({ loadingId: "", error: "", message: "" });
      setProgressError("");
      setModuleAction({ loading: false, error: "", message: "" });

      try {
        const courseResponse = await getCourseByIdApi(courseId, {
          signal: controller.signal,
        });

        const course = courseResponse?.data?.data;
        const resolvedCourseId = entityId(course);
        if (
          !course ||
          String(resolvedCourseId).toLowerCase() !== courseId.toLowerCase() ||
          typeof course.title !== "string"
        ) {
          throw new Error("The server returned unexpected course details.");
        }

        const modulesResponse = await getCourseModulesApi(courseId, {
          signal: controller.signal,
        });
        const modules = readModules(modulesResponse);
        const resumeResponse = await getCourseResumeApi(courseId, {
          signal: controller.signal,
        });
        const resume = readResume(resumeResponse, courseId, modules);

        if (!moduleId) {
          if (resume.currentModule) {
            navigate(
              `/learn/${courseId}/modules/${entityId(resume.currentModule)}`,
              { replace: true }
            );
            return;
          }

          if (active) {
            setPageState({
              loading: false,
              error: "",
              notFound: false,
              data: {
                course,
                modules,
                resume,
                module: null,
                resources: [],
                locked: false,
              },
            });
          }
          return;
        }

        const selectedModuleIndex = modules.findIndex(
          (module) => module.id.toLowerCase() === moduleId.toLowerCase()
        );
        if (selectedModuleIndex < 0) {
          if (active) {
            setPageState({
              loading: false,
              error: "",
              notFound: true,
              data: null,
            });
          }
          return;
        }

        const selectedModule = modules[selectedModuleIndex];
        const status = getModuleStatus(
          selectedModuleIndex,
          resume.currentIndex,
          resume,
          false
        );

        if (status === "locked") {
          if (active) {
            setPageState({
              loading: false,
              error: "",
              notFound: false,
              data: {
                course,
                modules,
                resume,
                module: selectedModule,
                moduleIndex: selectedModuleIndex,
                resources: [],
                locked: true,
              },
            });
          }
          return;
        }

        const resourcesResponse = await getModuleResourcesApi(
          selectedModule.id,
          { signal: controller.signal }
        );
        const resources = readResources(resourcesResponse, selectedModule.id);
        const resourceProgressResponse = await getModuleResourceProgressApi(
          selectedModule.id,
          { signal: controller.signal }
        );
        const resourceProgress = readResourceProgress(
          resourceProgressResponse,
          selectedModule.id,
          resources
        );

        if (active) {
          setConsultedResources(resourceProgress);
          setPageState({
            loading: false,
            error: "",
            notFound: false,
            data: {
              course,
              modules,
              resume,
              module: selectedModule,
              moduleIndex: selectedModuleIndex,
              resources,
              locked: false,
            },
          });
        }
      } catch (error) {
        if (
          !active ||
          controller.signal.aborted ||
          error.code === "ERR_CANCELED"
        ) {
          return;
        }

        if (error.response?.status === 401) {
          onUnauthorized?.();
          return;
        }

        const notFound = [400, 404].includes(error.response?.status);
        setPageState({
          loading: false,
          error: notFound
            ? ""
            : error.response?.status === 403
              ? "You need an active enrollment in this course to use the Learning Player."
              : getErrorMessage(error, "Unable to load the Learning Player."),
          notFound,
          data: null,
        });
      }
    };

    void loadPlayer();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    courseId,
    moduleId,
    navigate,
    onUnauthorized,
    requestKey,
    validCourseId,
    validModuleId,
  ]);

  const data = pageState.data;
  const currentResource = data?.resources[selectedResourceIndex] || null;
  const hasConsultedCurrentModule = Boolean(
    data?.resources.some((resource) => consultedResources[resource.id])
  );
  const currentModuleStatus =
    data?.module
      ? getModuleStatus(
          data.moduleIndex,
          data.resume.currentIndex,
          data.resume,
          hasConsultedCurrentModule
        )
      : "";

  const handleConsultResource = async () => {
    if (
      !currentResource ||
      resourceAction.loadingId ||
      consultedResources[currentResource.id] ||
      pendingResources.current.has(currentResource.id)
    ) {
      return;
    }

    pendingResources.current.add(currentResource.id);
    setResourceAction({ loadingId: currentResource.id, error: "", message: "" });

    try {
      const response = await consultResourceApi(currentResource.id);
      const progress = response?.data?.data;
      if (
        !progress ||
        String(progress.resource).toLowerCase() !==
          currentResource.id.toLowerCase() ||
        progress.consulted !== true
      ) {
        throw new Error("The server did not confirm resource consultation.");
      }

      setConsultedResources((current) => ({
        ...current,
        [currentResource.id.toLowerCase()]: true,
      }));
      setResourceAction({
        loadingId: "",
        error: "",
        message: "The backend recorded this resource as consulted.",
      });

      try {
        const [resourceProgressResponse, progressResponse] = await Promise.all([
          getModuleResourceProgressApi(data.module.id),
          getCourseProgressApi(courseId),
        ]);
        setConsultedResources(
          readResourceProgress(
            resourceProgressResponse,
            data.module.id,
            data.resources
          )
        );
        const updatedProgress = progressResponse?.data?.data;
        readProgress(updatedProgress);
        setPageState((current) => ({
          ...current,
          data: current.data
            ? { ...current.data, progress: updatedProgress }
            : current.data,
        }));
        setProgressError("");
      } catch (progressRequestError) {
        if (progressRequestError.response?.status === 401) {
          onUnauthorized?.();
          return;
        }
        setProgressError(
          getErrorMessage(
            progressRequestError,
            "The resource was recorded, but course progress could not be refreshed."
          )
        );
      }
    } catch (error) {
      if (error.response?.status === 401) {
        onUnauthorized?.();
        return;
      }
      setResourceAction({
        loadingId: "",
        error: getErrorMessage(error, "Unable to mark this resource as completed."),
        message: "",
      });
    } finally {
      pendingResources.current.delete(currentResource.id);
    }
  };

  const handleCompleteModule = async () => {
    if (
      !data?.module ||
      currentModuleStatus === "completed" ||
      moduleAction.loading
    ) {
      return;
    }

    setModuleAction({ loading: true, error: "", message: "" });
    try {
      const completionResponse = await completeModuleApi(data.module.id);
      const completion = completionResponse?.data?.data;
      if (
        !completion ||
        completion.status !== "completed" ||
        String(completion.module).toLowerCase() !== data.module.id.toLowerCase()
      ) {
        throw new Error("The server did not confirm module completion.");
      }

      const resumeResponse = await getCourseResumeApi(courseId);
      const updatedResume = readResume(resumeResponse, courseId, data.modules);
      setPageState((current) => ({
        ...current,
        data: current.data
          ? {
              ...current.data,
              resume: updatedResume,
              progress: updatedResume.progress,
            }
          : current.data,
      }));
      setModuleAction({
        loading: false,
        error: "",
        message: "Module completion was confirmed by the backend.",
      });

      if (updatedResume.currentModule) {
        const nextModuleId = entityId(updatedResume.currentModule);
        if (nextModuleId.toLowerCase() !== data.module.id.toLowerCase()) {
          navigate(`/learn/${courseId}/modules/${nextModuleId}`);
        }
      }
    } catch (error) {
      if (error.response?.status === 401) {
        onUnauthorized?.();
        return;
      }
      setModuleAction({
        loading: false,
        error: getErrorMessage(error, "Unable to complete this module."),
        message: "",
      });
    }
  };

  if (!validCourseId || !validModuleId || pageState.notFound) {
    return (
      <main className="page">
        <h1>Learning content not found</h1>
        <ErrorMessage message="The course or module ID is invalid or unavailable." />
        <Link to="/learner">Back to My Courses</Link>
      </main>
    );
  }

  if (pageState.loading) {
    return <Loading message="Loading your course and progress..." />;
  }

  if (pageState.error) {
    return (
      <main className="page">
        <h1>Learning Player</h1>
        <ErrorMessage message={pageState.error} />
        <Button onClick={() => setRetryCount((count) => count + 1)}>
          Retry
        </Button>
      </main>
    );
  }

  if (!data) return null;

  const progress = data.progress || data.resume.progress;
  const getStatusForModule = (module, index) =>
    getModuleStatus(
      index,
      data.resume.currentIndex,
      data.resume,
      module.id === data.module?.id && hasConsultedCurrentModule
    );

  return (
    <main className="page learning-player-page">
      <p>
        <Link to="/learner">My Courses</Link>
      </p>
      <header className="page-header">
        <div>
          <h1>{data.course.title}</h1>
          <p>
            {data.module
              ? data.module.title
              : data.resume.courseCompleted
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
          {data.modules.length === 0 ? (
            <p>This course does not have any published modules yet.</p>
          ) : (
            <ol className="learning-module-list">
              {data.modules.map((module, index) => {
                const status = getStatusForModule(module, index);
                const selected = module.id === data.module?.id;
                return (
                  <li key={module.id}>
                    <button
                      type="button"
                      className="learning-module-button"
                      disabled={status === "locked"}
                      aria-current={selected ? "page" : undefined}
                      onClick={() =>
                        navigate(
                          `/learn/${courseId}/modules/${module.id}`
                        )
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
          {data.resume.courseCompleted && !data.module ? (
            <div className="empty-state">
              <h2>Course completed</h2>
              <p>The backend confirms that all published modules are complete.</p>
            </div>
          ) : !data.module ? (
            <div className="empty-state">
              <h2>No learning modules available</h2>
              <p>There are no published modules to display for this course yet.</p>
            </div>
          ) : data.locked ? (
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
                  <h2>{data.module.title}</h2>
                  <p>
                    Module status: <strong>{statusLabels[currentModuleStatus]}</strong>
                  </p>
                </div>
                <span>
                  Module {data.moduleIndex + 1} of {data.modules.length}
                </span>
              </div>

              {data.module.description && <p>{data.module.description}</p>}

              {data.resources.length === 0 ? (
                <div className="empty-state">
                  <h3>No resources in this module</h3>
                  <p>
                    You can ask the backend to complete this module; any
                    mandatory quiz requirements are enforced there.
                  </p>
                </div>
              ) : (
                <>
                  <nav className="learning-resource-navigation" aria-label="Resources">
                    {data.resources.map((resource, index) => (
                      <button
                        key={resource.id}
                        type="button"
                        aria-current={
                          index === selectedResourceIndex ? "page" : undefined
                        }
                        onClick={() => setSelectedResourceIndex(index)}
                      >
                        Resource {index + 1}
                        {consultedResources[resource.id] ? " · Consulted" : ""}
                      </button>
                    ))}
                  </nav>

                  {currentResource && (
                    <article className="learning-resource-viewer">
                      <header>
                        <h3>
                          {currentResource.originalName ||
                            `${currentResource.type || "Resource"} ${
                              currentResource.order || selectedResourceIndex + 1
                            }`}
                        </h3>
                        <span>
                          {selectedResourceIndex + 1} of {data.resources.length}
                        </span>
                      </header>
                      <ResourceContent
                        moduleId={data.module.id}
                        resource={currentResource}
                        onUnauthorized={onUnauthorized}
                      />
                      <div className="learning-resource-actions">
                        {currentModuleStatus !== "completed" && (
                          <Button
                            onClick={handleConsultResource}
                            disabled={
                              resourceAction.loadingId === currentResource.id ||
                              Boolean(consultedResources[currentResource.id])
                            }
                          >
                            {resourceAction.loadingId === currentResource.id
                              ? "Saving..."
                              : consultedResources[currentResource.id]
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
                              selectedResourceIndex >= data.resources.length - 1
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
                      {resourceAction.message && (
                        <p role="status">{resourceAction.message}</p>
                      )}
                      {resourceAction.error && (
                        <ErrorMessage message={resourceAction.error} />
                      )}
                      {progressError && <ErrorMessage message={progressError} />}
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
                    disabled={moduleAction.loading}
                  >
                    {moduleAction.loading ? "Completing..." : "Complete module"}
                  </Button>
                  {moduleAction.message && (
                    <p role="status">{moduleAction.message}</p>
                  )}
                  {moduleAction.error && (
                    <ErrorMessage message={moduleAction.error} />
                  )}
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
