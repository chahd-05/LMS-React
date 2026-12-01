import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import Button from "../../components/common/Button";
import ErrorMessage from "../../components/common/ErrorMessage";
import Loading from "../../components/common/Loading";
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

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

const getId = (entity) => {
  const id = entity?.id || entity?._id;
  return id === undefined || id === null ? "" : String(id);
};

const sameId = (first, second) =>
  String(first || "").toLowerCase() === String(second || "").toLowerCase();

const sortByOrder = (entities) =>
  [...entities].sort((first, second) => first.order - second.order);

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

const nextOrder = (entities) =>
  entities.reduce((largest, entity) => Math.max(largest, entity.order || 0), 0) +
  1;

const formatFileSize = (size) => {
  if (!Number.isFinite(size) || size < 0) return "Size unavailable";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

const isHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

function TrainerCourseBuilder({ onUnauthorized }) {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const [retryCount, setRetryCount] = useState(0);
  const [pageState, setPageState] = useState({
    loading: true,
    error: "",
    course: null,
    modules: [],
  });
  const [moduleForm, setModuleForm] = useState(null);
  const [moduleFormError, setModuleFormError] = useState("");
  const [resourceForm, setResourceForm] = useState(null);
  const [resourceFormError, setResourceFormError] = useState("");
  const [uploadForm, setUploadForm] = useState(null);
  const [uploadFormError, setUploadFormError] = useState("");
  const [uploadProgress, setUploadProgress] = useState(null);
  const [pendingAction, setPendingAction] = useState("");
  const [feedback, setFeedback] = useState({ type: "", message: "" });
  const pendingActionRef = useRef(false);
  const validCourseId = OBJECT_ID_PATTERN.test(courseId || "");

  const beginAction = (action) => {
    if (pendingActionRef.current) return false;
    pendingActionRef.current = true;
    setPendingAction(action);
    return true;
  };

  const endAction = () => {
    pendingActionRef.current = false;
    setPendingAction("");
  };

  useEffect(() => {
    if (!validCourseId) return undefined;

    const controller = new AbortController();
    let active = true;

    const loadBuilder = async () => {
      setPageState({
        loading: true,
        error: "",
        course: null,
        modules: [],
      });

      try {
        const [coursesResponse, modulesResponse] = await Promise.all([
          getCoursesApi("trainer", { signal: controller.signal }),
          getTrainerCourseModulesApi(courseId, {
            signal: controller.signal,
          }),
        ]);
        const coursesBody = coursesResponse?.data;
        if (
          !coursesBody ||
          typeof coursesBody.message !== "string" ||
          !Array.isArray(coursesBody.data)
        ) {
          throw new Error("The server returned unexpected course details.");
        }

        const course = coursesBody.data.find(
          (item) => sameId(getId(item), courseId)
        );
        if (!course) {
          const error = new Error("Course not found in your trainer account.");
          error.status = 404;
          throw error;
        }

        const modules = readListResponse(modulesResponse, "modules").map(
          (module) => {
            const id = getId(module);
            if (
              !id ||
              !sameId(module.course, courseId) ||
              !Number.isInteger(module.order)
            ) {
              throw new Error("The server returned an invalid course module.");
            }
            return { ...module, id, resources: [] };
          }
        );
        const modulesWithResources = await Promise.all(
          modules.map(async (module) => {
            const response = await getModuleResourcesApi(module.id, {
              signal: controller.signal,
            });
            const resources = readListResponse(response, "resources").map(
              (resource) => {
                const id = getId(resource);
                if (!id || String(resource.module) !== module.id) {
                  throw new Error(
                    "The server returned a resource linked to another module."
                  );
                }
                return { ...resource, id };
              }
            );
            return { ...module, resources: sortByOrder(resources) };
          })
        );

        if (active) {
          setPageState({
            loading: false,
            error: "",
            course,
            modules: sortByOrder(modulesWithResources),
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

        setPageState({
          loading: false,
          error:
            error.response?.status === 403
              ? "You can only manage modules and resources for courses you own."
              : getApiError(error, "Unable to load the course builder."),
          course: null,
          modules: [],
        });
      }
    };

    void loadBuilder();
    return () => {
      active = false;
      controller.abort();
    };
  }, [courseId, onUnauthorized, retryCount, validCourseId]);

  const updateModuleForm = (field, value) => {
    setModuleForm((current) => ({ ...current, [field]: value }));
    setModuleFormError("");
  };

  const openNewModuleForm = () => {
    setModuleForm({
      id: "",
      title: "",
      description: "",
      order: String(nextOrder(pageState.modules)),
      estimatedDuration: "30",
      status: "draft",
    });
    setModuleFormError("");
    setFeedback({ type: "", message: "" });
  };

  const openEditModuleForm = (module) => {
    setModuleForm({
      id: module.id,
      title: module.title,
      description: module.description,
      order: String(module.order),
      estimatedDuration: String(module.estimatedDuration),
      status: module.status,
    });
    setModuleFormError("");
    setFeedback({ type: "", message: "" });
  };

  const handleModuleSubmit = async (event) => {
    event.preventDefault();
    if (!moduleForm || pendingAction) return;

    const order = Number(moduleForm.order);
    const estimatedDuration = Number(moduleForm.estimatedDuration);
    if (
      !moduleForm.title.trim() ||
      !moduleForm.description.trim() ||
      !Number.isInteger(order) ||
      order < 1 ||
      !Number.isFinite(estimatedDuration) ||
      estimatedDuration < 1
    ) {
      setModuleFormError(
        "Enter a title, description, positive whole-number order, and duration of at least 1 minute."
      );
      return;
    }

    const payload = {
      title: moduleForm.title.trim(),
      description: moduleForm.description.trim(),
      order,
      estimatedDuration,
      status: moduleForm.status,
    };
    const action = moduleForm.id ? "update-module" : "create-module";
    if (!beginAction(action)) return;
    setModuleFormError("");
    setFeedback({ type: "", message: "" });

    try {
      const response = moduleForm.id
        ? await updateModuleApi(moduleForm.id, payload)
        : await createModuleApi(courseId, payload);
      const updatedModule = response?.data?.data;
      const updatedId = getId(updatedModule);
      if (
        !updatedModule ||
        !updatedId ||
        !sameId(updatedModule.course, courseId)
      ) {
        throw new Error("The server returned an invalid module.");
      }

      setPageState((current) => {
        const exists = current.modules.some(
          (module) => module.id === updatedId
        );
        const modules = exists
          ? current.modules.map((module) =>
              module.id === updatedId
                ? { ...module, ...updatedModule, id: updatedId }
                : module
            )
          : [...current.modules, { ...updatedModule, id: updatedId, resources: [] }];
        return { ...current, modules: sortByOrder(modules) };
      });
      setModuleForm(null);
      setFeedback({
        type: "success",
        message: moduleForm.id ? "Module updated." : "Module created.",
      });
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized?.();
      setModuleFormError(getApiError(error, "Unable to save the module."));
    } finally {
      endAction();
    }
  };

  const updateResourceForm = (field, value) => {
    setResourceForm((current) => ({ ...current, [field]: value }));
    setResourceFormError("");
  };

  const openResourceForm = (module, resource = null) => {
    setUploadForm(null);
    setUploadFormError("");
    setUploadProgress(null);
    setResourceForm({
      moduleId: module.id,
      id: resource?.id || "",
      type: resource?.type || "link",
      url: resource?.url || "",
      order: String(
        resource?.order ?? nextOrder(module.resources)
      ),
    });
    setResourceFormError("");
    setFeedback({ type: "", message: "" });
  };

  const handleResourceSubmit = async (event) => {
    event.preventDefault();
    if (!resourceForm || pendingAction) return;

    const order = Number(resourceForm.order);
    const url = resourceForm.url.trim();
    if (
      !["video", "document", "link"].includes(resourceForm.type) ||
      !isHttpUrl(url) ||
      !Number.isInteger(order) ||
      order < 1
    ) {
      setResourceFormError(
        "Choose a supported resource type, enter an HTTP(S) URL, and use a positive whole-number order."
      );
      return;
    }

    const payload = { type: resourceForm.type, url, order };
    const action = resourceForm.id ? "update-resource" : "create-resource";
    if (!beginAction(action)) return;
    setResourceFormError("");
    setFeedback({ type: "", message: "" });

    try {
      const response = resourceForm.id
        ? await updateResourceApi(
            resourceForm.moduleId,
            resourceForm.id,
            payload
          )
        : await createResourceApi(resourceForm.moduleId, payload);
      const updatedResource = response?.data?.data;
      const updatedId = getId(updatedResource);
      if (
        !updatedResource ||
        !updatedId ||
        !sameId(updatedResource.module, resourceForm.moduleId)
      ) {
        throw new Error("The server returned a resource linked to another module.");
      }

      setPageState((current) => ({
        ...current,
        modules: current.modules.map((module) => {
          if (module.id !== resourceForm.moduleId) return module;
          const exists = module.resources.some(
            (resource) => resource.id === updatedId
          );
          const resources = exists
            ? module.resources.map((resource) =>
                resource.id === updatedId
                  ? { ...resource, ...updatedResource, id: updatedId }
                  : resource
              )
            : [...module.resources, { ...updatedResource, id: updatedId }];
          return { ...module, resources: sortByOrder(resources) };
        }),
      }));
      setResourceForm(null);
      setFeedback({
        type: "success",
        message: resourceForm.id ? "Resource updated." : "Resource added.",
      });
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized?.();
      setResourceFormError(getApiError(error, "Unable to save the resource."));
    } finally {
      endAction();
    }
  };

  const openUploadForm = (module) => {
    setResourceForm(null);
    setResourceFormError("");
    setUploadForm({
      moduleId: module.id,
      order: String(nextOrder(module.resources)),
      file: null,
    });
    setUploadFormError("");
    setUploadProgress(null);
    setFeedback({ type: "", message: "" });
  };

  const handleUploadSubmit = async (event) => {
    event.preventDefault();
    if (!uploadForm || pendingAction) return;

    const order = Number(uploadForm.order);
    if (!uploadForm.file) {
      setUploadFormError("Choose a PDF, JPEG, or PNG file to upload.");
      return;
    }
    if (!ALLOWED_FILE_TYPES.includes(uploadForm.file.type)) {
      setUploadFormError("Only PDF, JPEG, and PNG files are supported.");
      return;
    }
    if (uploadForm.file.size > MAX_FILE_SIZE) {
      setUploadFormError("The file must not exceed 5 MB.");
      return;
    }
    if (!Number.isInteger(order) || order < 1) {
      setUploadFormError("Resource order must be a positive whole number.");
      return;
    }

    const formData = new FormData();
    formData.append("file", uploadForm.file);
    formData.append("order", String(order));

    if (!beginAction("upload-resource")) return;
    setUploadFormError("");
    setUploadProgress(0);
    setFeedback({ type: "", message: "" });
    try {
      const response = await uploadResourceApi(
        uploadForm.moduleId,
        formData,
        {
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              setUploadProgress(
                Math.round((progressEvent.loaded / progressEvent.total) * 100)
              );
            }
          },
        }
      );
      const uploadedResource = response?.data?.data;
      const uploadedId = getId(uploadedResource);
      if (
        !uploadedResource ||
        !uploadedId ||
        !sameId(uploadedResource.module, uploadForm.moduleId) ||
        !["document", "image"].includes(uploadedResource.type)
      ) {
        throw new Error("The server returned an invalid uploaded resource.");
      }

      setPageState((current) => ({
        ...current,
        modules: current.modules.map((module) =>
          module.id === uploadForm.moduleId
            ? {
                ...module,
                resources: sortByOrder([
                  ...module.resources,
                  { ...uploadedResource, id: uploadedId },
                ]),
              }
            : module
        ),
      }));
      setUploadForm(null);
      setUploadProgress(null);
      setFeedback({ type: "success", message: "File uploaded successfully." });
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized?.();
      setUploadFormError(getApiError(error, "Unable to upload the file."));
    } finally {
      endAction();
    }
  };

  const handleDeleteResource = async (module, resource) => {
    if (
      pendingActionRef.current ||
      !window.confirm("Delete this resource?") ||
      !beginAction(`delete-resource-${resource.id}`)
    ) return;

    setFeedback({ type: "", message: "" });
    try {
      await deleteResourceApi(module.id, resource.id);
      setPageState((current) => ({
        ...current,
        modules: current.modules.map((item) =>
          item.id === module.id
            ? {
                ...item,
                resources: item.resources.filter(
                  (entry) => entry.id !== resource.id
                ),
              }
            : item
        ),
      }));
      setFeedback({ type: "success", message: "Resource deleted." });
    } catch (error) {
      if (error.response?.status === 401) onUnauthorized?.();
      setFeedback({
        type: "error",
        message:
          error.response?.status === 409
            ? "This resource cannot be deleted because learners have progress on it."
            : getApiError(error, "Unable to delete the resource."),
      });
    } finally {
      endAction();
    }
  };

  if (!validCourseId) {
    return (
      <section className="page">
        <ErrorMessage message="The course ID in this URL is invalid." />
        <Button variant="secondary" onClick={() => navigate("/trainer/courses")}>
          Back to Courses
        </Button>
      </section>
    );
  }

  if (pageState.loading) {
    return <Loading message="Loading course modules and resources..." />;
  }

  if (!pageState.course) {
    return (
      <section className="page">
        <ErrorMessage message={pageState.error} />
        <div className="page-header-actions">
          <Button
            onClick={() => setRetryCount((count) => count + 1)}
            disabled={pendingAction !== ""}
          >
            Retry
          </Button>
          <Button
            variant="secondary"
            onClick={() => navigate("/trainer/courses")}
          >
            Back to Courses
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="page trainer-course-builder">
      <header className="page-header">
        <div>
          <h1>Course Builder</h1>
          <p>{pageState.course.title}</p>
        </div>
        <Button
          variant="secondary"
          onClick={() => navigate("/trainer/courses")}
        >
          Back to Courses
        </Button>
      </header>

      {feedback.message && (
        <p
          className={
            feedback.type === "success" ? "success-message" : "error-message"
          }
          role={feedback.type === "success" ? "status" : "alert"}
        >
          {feedback.message}
        </p>
      )}

      <section className="builder-panel" aria-labelledby="builder-modules-title">
        <header className="builder-section-header">
          <div>
            <h2 id="builder-modules-title">Modules</h2>
            <p>
              Modules are shown in their saved course order. Changing an order
              to one already in use is rejected by the API.
            </p>
          </div>
          <Button
            onClick={openNewModuleForm}
            disabled={pendingAction !== ""}
          >
            Add Module
          </Button>
        </header>

        {moduleForm && (
          <form className="builder-form" onSubmit={handleModuleSubmit}>
            <h3>{moduleForm.id ? "Edit Module" : "Create Module"}</h3>
            <div className="builder-form-grid">
              <label>
                Title
                <input
                  required
                  value={moduleForm.title}
                  onChange={(event) =>
                    updateModuleForm("title", event.target.value)
                  }
                />
              </label>
              <label>
                Description
                <textarea
                  required
                  value={moduleForm.description}
                  onChange={(event) =>
                    updateModuleForm("description", event.target.value)
                  }
                />
              </label>
              <label>
                Order
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={moduleForm.order}
                  onChange={(event) =>
                    updateModuleForm("order", event.target.value)
                  }
                />
              </label>
              <label>
                Estimated duration (minutes)
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={moduleForm.estimatedDuration}
                  onChange={(event) =>
                    updateModuleForm("estimatedDuration", event.target.value)
                  }
                />
              </label>
              <label>
                Status
                <select
                  value={moduleForm.status}
                  onChange={(event) =>
                    updateModuleForm("status", event.target.value)
                  }
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>
              </label>
            </div>
            <ErrorMessage message={moduleFormError} />
            <div className="course-form-actions">
              <Button type="submit" disabled={pendingAction !== ""}>
                {pendingAction === "create-module"
                  ? "Creating..."
                  : pendingAction === "update-module"
                    ? "Saving..."
                    : moduleForm.id
                      ? "Save Module"
                      : "Create Module"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setModuleForm(null)}
                disabled={pendingAction !== ""}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {pageState.modules.length === 0 ? (
          <div className="empty-state">
            <h3>No modules yet</h3>
            <p>Create a module to start building this course.</p>
          </div>
        ) : (
          <ol className="builder-modules">
            {pageState.modules.map((module) => (
              <li className="builder-module" key={module.id}>
                <article className="builder-panel">
                  <header className="builder-module-header">
                    <div>
                      <p className="builder-module-order">
                        Module {module.order} · {module.status}
                      </p>
                      <h3>{module.title}</h3>
                      <p>{module.description}</p>
                      <p>Estimated duration: {module.estimatedDuration} minutes</p>
                    </div>
                    <div className="builder-actions">
                      <Button
                        variant="secondary"
                        onClick={() => openEditModuleForm(module)}
                        disabled={pendingAction !== ""}
                      >
                        Edit Module
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => openResourceForm(module)}
                        disabled={pendingAction !== ""}
                      >
                        Add URL Resource
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => openUploadForm(module)}
                        disabled={pendingAction !== ""}
                      >
                        Upload File
                      </Button>
                    </div>
                  </header>

                  {resourceForm?.moduleId === module.id && (
                    <form
                      className="builder-form builder-resource-form"
                      onSubmit={handleResourceSubmit}
                    >
                      <h4>
                        {resourceForm.id ? "Edit URL Resource" : "Add URL Resource"}
                      </h4>
                      <div className="builder-form-grid">
                        <label>
                          Type
                          <select
                            value={resourceForm.type}
                            onChange={(event) =>
                              updateResourceForm("type", event.target.value)
                            }
                          >
                            <option value="video">Video</option>
                            <option value="document">Document</option>
                            <option value="link">External link</option>
                          </select>
                        </label>
                        <label>
                          HTTP(S) URL
                          <input
                            type="url"
                            required
                            value={resourceForm.url}
                            onChange={(event) =>
                              updateResourceForm("url", event.target.value)
                            }
                          />
                        </label>
                        <label>
                          Order
                          <input
                            type="number"
                            min="1"
                            step="1"
                            required
                            value={resourceForm.order}
                            onChange={(event) =>
                              updateResourceForm("order", event.target.value)
                            }
                          />
                        </label>
                      </div>
                      <ErrorMessage message={resourceFormError} />
                      <div className="course-form-actions">
                        <Button type="submit" disabled={pendingAction !== ""}>
                          {pendingAction === "create-resource"
                            ? "Adding..."
                            : pendingAction === "update-resource"
                              ? "Saving..."
                              : resourceForm.id
                                ? "Save Resource"
                                : "Add Resource"}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => setResourceForm(null)}
                          disabled={pendingAction !== ""}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}

                  {uploadForm?.moduleId === module.id && (
                    <form
                      className="builder-form builder-resource-form"
                      onSubmit={handleUploadSubmit}
                    >
                      <h4>Upload PDF or Image</h4>
                      <div className="builder-form-grid">
                        <label>
                          File (PDF, JPEG, or PNG; maximum 5 MB)
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                            onChange={(event) => {
                              const file = event.target.files?.[0] || null;
                              setUploadForm((current) => ({
                                ...current,
                                file,
                              }));
                              setUploadFormError("");
                            }}
                            disabled={pendingAction !== ""}
                          />
                        </label>
                        <label>
                          Order
                          <input
                            type="number"
                            min="1"
                            step="1"
                            required
                            value={uploadForm.order}
                            onChange={(event) =>
                              setUploadForm((current) => ({
                                ...current,
                                order: event.target.value,
                              }))
                            }
                          />
                        </label>
                      </div>
                      {uploadProgress !== null && (
                        <div className="builder-upload-progress">
                          <progress
                            max="100"
                            value={uploadProgress}
                            aria-label="File upload progress"
                          />
                          <span>{uploadProgress}%</span>
                        </div>
                      )}
                      <ErrorMessage message={uploadFormError} />
                      <div className="course-form-actions">
                        <Button type="submit" disabled={pendingAction !== ""}>
                          {pendingAction === "upload-resource"
                            ? "Uploading..."
                            : "Upload File"}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => setUploadForm(null)}
                          disabled={pendingAction !== ""}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}

                  <section
                    className="builder-resources"
                    aria-label={`Resources for ${module.title}`}
                  >
                    <h4>Resources</h4>
                    {module.resources.length === 0 ? (
                      <p>No resources added to this module.</p>
                    ) : (
                      <ol className="builder-resource-list">
                        {module.resources.map((resource) => (
                          <li
                            className="builder-resource"
                            key={resource.id}
                          >
                            <div>
                              <strong>
                                {resource.order}. {resource.type}
                              </strong>
                              <p>
                                {resource.originalName ||
                                  resource.url ||
                                  "Uploaded file"}
                              </p>
                              {resource.fileAvailable && (
                                <small>
                                  Protected upload · {formatFileSize(resource.size)}
                                </small>
                              )}
                              {resource.fileAvailable === false &&
                                resource.originalName && (
                                  <small>Uploaded file is unavailable.</small>
                                )}
                              {!resource.fileAvailable && resource.url && (
                                <a
                                  href={resource.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  Open resource
                                </a>
                              )}
                            </div>
                            <div className="builder-actions">
                              {!resource.fileAvailable && resource.url && (
                                <Button
                                  variant="secondary"
                                  onClick={() =>
                                    openResourceForm(module, resource)
                                  }
                                  disabled={pendingAction !== ""}
                                >
                                  Edit
                                </Button>
                              )}
                              <Button
                                variant="secondary"
                                onClick={() =>
                                  handleDeleteResource(module, resource)
                                }
                                disabled={pendingAction !== ""}
                              >
                                Delete
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                </article>
              </li>
            ))}
          </ol>
        )}
      </section>
    </section>
  );
}

export default TrainerCourseBuilder;
