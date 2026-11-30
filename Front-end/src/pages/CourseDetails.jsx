import { useEffect, useState } from "react";
import { useParams, Link } from "react-router";
import Loading from "../components/common/Loading";
import { getCourseByIdApi } from "../services/courses/api";

function CourseDetails({ courses = [], backPath = "/", onLogout }) {
  const { courseId } = useParams();
  const [detailState, setDetailState] = useState({
    courseId: null,
    course: null,
    error: "",
  });

  const cachedCourse = courses.find(
    (item) => String(item.id || item._id) === courseId
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    if (!courseId) {
      return () => {
        active = false;
        controller.abort();
      };
    }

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
          String(responseCourseId) !== courseId
        ) {
          throw new Error("Unexpected course details response.");
        }

        if (active) {
          setDetailState({
            courseId,
            cachedCourse,
            course: { ...responseCourse, id: responseCourseId },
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
        if (status === 401) {
          onLogout?.();
          return;
        }

        const isNotFound = status === 400 || status === 404;
        const cachedCourseIsNotPublic =
          cachedCourse &&
          ["draft", "archived"].includes(
            String(
              cachedCourse.status || cachedCourse.publicationStatus || ""
            ).toLowerCase()
          );

        if (isNotFound && cachedCourseIsNotPublic) {
          setDetailState({
            courseId,
            cachedCourse,
            course: cachedCourse,
            error: "",
          });
          return;
        }

        setDetailState({
          courseId,
          cachedCourse,
          course: cachedCourse || null,
          error: isNotFound
            ? "Course not found."
            : requestError.response?.data?.message ||
              requestError.message ||
              "Unable to load course details.",
        });
      }
    };

    void loadCourse();

    return () => {
      active = false;
      controller.abort();
    };
  }, [courseId, cachedCourse, onLogout]);

  const currentDetailState =
    detailState.courseId === courseId &&
    detailState.cachedCourse === cachedCourse
      ? detailState
      : null;
  const course = currentDetailState?.course || cachedCourse;
  const loading = Boolean(courseId) && !course && !currentDetailState;
  const error =
    (!courseId ? "Course not found." : currentDetailState?.error) || "";

  if (loading && !course) {
    return <Loading message="Loading course details..." />;
  }

  if (!course) {
    return (
      <main className="page">
        <h1>
          {error === "Course not found."
            ? "Course Not Found"
            : "Unable to Load Course"}
        </h1>
        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
        <Link to={backPath}>Back to Courses</Link>
      </main>
    );
  }

  return (
    <main className="page">
      {loading && <Loading message="Refreshing course details..." />}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      <h1>{course.title}</h1>
      <p>{course.description}</p>

      <h2>Objectives</h2>
      {course.objectives?.length > 0 ? (
        <ul>
          {course.objectives.map((objective, index) => (
            <li key={index}>{objective}</li>
          ))}
        </ul>
      ) : (
        <p>No objectives provided.</p>
      )}

      <p>Category: {course.category}</p>
      <p>Level: {course.level}</p>
      <p>Duration: {course.estimatedDuration ?? "Not provided"} minutes</p>

      <Link to={backPath}>Back to Courses</Link>
    </main>
  );
}

export default CourseDetails;
