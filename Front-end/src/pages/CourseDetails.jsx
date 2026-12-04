import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import Button from "../components/common/Button";
import ErrorMessage from "../components/common/ErrorMessage";
import Loading from "../components/common/Loading";
import { useSelector } from "react-redux";
import {
  selectUser,
  selectIsAuthenticated,
} from "../features/auth/authSlice";import { getCourseByIdApi } from "../services/courses/api";
import { enrollInCourseApi } from "../services/enrollments/api";

const isCourseId = (courseId) => /^[a-f\d]{24}$/i.test(courseId || "");

function CourseDetails({
  backPath = "/courses",
  enrollments = [],
  enrollmentsLoaded = false,
  enrollmentError = "",
  onEnrollmentSuccess,
  onRefreshEnrollments,
  onUnauthorized,
}) {
  const { courseId } = useParams();
  const user = useSelector(selectUser);
  const isAuthenticated = useSelector(selectIsAuthenticated);  const [retryCount, setRetryCount] = useState(0);
  const [enrollmentAction, setEnrollmentAction] = useState({
    courseId: null,
    status: "idle",
    error: "",
  });
  const pendingEnrollments = useRef(new Set());
  const [detailState, setDetailState] = useState({
    requestKey: "",
    course: null,
    notFound: false,
    error: "",
  });
  const requestKey = `${courseId}:${retryCount}`;
  const validCourseId = isCourseId(courseId);

  useEffect(() => {
    if (!validCourseId) return undefined;

    const controller = new AbortController();
    let active = true;

    const loadCourse = async () => {
      try {
        const response = await getCourseByIdApi(courseId, {
          signal: controller.signal,
        });
        const responseCourse = response.data?.data;
        const responseCourseId = responseCourse?.id || responseCourse?._id;

        if (
          !responseCourse ||
          typeof responseCourse !== "object" ||
          String(responseCourseId).toLowerCase() !== courseId.toLowerCase()
        ) {
          throw new Error("Unexpected course details response.");
        }

        if (active) {
          setDetailState({
            requestKey,
            course: { ...responseCourse, id: responseCourseId },
            notFound: false,
            error: "",
          });
        }
      } catch (requestError) {
        if (
          !active ||
          controller.signal.aborted ||
          requestError.code === "ERR_CANCELED"
        ) {
          return;
        }

        const status = requestError.response?.status;
        const notFound = status === 400 || status === 404;

        setDetailState({
          requestKey,
          course: null,
          notFound,
          error: notFound
            ? "Course not found."
            : requestError.response?.data?.message ||
              "Unable to load course details. Please try again.",
        });
      }
    };

    void loadCourse();

    return () => {
      active = false;
      controller.abort();
    };
  }, [courseId, requestKey, validCourseId]);

  const currentDetailState =
    detailState.requestKey === requestKey ? detailState : null;
  const isLearner = isAuthenticated && user?.role === "learner";
  const currentEnrollmentAction =
    enrollmentAction.courseId === courseId
      ? enrollmentAction
      : { status: "idle", error: "" };
  const existingEnrollment = isLearner
    ? enrollments.find(
        (item) => String(item.id || item._id) === String(courseId)
      )
    : null;
  const hasEnrollment =
    Boolean(existingEnrollment) ||
    ["enrolled", "already-enrolled"].includes(currentEnrollmentAction.status);

  const handleEnroll = async () => {
    const course = currentDetailState?.course;

    if (
      !isLearner ||
      !course ||
      course.status !== "published" ||
      currentEnrollmentAction.status === "loading" ||
      pendingEnrollments.current.has(courseId) ||
      hasEnrollment
    ) {
      return;
    }

    pendingEnrollments.current.add(courseId);
    setEnrollmentAction({ courseId, status: "loading", error: "" });

    try {
      const response = await enrollInCourseApi(courseId);
      const enrollment = response?.enrollment;
      const enrolledCourseId =
        enrollment?.course && typeof enrollment.course === "object"
          ? enrollment.course.id || enrollment.course._id
          : enrollment?.course;

      if (
        !enrollment ||
        String(enrolledCourseId).toLowerCase() !== courseId.toLowerCase() ||
        enrollment.status !== "active" ||
        typeof enrollment.progress !== "number"
      ) {
        throw new Error("Unexpected enrollment response.");
      }

      setEnrollmentAction({ courseId, status: "enrolled", error: "" });
      onEnrollmentSuccess?.(course, enrollment);
    } catch (requestError) {
      const status = requestError.response?.status;

      if (status === 409) {
        setEnrollmentAction({
          courseId,
          status: "already-enrolled",
          error: "",
        });
        void onRefreshEnrollments?.();
        return;
      }

      if (status === 401) {
        onUnauthorized?.();
        return;
      }

      const unavailable = status === 400 || status === 404;
      setEnrollmentAction({
        courseId,
        status: unavailable ? "unavailable" : "error",
        error: unavailable
          ? requestError.response?.data?.message ||
            "This course is no longer available for enrollment."
          : requestError.response?.data?.message ||
            requestError.message ||
            "Unable to enroll in this course. Please try again.",
      });
    } finally {
      pendingEnrollments.current.delete(courseId);
    }
  };

  if (!validCourseId || currentDetailState?.notFound) {
    return (
      <main className="page">
        <h1>Course Not Found</h1>
        <p className="error-message" role="alert">
          This course is unavailable or does not exist.
        </p>
        <Link to={backPath}>Back to Courses</Link>
      </main>
    );
  }

  if (!currentDetailState) {
    return <Loading message="Loading course details..." />;
  }

  if (currentDetailState.error) {
    return (
      <main className="page">
        <h1>Unable to Load Course</h1>
        <p className="error-message" role="alert">
          {currentDetailState.error}
        </p>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Retry
          </button>
          <Link to={backPath}>Back to Courses</Link>
        </div>
      </main>
    );
  }

  const course = currentDetailState.course;

  return (
    <main className="page">
      <Link to={backPath}>Back to Courses</Link>
      <h1>{course.title}</h1>
      <p>{course.description}</p>

      <section aria-label="Course information">
        <p>Category: {course.category}</p>
        <p>Level: {course.level}</p>
        {course.estimatedDuration != null && (
          <p>Duration: {course.estimatedDuration} minutes</p>
        )}
        {course.status && <p>Publication status: {course.status}</p>}
        {course.publishedAt && (
          <p>
            Published: {new Date(course.publishedAt).toLocaleDateString()}
          </p>
        )}
      </section>

      {Array.isArray(course.objectives) && course.objectives.length > 0 && (
        <section>
          <h2>Objectives</h2>
          <ul>
            {course.objectives.map((objective, index) => (
              <li key={`${objective}-${index}`}>{objective}</li>
            ))}
          </ul>
        </section>
      )}

      {isLearner && course.status === "published" && (
        <section aria-label="Course enrollment">
          {hasEnrollment ? (
            <>
              <p>
                You are already enrolled
                {existingEnrollment?.enrollmentStatus
                  ? ` (${existingEnrollment.enrollmentStatus})`
                  : ""}
                .
              </p>
              <Link to="/learner">Go to Learner Dashboard</Link>
            </>
          ) : !enrollmentsLoaded ? (
            enrollmentError ? (
              <>
                <ErrorMessage message={enrollmentError} />
                <Button onClick={onRefreshEnrollments}>Retry enrollment check</Button>
              </>
            ) : (
              <p role="status">Checking your enrollment...</p>
            )
          ) : (
            <>
              <ErrorMessage message={currentEnrollmentAction.error} />
              {currentEnrollmentAction.status !== "unavailable" && (
                <Button
                  onClick={handleEnroll}
                  disabled={currentEnrollmentAction.status === "loading"}
                >
                  {currentEnrollmentAction.status === "loading"
                    ? "Enrolling..."
                    : "Enroll in Course"}
                </Button>
              )}
            </>
          )}
        </section>
      )}

      {!isAuthenticated && course.status === "published" && (
        <p>
          <Link to="/login">Sign in as a learner to enroll.</Link>
        </p>
      )}
    </main>
  );
}

export default CourseDetails;
