
import { useNavigate, useParams } from "react-router";
import Button from "../../components/common/Button";
import ErrorMessage from "../../components/common/ErrorMessage";
import Loading from "../../components/common/Loading";
import useTrainerCourseLearners from "../../features/trainer/useTrainerCourseLearners";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

function TrainerCourseLearners({ onUnauthorized }) {
  const { courseId } = useParams();
  const navigate = useNavigate();

  const {
    data: learners = [],
    isLoading,
    error,
    refetch,
  } = useTrainerCourseLearners(courseId, onUnauthorized);

  if (!OBJECT_ID_PATTERN.test(courseId || "")) {
    return (
      <section className="page trainer-course-learners">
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
    return <Loading message="Loading enrolled learners..." />;
  }

  if (error) {
    const message =
      error.response?.status === 403 || error.response?.status === 404
        ? "This course is unavailable or you do not have permission to view its learners."
        : error.response?.data?.message ||
          error.message ||
          "Unable to load enrolled learners.";

    return (
      <section className="page trainer-course-learners">
        <ErrorMessage message={message} />
        <Button onClick={() => refetch()}>Retry</Button>
        <Button
          variant="secondary"
          onClick={() => navigate("/trainer/courses")}
        >
          Back to Courses
        </Button>
      </section>
    );
  }

  return (
    <section className="page trainer-course-learners">
      <header className="page-header">
        <div>
          <h1>Enrolled learners</h1>
          <p>Learning progress for this course.</p>
        </div>
        <Button
          variant="secondary"
          onClick={() => navigate("/trainer/courses")}
        >
          Back to Courses
        </Button>
      </header>

      {learners.length === 0 ? (
        <div className="empty-state">
          <h2>No learners enrolled</h2>
          <p>Enrolled learners will appear here with their progress.</p>
        </div>
      ) : (
        <ul className="trainer-learners-list">
          {learners.map((learner) => (
            <li className="trainer-learner-card" key={learner.id}>
              <div className="trainer-learner-details">
                <h2>{learner.name}</h2>
                <p>{learner.email}</p>
                <p>
                  Enrollment:{" "}
                  <span className="enrollment-status">
                    {learner.enrollmentStatus}
                  </span>
                </p>
                {learner.enrolledAt && (
                  <p>
                    Enrolled:{" "}
                    <time dateTime={learner.enrolledAt}>
                      {new Date(learner.enrolledAt).toLocaleDateString()}
                    </time>
                  </p>
                )}
              </div>
              <div className="trainer-learner-progress">
                <strong>{learner.progress}%</strong>
                <progress
                  max="100"
                  value={learner.progress}
                  aria-label={`${learner.name} progress`}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default TrainerCourseLearners;
