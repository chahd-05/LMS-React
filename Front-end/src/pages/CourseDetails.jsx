
import { useState } from "react";
import { Link, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSelector } from "react-redux";

import Button from "../components/common/Button";
import ErrorMessage from "../components/common/ErrorMessage";
import Loading from "../components/common/Loading";
import { selectUser, selectIsAuthenticated } from "../features/auth/authSlice";
import { useLearnerEnrollments } from "../features/learner/useLearnerEnrollments";
import { getCourseByIdApi } from "../services/courses/api";
import { enrollInCourseApi } from "../services/enrollments/api";
import { queryKeys } from "../lib/queryKeys";

const isCourseId = (courseId) => /^[a-f\d]{24}$/i.test(courseId || "");

function CourseDetails({ backPath = "/courses", onUnauthorized }) {
  const { courseId } = useParams();
  const user = useSelector(selectUser);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const queryClient = useQueryClient();
  const [enrollmentStatus, setEnrollmentStatus] = useState("idle");
  const [enrollmentError, setEnrollmentError] = useState("");

  const validCourseId = isCourseId(courseId);
  const isLearner = isAuthenticated && user?.role === "learner";

  const courseQuery = useQuery({
    queryKey: queryKeys.courses.detail(courseId),
    queryFn: async ({ signal }) => {
      const response = await getCourseByIdApi(courseId, { signal });
      const course = response.data?.data;
      const responseCourseId = course?.id || course?._id;

      if (
        !course ||
        typeof course !== "object" ||
        String(responseCourseId).toLowerCase() !== courseId.toLowerCase()
      ) {
        throw new Error("Unexpected course details response.");
      }

      return { ...course, id: responseCourseId };
    },
    enabled: validCourseId,
  });

  const enrollmentQuery = useLearnerEnrollments(user);

  const existingEnrollment = isLearner
    ? enrollmentQuery.enrolledCourses.find(
        (item) => String(item.id) === String(courseId)
      )
    : null;

  const hasEnrollment =
    Boolean(existingEnrollment) ||
    ["enrolled", "already-enrolled"].includes(enrollmentStatus);

  const enrollmentMutation = useMutation({
    mutationFn: async () => {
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

      return enrollment;
    },
    onSuccess: async () => {
      setEnrollmentStatus("enrolled");
      setEnrollmentError("");

      await queryClient.invalidateQueries({
        queryKey: queryKeys.enrollments.byLearner(user?.id || user?._id || "current"),
      });
    },
    onError: async (error) => {
      const status = error.response?.status;

      if (status === 409) {
        setEnrollmentStatus("already-enrolled");
        setEnrollmentError("");

        await queryClient.invalidateQueries({
          queryKey: queryKeys.enrollments.byLearner(user?.id || user?._id || "current"),
        });
        return;
      }

      if (status === 401) {
        onUnauthorized?.();
        return;
      }

      setEnrollmentStatus(
        status === 400 || status === 404 ? "unavailable" : "error"
      );
      setEnrollmentError(
        error.response?.data?.message ||
          error.message ||
          "Unable to enroll in this course. Please try again."
      );
    },
  });

  if (!validCourseId || courseQuery.error?.response?.status === 400 ||
      courseQuery.error?.response?.status === 404) {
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

  if (courseQuery.isPending) {
    return <Loading message="Loading course details..." />;
  }

  if (courseQuery.isError) {
    return (
      <main className="page">
        <h1>Unable to Load Course</h1>
        <p className="error-message" role="alert">
          {courseQuery.error?.message || "Unable to load course details. Please try again."}
        </p>
        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => courseQuery.refetch()}
          >
            Retry
          </button>
          <Link to={backPath}>Back to Courses</Link>
        </div>
      </main>
    );
  }

  const course = courseQuery.data;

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
          <p>Published: {new Date(course.publishedAt).toLocaleDateString()}</p>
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
                  : ""}.
              </p>
              <Link to="/learner">Go to Learner Dashboard</Link>
            </>
          ) : enrollmentQuery.isPending ? (
            <p role="status">Checking your enrollment...</p>
          ) : enrollmentQuery.isError ? (
            <>
              <ErrorMessage message={enrollmentQuery.error?.message || "Unable to check your enrollment."} />
              <Button onClick={() => enrollmentQuery.refetch()}>
                Retry enrollment check
              </Button>
            </>
          ) : (
            <>
              <ErrorMessage message={enrollmentError} />
              {enrollmentStatus !== "unavailable" && (
                <Button
                  onClick={() => enrollmentMutation.mutate()}
                  disabled={enrollmentMutation.isPending}
                >
                  {enrollmentMutation.isPending ? "Enrolling..." : "Enroll in Course"}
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
