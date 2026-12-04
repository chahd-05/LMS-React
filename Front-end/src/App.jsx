
import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";

import {
  Routes,
  Route,
  Navigate,
  Link,
  useNavigate,
} from "react-router";

import AdminLayout from "./components/layouts/AdminLayout";
import LearnerLayout from "./components/layouts/LearnerLayout";
import TrainerLayout from "./components/layouts/TrainerLayout";

import Courses from "./pages/admin/Courses";
import Users from "./pages/admin/Users";
import LearnerHome from "./pages/learner/LearnerHome";
import LearningPlayer from "./pages/learner/LearningPlayer";
import TrainerCourseBuilder from "./pages/trainer/TrainerCourseBuilder";
import TrainerCourseLearners from "./pages/trainer/TrainerCourseLearners";
import Login from "./pages/Login";
import Forbidden from "./pages/Forbidden";
import NotFound from "./pages/NotFound";
import CourseDetails from "./pages/CourseDetails";
import PublicCourse from "./pages/PublicCourse";

import ProtectedView from "./components/layouts/ProtectedView";
import Loading from "./components/common/Loading";
import { useDispatch, useSelector } from "react-redux";

import {
  clearCredentials,
  selectAuth,
  selectUser,
  selectIsAuthenticated,
} from "./features/auth/authSlice";

import {
  login as loginThunk,
  restoreSession,
} from "./features/auth/authThunks";
// Courses services
import {
  getCoursesApi,
  createCourseApi,
  updateCourseApi,
  updateCourseStatusApi,
} from "./services/courses/api";

// Users services
import {
  getUsersApi,
  createUserApi,
  updateUserApi,
  updateUserStatusApi,
} from "./services/users/api";

// Enrollments services
import { getMyEnrollmentsApi } from "./services/enrollments/api";

function App() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const restoreStarted = useRef(false);
  
  useEffect(() => {
    if (restoreStarted.current) return;

    restoreStarted.current = true;
    dispatch(restoreSession());
  }, [dispatch]);

  

  const currentUser = useSelector(selectUser);
  const isAuthenticated = useSelector(selectIsAuthenticated);

  const {
    loading: authLoading,
    error: authError,
  } = useSelector(selectAuth);

  const [accessError, setAccessError] = useState("");

  const [courses, setCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState("");

  const [learnerEnrollments, setLearnerEnrollments] = useState([]);
  const [learnerLoading, setLearnerLoading] = useState(false);
  const [learnerError, setLearnerError] = useState("");
  const [learnerWarning, setLearnerWarning] = useState("");
  const [learnerEnrollmentsLoaded, setLearnerEnrollmentsLoaded] = useState(false);
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState("");

  const normalizeCourseStatus = useCallback((course) => {
    const rawStatus =
      course.status || course.publicationStatus || "draft";

    const status = String(rawStatus).trim().toLowerCase();

    if (["draft", "published", "archived"].includes(status)) {
      return status;
    }

    return "draft";
  }, []);

  const handleLogout = useCallback(() => {
    localStorage.removeItem("token");
    dispatch(clearCredentials());

    setAccessError("");
    setCourses([]);
    setCoursesLoading(false);
    setCoursesError("");
    setLearnerEnrollments([]);
    setLearnerLoading(false);
    setLearnerError("");
    setLearnerWarning("");
    setLearnerEnrollmentsLoaded(false);
    setUsers([]);
    setUsersLoading(false);
    setUsersError("");
  }, [dispatch]);

  const handleApiError = useCallback((error) => {
    const status = error.response?.status;

    if (status === 401) {
      handleLogout();
      return;
    }

    if (status === 403) {
      setAccessError("Accès refusé. Vous n'avez pas la permission.");
    }
  }, [handleLogout]);

  const handleLoadCourses = useCallback(async (role) => {
    if (role !== "trainer" && role !== "admin") {
      setCoursesError("Unable to load courses for this user role.");
      return;
    }

    setCoursesLoading(true);
    setCoursesError("");

    try {
      const response = await getCoursesApi(role);
      const responseData = response.data;
      const responseCourses = responseData?.data;
      const hasExpectedResponseShape =
        role !== "trainer" || typeof responseData?.message === "string";
      const hasCompleteCourses = Array.isArray(responseCourses) &&
        responseCourses.every((course) => {
          const rawStatus =
            course?.status || course?.publicationStatus;

          return (
            course &&
            typeof course === "object" &&
            (course.id || course._id) &&
            ["draft", "published", "archived"].includes(
              String(rawStatus || "").trim().toLowerCase()
            )
          );
        });

      if (!hasExpectedResponseShape || !hasCompleteCourses) {
        throw new Error("Unexpected courses response.");
      }

      const coursesWithIds = responseCourses.map((course) => ({
        ...course,
        id: course.id || course._id,
        status: normalizeCourseStatus(course),
      }));

      setCourses(coursesWithIds);
    } catch (error) {
      handleApiError(error);
      setCoursesError(
        error.response?.data?.message || "Unable to load courses."
      );
    } finally {
      setCoursesLoading(false);
    }
  }, [handleApiError, normalizeCourseStatus]);

  const handleLoadLearnerEnrollments = useCallback(async ({ signal } = {}) => {
    setLearnerLoading(true);
    setLearnerError("");

    try {
      const enrollments = await getMyEnrollmentsApi({ signal });

      if (!Array.isArray(enrollments)) {
        throw new Error("Unexpected enrollment response.");
      }

      const validEnrollments = enrollments.filter((enrollment) => {
        const course = enrollment?.course;
        return (
          course &&
          typeof course === "object" &&
          (course.id || course._id)
        );
      });
      const enrolledCourses = validEnrollments.map((enrollment) => ({
        ...enrollment.course,
        id: enrollment.course.id || enrollment.course._id,
        enrollmentStatus: enrollment.status,
        progress: enrollment.progress ?? 0,
      }));
      const skippedCount = enrollments.length - validEnrollments.length;
      const skippedLabel = skippedCount === 1 ? "record" : "records";

      setLearnerEnrollments(enrolledCourses);
      setLearnerWarning(
        skippedCount > 0
          ? `${skippedCount} enrollment ${skippedLabel} did not include usable course details and could not be displayed.`
          : ""
      );
      setLearnerEnrollmentsLoaded(true);
    } catch (error) {
      if (signal?.aborted || error.code === "ERR_CANCELED") {
        return;
      }

      handleApiError(error);
      if (error.response?.status === 401) return;

      setLearnerError(
        error.response?.data?.message ||
        "Unable to load your enrolled courses."
      );
    } finally {
      if (!signal?.aborted) {
        setLearnerLoading(false);
      }
    }
  }, [handleApiError]);

  const handleEnrollmentSuccess = useCallback((course, enrollment) => {
    const courseId = course.id || course._id;
    const enrolledCourse = {
      ...course,
      id: courseId,
      enrollmentStatus: enrollment.status,
      progress: enrollment.progress,
    };

    setLearnerEnrollments((currentEnrollments) => {
      const existingIndex = currentEnrollments.findIndex(
        (item) => String(item.id || item._id) === String(courseId)
      );

      if (existingIndex === -1) {
        return [...currentEnrollments, enrolledCourse];
      }

      return currentEnrollments.map((item, index) =>
        index === existingIndex ? { ...item, ...enrolledCourse } : item
      );
    });
    setLearnerEnrollmentsLoaded(true);
    setLearnerError("");
  }, []);

  useEffect(() => {
    if (!currentUser) return;

    const controller = new AbortController();
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;

      if (currentUser.role === "learner") {
        void handleLoadLearnerEnrollments({
          signal: controller.signal,
        });
        return;
      }

      void handleLoadCourses(currentUser.role);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [currentUser, handleLoadCourses, handleLoadLearnerEnrollments]);

  const handleLogin = async ({ email, password }) => {
    setCourses([]);
    setCoursesLoading(false);
    setCoursesError("");
    setLearnerEnrollments([]);
    setLearnerLoading(false);
    setLearnerError("");
    setLearnerWarning("");
    setLearnerEnrollmentsLoaded(false);
    setUsers([]);
    setUsersLoading(false);
    setUsersError("");

    try {
      const user = await dispatch(
        loginThunk({ email, password })
      ).unwrap();
      setAccessError("");

      if (user.role === "learner") {
        navigate("/learner");
        return;
      }

      navigate(
        user.role === "admin"
          ? "/admin/courses"
          : "/trainer/courses"
      );
    } catch (error) {
      handleApiError(error);
      throw error;
    }
  };

  const handleLoadUsers = async () => {
    setUsersLoading(true);
    setUsersError("");

    try {
      const response = await getUsersApi();

      const usersWithIds = response.data.data.map((user) => ({
        ...user,
        id: user.id || user._id,
      }));

      setUsers(usersWithIds);
    } catch (error) {
      handleApiError(error);
      setUsersError(
        error.response?.data?.message || "Unable to load users."
      );
    } finally {
      setUsersLoading(false);
    }
  };

  const handleCreateUser = async (userData) => {
    try {
      const response = await createUserApi(userData);
      return response.data;
    } catch (error) {
      handleApiError(error);
      throw error;
    }
  };

  const handleUpdateUser = async (userId, userData) => {
    try {
      const response = await updateUserApi(userId, userData);
      return response.data;
    } catch (error) {
      handleApiError(error);
      throw error;
    }
  };

  const handleUpdateUserStatus = async (userId, status) => {
    try {
      const response = await updateUserStatusApi(userId, status);
      return response.data;
    } catch (error) {
      handleApiError(error);
      throw error;
    }
  };

  const handleCreateCourse = async (courseData) => {
    try {
      const response = await createCourseApi(courseData);
      return response.data;
    } catch (error) {
      handleApiError(error);
      throw error;
    }
  };

  const handleUpdateCourse = async (courseId, courseData) => {
    try {
      const response = await updateCourseApi(courseId, courseData);
      return response.data;
    } catch (error) {
      handleApiError(error);
      throw error;
    }
  };

  const handleUpdateCourseStatus = async (courseId, status) => {
    try {
      const response = await updateCourseStatusApi(courseId, status);
      const updatedCourse = response.data?.data;
      const updatedCourseId = updatedCourse?.id || updatedCourse?._id;

      if (!updatedCourse || String(updatedCourseId) !== String(courseId)) {
        throw new Error("The course status response was invalid.");
      }

      const normalizedStatus = normalizeCourseStatus(updatedCourse);
      if (normalizedStatus !== status) {
        throw new Error("The server returned an unexpected course status.");
      }

      const courseWithUpdatedStatus = {
        ...updatedCourse,
        id: updatedCourseId,
        status: normalizedStatus,
      };

      setCourses((currentCourses) =>
        currentCourses.map((course) =>
          String(course.id || course._id) === String(courseId)
            ? { ...course, ...courseWithUpdatedStatus }
            : course
        )
      );

      return response.data;
    } catch (error) {
      handleApiError(error);
      throw error;
    }
  };

  const homePath =
    currentUser?.role === "learner"
      ? "/learner"
      : currentUser?.role === "trainer"
        ? "/trainer/courses"
        : currentUser?.role === "admin"
          ? "/admin/courses"
          : "/login";

  return (
    <Routes>
      {/* Public routes */}
      <Route path="/courses" element={<PublicCourse />} />
      <Route
        path="/courses/:courseId"
        element={
          <CourseDetails
            backPath="/courses"
            enrollments={learnerEnrollments}
            enrollmentsLoaded={learnerEnrollmentsLoaded}
            enrollmentError={learnerError}
            onEnrollmentSuccess={handleEnrollmentSuccess}
            onRefreshEnrollments={handleLoadLearnerEnrollments}
            onUnauthorized={handleLogout}
          />
        }
      />

      <Route
        path="/login"
        element={
          authLoading ? (
            <Loading message="Restoring your session..." />
          ) : isAuthenticated ? (
            <Navigate to={homePath} replace />
          ) : (
            <>
              {authError && (
                <div className="page">
                  <p className="error-message" role="alert">
                    {authError}
                  </p>

                  <button
                    type="button"
                    onClick={() => dispatch(restoreSession())}
                  >
                    Retry session verification
                  </button>

                </div>
              )}
              <Login onLogin={handleLogin} />
            </>
          )
        }
      />

      {/* Learner routes */}
      <Route
        element={
          <ProtectedView allowedRoles={["learner"]} />
        }
      >
        <Route
          path="/learner"
          element={
            <LearnerLayout
              onLogout={handleLogout}
            />
          }
        >
          <Route
            index
            element={
              <LearnerHome
                user={currentUser}
                courses={learnerEnrollments}
                loading={learnerLoading}
                error={learnerError}
                warning={learnerWarning}
                onRefreshCourses={handleLoadLearnerEnrollments}
                onSelectCourse={(course) => {
                  console.log("Selected course:", course);
                }}
              />
            }
          />
        </Route>

        <Route path="/learn" element={<LearnerLayout onLogout={handleLogout} />}>
          <Route
            path=":courseId/modules"
            element={<LearningPlayer onUnauthorized={handleLogout} />}
          />
          <Route
            path=":courseId/modules/:moduleId"
            element={<LearningPlayer onUnauthorized={handleLogout} />}
          />
        </Route>
      </Route>

      {/* Trainer routes */}
      <Route
        element={
          <ProtectedView allowedRoles={["trainer"]} />
        }
      >
        <Route
          path="/trainer"
          element={<TrainerLayout onLogout={handleLogout} />}
        >
          <Route index element={<Navigate to="courses" replace />} />

          <Route
            path="courses"
            element={
              <>
                {accessError && (
                  <p className="error-message" role="alert">
                    {accessError}
                  </p>
                )}

                <Courses
                  courses={courses}
                  loading={coursesLoading}
                  error={coursesError}
                  onRefreshCourses={() => handleLoadCourses("trainer")}
                  canManageCourses={true}
                  onCreateCourse={handleCreateCourse}
                  onUpdateCourse={handleUpdateCourse}
                  onUpdateCourseStatus={handleUpdateCourseStatus}
                  onOpenBuilder={(courseId) =>
                    navigate(`/trainer/courses/${courseId}/builder`)
                  }
                  onOpenLearners={(courseId) =>
                    navigate(`/trainer/courses/${courseId}/learners`)
                  }
                />
              </>
            }
          />

          <Route
            path="courses/:courseId/builder"
            element={
              <TrainerCourseBuilder onUnauthorized={handleLogout} />
            }
          />

          <Route
            path="courses/:courseId/learners"
            element={
              <TrainerCourseLearners onUnauthorized={handleLogout} />
            }
          />
        </Route>
      </Route>

      {/* Admin routes */}
      <Route
        element={
          <ProtectedView allowedRoles={["admin"]} />
        }
      >
        <Route
          path="/admin"
          element={<AdminLayout onLogout={handleLogout} />}
        >
          <Route index element={<Navigate to="courses" replace />} />

          <Route
            path="courses"
            element={
              <>
                {accessError && (
                  <p className="error-message" role="alert">
                    {accessError}
                  </p>
                )}

                <nav className="page-navigation">
                  <Link
                    to="/admin/courses"
                    onClick={() => handleLoadCourses("admin")}
                  >
                    Courses
                  </Link>

                  <Link
                    to="/admin/users"
                    onClick={handleLoadUsers}
                  >
                    Users
                  </Link>
                </nav>

                <Courses
                  courses={courses}
                  loading={coursesLoading}
                  error={coursesError}
                  onRefreshCourses={() => handleLoadCourses("admin")}
                  canManageCourses={true}
                  onCreateCourse={handleCreateCourse}
                  onUpdateCourse={handleUpdateCourse}
                  onUpdateCourseStatus={handleUpdateCourseStatus}
                />
              </>
            }
          />

          <Route
            path="users"
            element={
              <>
                {accessError && (
                  <p className="error-message" role="alert">
                    {accessError}
                  </p>
                )}

                <nav className="page-navigation">
                  <Link
                    to="/admin/courses"
                    onClick={() => handleLoadCourses("admin")}
                  >
                    Courses
                  </Link>

                  <Link to="/admin/users">Users</Link>
                </nav>

                <Users
                  users={users}
                  loading={usersLoading}
                  error={usersError}
                  onRefreshUsers={handleLoadUsers}
                  onCreateUser={handleCreateUser}
                  onUpdateUser={handleUpdateUser}
                  onUpdateUserStatus={handleUpdateUserStatus}
                />
              </>
            }
          />
        </Route>
      </Route>

      {/* Other routes */}
      <Route path="/" element={<Navigate to={homePath} replace />} />
      <Route path="/403" element={<Forbidden />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default App;
