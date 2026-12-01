
import { Link } from "react-router";
import Button from "../../components/common/Button";
import Loading from "../../components/common/Loading";
import ErrorMessage from "../../components/common/ErrorMessage";

function LearnerHome({
  user,
  courses = [],
  loading = false,
  error = "",
  warning = "",
  onRefreshCourses,
}) {
  if (loading) {
    return <Loading message="Loading your courses..." />;
  }

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <h1>Welcome, {user?.name || "Learner"}!</h1>
          <p>Continue learning and explore your courses.</p>
          {user?.email && (
            <p>
              <strong>Email:</strong> {user.email}
            </p>
          )}
        </div>
        <Button onClick={onRefreshCourses} disabled={loading}>
          {loading ? "Loading..." : "Refresh My Courses"}
        </Button>
      </header>

      {error && (
        <div>
          <ErrorMessage message={error} />
          <Button onClick={onRefreshCourses}>Retry</Button>
        </div>
      )}
      {warning && (
        <p className="error-message" role="status">
          {warning}
        </p>
      )}

      <section className="learner-courses">
        <h2>My Courses</h2>

        {!error && courses.length === 0 && !warning ? (
          <div className="empty-state">
            <h3>You are not enrolled in any courses yet.</h3>
            <p>Explore the catalog and enroll in a course to get started.</p>
            <Link to="/courses">Explore Courses</Link>
          </div>
        ) : !error && courses.length === 0 && warning ? (
          <div className="empty-state">
            <h3>No available course details can be displayed.</h3>
            <p>Contact support if you believe an enrollment is missing.</p>
          </div>
        ) : courses.length > 0 ? (
          <div className="courses-list">
            {courses.map((course) => (
              <article className="course-card" key={course.id}>
                <h3>{course.title}</h3>
                <p>{course.description}</p>
                <p>
                  Category: {course.category} | Level: {course.level}
                </p>
                <span>{course.status}</span>
                <p>Enrollment: {course.enrollmentStatus || "active"}</p>
                <p>Progress: {course.progress ?? 0}%</p>
                <Link
                  className="btn btn-secondary"
                  to={`/courses/${course.id}`}
                >
                  View Course
                </Link>
                {course.enrollmentStatus !== "completed" && (
                  <Link
                    className="btn btn-primary"
                    to={`/learn/${course.id}/modules`}
                  >
                    Continue Learning
                  </Link>
                )}
              </article>
            ))}
          </div>
        ) : null}
      </section>
    </section>
  );
}

export default LearnerHome;
