
import { useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import Button from "../../components/common/Button";
import ErrorMessage from "../../components/common/ErrorMessage";
import Loading from "../../components/common/Loading";
import useTrainerCourseBuilder from "../../features/trainer/useTrainerCourseBuilder";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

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
  entities.reduce(
    (largest, entity) => Math.max(largest, entity.order || 0),
    0
  ) + 1;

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

  const {
    course,
    modules,
    isLoading,
    error,
    refetch,
    createModule,
    updateModule,
    createResource,
    updateResource,
    uploadResource,
    deleteResource,
  } = useTrainerCourseBuilder(courseId, onUnauthorized);

  const [moduleForm, setModuleForm] = useState(null);
  const [moduleFormError, setModuleFormError] = useState("");

  const [resourceForm, setResourceForm] = useState(null);
  const [resourceFormError, setResourceFormError] = useState("");

  const [uploadForm, setUploadForm] = useState(null);
  const [uploadFormError, setUploadFormError] = useState("");
  const [uploadProgress, setUploadProgress] = useState(null);

  const [pendingAction, setPendingAction] = useState("");
  const [feedback, setFeedback] = useState({
    type: "",
    message: "",
  });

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

  const updateModuleForm = (field, value) => {
    setModuleForm((current) => ({
      ...current,
      [field]: value,
    }));
    setModuleFormError("");
  };

  const openNewModuleForm = () => {
    setModuleForm({
      id: "",
      title: "",
      description: "",
      order: String(nextOrder(modules)),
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

    const isEditing = Boolean(moduleForm.id);
    const action = isEditing ? "update-module" : "create-module";

    if (!beginAction(action)) return;

    setModuleFormError("");
    setFeedback({ type: "", message: "" });

    try {
      if (isEditing) {
        await updateModule(moduleForm.id, payload);
      } else {
        await createModule(courseId, payload);
      }

      setModuleForm(null);
      setFeedback({
        type: "success",
        message: isEditing ? "Module updated." : "Module created.",
      });
    } catch (error) {
      setModuleFormError(
        getApiError(error, "Unable to save the module.")
      );
    } finally {
      endAction();
    }
  };

  const updateResourceForm = (field, value) => {
    setResourceForm((current) => ({
      ...current,
      [field]: value,
    }));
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

    const payload = {
      type: resourceForm.type,
      url,
      order,
    };

    const isEditing = Boolean(resourceForm.id);
    const action = isEditing ? "update-resource" : "create-resource";

    if (!beginAction(action)) return;

    setResourceFormError("");
    setFeedback({ type: "", message: "" });

    try {
      if (isEditing) {
        await updateResource(
          resourceForm.moduleId,
          resourceForm.id,
          payload
        );
      } else {
        await createResource(resourceForm.moduleId, payload);
      }

      setResourceForm(null);
      setFeedback({
        type: "success",
        message: isEditing ? "Resource updated." : "Resource added.",
      });
    } catch (error) {
      setResourceFormError(
        getApiError(error, "Unable to save the resource.")
      );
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
      setUploadFormError(
        "Resource order must be a positive whole number."
      );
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
      await uploadResource(
        uploadForm.moduleId,
        formData,
        (progressEvent) => {
          if (progressEvent.total) {
            setUploadProgress(
              Math.round(
                (progressEvent.loaded / progressEvent.total) * 100
              )
            );
          }
        }
      );

      setUploadForm(null);
      setUploadProgress(null);

      setFeedback({
        type: "success",
        message: "File uploaded successfully.",
      });
    } catch (error) {
      setUploadFormError(
        getApiError(error, "Unable to upload the file.")
      );
    } finally {
      endAction();
    }
  };

  const handleDeleteResource = async (module, resource) => {
    if (
      pendingActionRef.current ||
      !window.confirm("Delete this resource?") ||
      !beginAction(`delete-resource-${resource.id}`)
    ) {
      return;
    }

    setFeedback({ type: "", message: "" });

    try {
      await deleteResource(module.id, resource.id);

      setFeedback({
        type: "success",
        message: "Resource deleted.",
      });
    } catch (error) {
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
        <Button
          variant="secondary"
          onClick={() => navigate("/trainer/courses")}
        >
          Back to Courses
        </Button>
      </section>
    );
  }

  if (isLoading) {
    return (
      <Loading message="Loading course modules and resources..." />
    );
  }

  if (!course) {
    return (
      <section className="page">
        <ErrorMessage
          message={
            error ||
            "Course not found in your trainer account."
          }
        />

        <div className="page-header-actions">
          <Button
            onClick={() => refetch()}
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
          <p>{course.title}</p>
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
            feedback.type === "success"
              ? "success-message"
              : "error-message"
          }
          role={
            feedback.type === "success"
              ? "status"
              : "alert"
          }
        >
          {feedback.message}
        </p>
      )}

      <section
        className="builder-panel"
        aria-labelledby="builder-modules-title"
      >
        <header className="builder-section-header">
          <div>
            <h2 id="builder-modules-title">Modules</h2>
            <p>
              Modules are shown in their saved course order. Changing an
              order to one already in use is rejected by the API.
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
          <form
            className="builder-form"
            onSubmit={handleModuleSubmit}
          >
            <h3>
              {moduleForm.id ? "Edit Module" : "Create Module"}
            </h3>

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
                    updateModuleForm(
                      "estimatedDuration",
                      event.target.value
                    )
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
              <Button
                type="submit"
                disabled={pendingAction !== ""}
              >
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

        {modules.length === 0 ? (
          <div className="empty-state">
            <h3>No modules yet</h3>
            <p>Create a module to start building this course.</p>
          </div>
        ) : (
          <ol className="builder-modules">
            {modules.map((module) => (
              <li className="builder-module" key={module.id}>
                <article className="builder-panel">
                  <header className="builder-module-header">
                    <div>
                      <p className="builder-module-order">
                        Module {module.order} · {module.status}
                      </p>

                      <h3>{module.title}</h3>
                      <p>{module.description}</p>

                      <p>
                        Estimated duration: {module.estimatedDuration} minutes
                      </p>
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
                        {resourceForm.id
                          ? "Edit URL Resource"
                          : "Add URL Resource"}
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
                        <Button
                          type="submit"
                          disabled={pendingAction !== ""}
                        >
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
                              const file =
                                event.target.files?.[0] || null;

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
                        <Button
                          type="submit"
                          disabled={pendingAction !== ""}
                        >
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
                                  Protected upload ·{" "}
                                  {formatFileSize(resource.size)}
                                </small>
                              )}

                              {resource.fileAvailable === false &&
                                resource.originalName && (
                                  <small>
                                    Uploaded file is unavailable.
                                  </small>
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
