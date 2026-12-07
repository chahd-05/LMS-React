
import { useState } from "react";
import { useNavigate } from "react-router";

import Button from "../../components/common/Button";
import Loading from "../../components/common/Loading";
import ErrorMessage from "../../components/common/ErrorMessage";

const getSubmissionError = (error, fallback) => {
  const validationErrors = error.response?.data?.errors;

  const validationMessage = Array.isArray(validationErrors)
    ? validationErrors
        .map(({ field, message }) => `${field}: ${message}`)
        .join(" ")
    : "";

  return {
    status: error.response?.status ?? error.status,
    message:
      validationMessage ||
      error.response?.data?.message ||
      error.message ||
      fallback,
  };
};

function Courses({
  courses = [],
  loading = false,
  error = "",
  onCreateCourse,
  onRefreshCourses,
  onUpdateCourse,
  onUpdateCourseStatus,
  onOpenBuilder,
  onOpenLearners,
  canManageCourses = false,
}) {
  const navigate = useNavigate();

  // Local UI state
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState(null);

  // Local form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [objectives, setObjectives] = useState("");
  const [level, setLevel] = useState("beginner");
  const [category, setCategory] = useState("");
  const [estimatedDuration, setEstimatedDuration] = useState("");

  const [fieldErrors, setFieldErrors] = useState({});
  const [courseLoading, setCourseLoading] = useState(false);
  const [courseSuccess, setCourseSuccess] = useState("");
  const [courseError, setCourseError] = useState("");

  const getCourseStatus = (course) => {
    const rawStatus =
      course.status || course.publicationStatus || "draft";

    const status = String(rawStatus).trim().toLowerCase();

    if (["draft", "published", "archived"].includes(status)) {
      return status;
    }

    return "draft";
  };

  const categories = [];

  courses.forEach((course) => {
    if (
      course.category &&
      !categories.includes(course.category)
    ) {
      categories.push(course.category);
    }
  });

  const filteredCourses = courses.filter((course) => {
    const matchesCategory =
      categoryFilter === "all" ||
      course.category === categoryFilter;

    const matchesStatus =
      statusFilter === "all" ||
      getCourseStatus(course) === statusFilter;

    return matchesCategory && matchesStatus;
  });

  const resetFilters = () => {
    setCategoryFilter("all");
    setStatusFilter("all");
  };

  const clearForm = () => {
    setTitle("");
    setDescription("");
    setObjectives("");
    setLevel("beginner");
    setCategory("");
    setEstimatedDuration("");
    setFieldErrors({});
    setCourseError("");
    setCourseSuccess("");
  };

  const cancelCreateForm = () => {
    clearForm();
    setShowCreateForm(false);
  };

  const openCreateForm = () => {
    clearForm();
    setShowEditForm(false);
    setEditingCourseId(null);
    setCourseSuccess("");
    setCourseError("");
    setShowCreateForm(!showCreateForm);
  };

  const openEditForm = (course) => {
    setShowCreateForm(false);
    setEditingCourseId(course.id || course._id);
    setTitle(course.title || "");
    setDescription(course.description || "");

    setObjectives(
      Array.isArray(course.objectives)
        ? course.objectives.join("\n")
        : ""
    );

    setLevel(course.level || "beginner");
    setCategory(course.category || "");
    setEstimatedDuration(
      String(course.estimatedDuration || "")
    );

    setFieldErrors({});
    setCourseSuccess("");
    setCourseError("");
    setShowEditForm(true);
  };

  const validateCourse = () => {
    const nextErrors = {};

    if (!title.trim()) {
      nextErrors.title = "Title is required.";
    }

    if (!description.trim()) {
      nextErrors.description = "Description is required.";
    }

    if (!category.trim()) {
      nextErrors.category = "Category is required.";
    }

    if (!["beginner", "intermediate", "advanced"].includes(level)) {
      nextErrors.level = "Select a valid level.";
    }

    const duration = Number(estimatedDuration);

    if (
      !estimatedDuration ||
      !Number.isFinite(duration) ||
      duration < 1
    ) {
      nextErrors.estimatedDuration =
        "Estimated duration must be at least 1.";
    }

    setFieldErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  };

  const getCoursePayload = () => ({
    title: title.trim(),
    description: description.trim(),
    objectives: objectives
      .split("\n")
      .map((objective) => objective.trim())
      .filter((objective) => objective !== ""),
    level,
    category: category.trim(),
    estimatedDuration: Number(estimatedDuration),
  });

  const handleCreateSubmit = async (event) => {
    event.preventDefault();

    if (courseLoading || !validateCourse()) return;

    setCourseLoading(true);
    setCourseSuccess("");
    setCourseError("");

    try {
      await onCreateCourse(getCoursePayload());

      clearForm();
      setShowCreateForm(false);
      setCourseSuccess("Course created successfully.");
    } catch (submissionError) {
      const { status, message } = getSubmissionError(
        submissionError,
        "Unable to create the course."
      );

      if (status === 400) {
        setCourseError(message);
      } else if (status === 409) {
        setCourseError(
          "This course conflicts with existing course data."
        );
      } else {
        setCourseError(message);
      }
    } finally {
      setCourseLoading(false);
    }
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();

    if (
      courseLoading ||
      !editingCourseId ||
      !validateCourse()
    ) {
      return;
    }

    setCourseLoading(true);
    setCourseSuccess("");
    setCourseError("");

    try {
      await onUpdateCourse(
        editingCourseId,
        getCoursePayload()
      );

      setShowEditForm(false);
      setCourseSuccess("Course updated successfully.");
    } catch (submissionError) {
      const { status, message } = getSubmissionError(
        submissionError,
        "Unable to update the course."
      );

      if (status === 400) {
        setCourseError(message);
      } else if (status === 404) {
        setCourseError("This course no longer exists.");
      } else if (status === 409) {
        setCourseError(
          "This course conflicts with existing course data."
        );
      } else {
        setCourseError(message);
      }
    } finally {
      setCourseLoading(false);
    }
  };

  const handleStatusChange = async (course, status) => {
    if (courseLoading) return;

    const courseId = course.id || course._id;

    if (!courseId) {
      setCourseError(
        "Unable to change course status: course ID is missing."
      );
      return;
    }

    const currentStatus = getCourseStatus(course);

    const action =
      status === "archived"
        ? "archive"
        : status === "draft" && currentStatus === "archived"
          ? "restore"
          : status === "draft"
            ? "unpublish"
            : "publish";

    if (!window.confirm(`Do you want to ${action} this course?`)) {
      return;
    }

    setCourseLoading(true);
    setCourseSuccess("");
    setCourseError("");

    try {
      await onUpdateCourseStatus(courseId, status);

      setCourseSuccess(
        status === "archived"
          ? "Course archived successfully."
          : status === "draft"
            ? currentStatus === "archived"
              ? "Course restored to draft successfully."
              : "Course unpublished successfully."
            : "Course published successfully."
      );
    } catch (submissionError) {
      const errorStatus =
        submissionError.response?.status ??
        submissionError.status;

      const errorMessage =
        submissionError.response?.data?.message ||
        submissionError.message;

      if (errorStatus === 404) {
        setCourseError("This course no longer exists.");
      } else if (errorStatus === 409) {
        setCourseError(
          "The course status cannot be changed."
        );
      } else if (errorStatus === 400) {
        setCourseError(
          "The requested course status is invalid."
        );
      } else {
        setCourseError(
          errorMessage ||
            "Unable to change the course status."
        );
      }
    } finally {
      setCourseLoading(false);
    }
  };

  const renderCourseFields = () => (
    <>
      <div className="form-group">
        <label htmlFor="course-title">Title</label>
        <input
          id="course-title"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        {fieldErrors.title && (
          <p className="field-error">{fieldErrors.title}</p>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="course-description">Description</label>
        <textarea
          id="course-description"
          value={description}
          onChange={(event) =>
            setDescription(event.target.value)
          }
        />
        {fieldErrors.description && (
          <p className="field-error">
            {fieldErrors.description}
          </p>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="course-objectives">
          Objectives (one per line)
        </label>
        <textarea
          id="course-objectives"
          value={objectives}
          onChange={(event) =>
            setObjectives(event.target.value)
          }
        />
      </div>

      <div className="form-group">
        <label htmlFor="course-category">Category</label>
        <input
          id="course-category"
          type="text"
          value={category}
          onChange={(event) =>
            setCategory(event.target.value)
          }
        />
        {fieldErrors.category && (
          <p className="field-error">
            {fieldErrors.category}
          </p>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="course-level">Level</label>
        <select
          id="course-level"
          value={level}
          onChange={(event) => setLevel(event.target.value)}
        >
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
        {fieldErrors.level && (
          <p className="field-error">{fieldErrors.level}</p>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="course-duration">
          Estimated duration (minutes)
        </label>
        <input
          id="course-duration"
          type="number"
          min="1"
          value={estimatedDuration}
          onChange={(event) =>
            setEstimatedDuration(event.target.value)
          }
        />
        {fieldErrors.estimatedDuration && (
          <p className="field-error">
            {fieldErrors.estimatedDuration}
          </p>
        )}
      </div>
    </>
  );

  if (loading && courses.length === 0) {
    return <Loading message="Loading courses..." />;
  }

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <h1>Courses</h1>
          <p>Manage the courses available on EduLearn.</p>
        </div>

        <div className="page-header-actions">
          <Button
            onClick={() => onRefreshCourses?.()}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh Courses"}
          </Button>

          {canManageCourses && (
            <Button
              variant="secondary"
              onClick={openCreateForm}
            >
              {showCreateForm
                ? "Close Create Form"
                : "Add Course"}
            </Button>
          )}
        </div>
      </header>

      <ErrorMessage message={error} />

      {courseSuccess && (
        <p className="success-message" role="status">
          {courseSuccess}
        </p>
      )}

      {courseError && (
        <p className="error-message" role="alert">
          {courseError}
        </p>
      )}

      {showCreateForm && (
        <form
          className="course-form"
          onSubmit={handleCreateSubmit}
        >
          <h2>Create Course</h2>

          {renderCourseFields()}

          <div className="course-form-actions">
            <Button type="submit" disabled={courseLoading}>
              {courseLoading ? "Creating..." : "Create Course"}
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={cancelCreateForm}
              disabled={courseLoading}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {showEditForm && (
        <form
          className="course-form"
          onSubmit={handleEditSubmit}
        >
          <h2>Edit Course</h2>

          {renderCourseFields()}

          <div className="course-form-actions">
            <Button type="submit" disabled={courseLoading}>
              {courseLoading ? "Saving..." : "Save Changes"}
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowEditForm(false)}
              disabled={courseLoading}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {courses.length === 0 ? (
        !error && (
          <div className="empty-state">
            <h2>No courses yet</h2>
            <p>
              There are currently no courses to display.
            </p>
          </div>
        )
      ) : (
        <>
          <div className="courses-toolbar">
            <label className="course-filter">
              <span>Category</span>

              <select
                value={categoryFilter}
                onChange={(event) =>
                  setCategoryFilter(event.target.value)
                }
              >
                <option value="all">All categories</option>

                {categories.map((categoryOption) => (
                  <option
                    key={categoryOption}
                    value={categoryOption}
                  >
                    {categoryOption}
                  </option>
                ))}
              </select>
            </label>

            <label className="course-filter">
              <span>Publication</span>

              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value)
                }
              >
                <option value="all">All publications</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </label>

            <Button
              variant="secondary"
              onClick={resetFilters}
            >
              Reset Filters
            </Button>
          </div>

          {filteredCourses.length === 0 ? (
            <div className="empty-state">
              <h2>No matching courses</h2>
              <p>
                Try changing or resetting the filters.
              </p>
            </div>
          ) : (
            <div className="courses-content">
              <div className="courses-list">
                {filteredCourses.map((course) => {
                  const status = getCourseStatus(course);
                  const courseId = course.id || course._id;

                  return (
                    <article
                      className="course-card"
                      key={courseId}
                    >
                      <div>
                        <h2>{course.title}</h2>
                        <p>{course.description}</p>

                        <p>
                          Category: {course.category} | Level:{" "}
                          {course.level}
                        </p>

                        <span>{status}</span>
                      </div>

                      <Button
                        variant="secondary"
                        onClick={() =>
                          navigate(`/courses/${courseId}`)
                        }
                      >
                        View Details
                      </Button>

                      {canManageCourses && (
                        <div className="course-card-actions">
                          {onOpenBuilder && (
                            <Button
                              variant="secondary"
                              onClick={() =>
                                onOpenBuilder(courseId)
                              }
                            >
                              Build course
                            </Button>
                          )}

                          {onOpenLearners && (
                            <Button
                              variant="secondary"
                              onClick={() =>
                                onOpenLearners(courseId)
                              }
                            >
                              View learners
                            </Button>
                          )}

                          <Button
                            variant="secondary"
                            onClick={() =>
                              openEditForm(course)
                            }
                            disabled={courseLoading}
                          >
                            Edit
                          </Button>

                          {status === "draft" && (
                            <Button
                              variant="secondary"
                              onClick={() =>
                                handleStatusChange(
                                  course,
                                  "published"
                                )
                              }
                              disabled={
                                courseLoading || loading
                              }
                            >
                              Publish
                            </Button>
                          )}

                          {status === "published" && (
                            <Button
                              variant="secondary"
                              onClick={() =>
                                handleStatusChange(
                                  course,
                                  "draft"
                                )
                              }
                              disabled={
                                courseLoading || loading
                              }
                            >
                              Unpublish
                            </Button>
                          )}

                          {status === "archived" ? (
                            <Button
                              variant="secondary"
                              onClick={() =>
                                handleStatusChange(
                                  course,
                                  "draft"
                                )
                              }
                              disabled={
                                courseLoading || loading
                              }
                            >
                              Restore
                            </Button>
                          ) : (
                            <Button
                              variant="secondary"
                              onClick={() =>
                                handleStatusChange(
                                  course,
                                  "archived"
                                )
                              }
                              disabled={
                                courseLoading || loading
                              }
                            >
                              Archive
                            </Button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default Courses;
