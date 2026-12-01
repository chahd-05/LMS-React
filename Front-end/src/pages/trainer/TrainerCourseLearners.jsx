import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import Button from "../../components/common/Button";
import ErrorMessage from "../../components/common/ErrorMessage";
import Loading from "../../components/common/Loading";
import { getCourseLearnersApi } from "../../services/trainer/api";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

const getLearnerId = (learner) => learner?.id || learner?._id;

const readLearners = (response) => {
  const body = response?.data;
  if (!body || typeof body.message !== "string" || !Array.isArray(body.data)) {
    throw new Error("The server returned an unexpected learners response.");
  }

  return body.data.map((enrollment) => {
    const learner = enrollment?.learner;
    const id = getLearnerId(learner);
    if (
      !id ||
      typeof learner.name !== "string" ||
      typeof learner.email !== "string" ||
      !["active", "completed"].includes(enrollment.status) ||
      typeof enrollment.progress !== "number" ||
      !Number.isFinite(enrollment.progress) ||
      enrollment.progress < 0 ||
      enrollment.progress > 100
    ) {
      throw new Error("The server returned invalid learner enrollment data.");
    }

    return {
      id: String(id),
      name: learner.name,
      email: learner.email,
      enrollmentStatus: enrollment.status,
      progress: enrollment.progress,
      enrolledAt: enrollment.createdAt,
    };
  });
};

function TrainerCourseLearners({ onUnauthorized }) {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const [retryCount, setRetryCount] = useState(0);
  const [state, setState] = useState({
    loading: true,
    error: "",
    learners: [],
  });

  useEffect(() => {
    if (!OBJECT_ID_PATTERN.test(courseId || "")) {
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    const loadLearners = async () => {
      setState({ loading: true, error: "", learners: [] });
      try {
        const response = await getCourseLearnersApi(courseId, {
          signal: controller.signal,
        });
        const learners = readLearners(response);
        if (active) {
          setState({ loading: false, error: "", learners });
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

        const message =
          error.response?.status === 403 || error.response?.status === 404
            ? "This course is unavailable or you do not have permission to view its learners."
            : error.response?.data?.message ||
              error.message ||
              "Unable to load enrolled learners.";
        setState({ loading: false, error: message, learners: [] });
      }
    };

    void loadLearners();
    return () => {
      active = false;
      controller.abort();
    };
  }, [courseId, onUnauthorized, retryCount]);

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

  if (state.loading) {
    return <Loading message="Loading enrolled learners..." />;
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

      {state.error ? (
        <>
          <ErrorMessage message={state.error} />
          <Button
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Retry
          </Button>
        </>
      ) : state.learners.length === 0 ? (
        <div className="empty-state">
          <h2>No learners enrolled</h2>
          <p>Enrolled learners will appear here with their progress.</p>
        </div>
      ) : (
        <ul className="trainer-learners-list">
          {state.learners.map((learner) => (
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
