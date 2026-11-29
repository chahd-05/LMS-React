
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { getCoursesApi } from "../services/api";

function PublicCourse() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchCourses = async () => {
      try {
        const response = await getCoursesApi();
        const data = response.data;

        const coursesList = Array.isArray(data)
          ? data
          : data.courses || data.data || [];

        setCourses(coursesList);
      } catch (err) {
        setError(
          err.response?.data?.message ||
          "Unable to load courses. Please try again."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchCourses();
  }, []);

  return (
    <main className="page">
      <h1>Course Catalog</h1>
      <p>Welcome to EduLearn. Explore our available courses.</p>

      <Link to="/login">Login to EduLearn</Link>

      {loading && <p>Loading courses...</p>}

      {error && <p>{error}</p>}

      {!loading && !error && courses.length === 0 && (
        <p>No courses available yet.</p>
      )}

      <section className="courses-list">
        {courses.map((course) => (
          <article key={course._id || course.id}>
            <h2>{course.title}</h2>

            <p>{course.description}</p>

            <p>Category: {course.category || "Not specified"}</p>

            <Link to={`/courses/${course._id || course.id}`}>
              View Details
            </Link>
          </article>
        ))}
      </section>
    </main>
  );
}

export default PublicCourse;
