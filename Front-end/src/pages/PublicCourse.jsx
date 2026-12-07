
import { useMemo, useState } from "react";
import { Link } from "react-router";
import Loading from "../components/common/Loading";
import { getCoursesApi } from "../services/api";
import { queryKeys } from "../lib/queryKeys";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchCourseDetails } from "../features/courses/courseQueries";

function PublicCourse() {
  const queryClient = useQueryClient();

  const prefetchCourse = (courseId) => {
    queryClient.prefetchQuery({
      queryKey: queryKeys.courses.detail(courseId),
      queryFn: ({ signal }) => fetchCourseDetails(courseId, { signal }),
    });
  };

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");


  const {
    data: courses = [],
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.courses.publicCatalog(),
    queryFn: async ({ signal }) => {
      const response = await getCoursesApi({ signal });
      const coursesList = response.data?.data;

      if (
        !Array.isArray(coursesList) ||
        !coursesList.every(
          (course) =>
            course &&
            typeof course === "object" &&
            typeof (course.id || course._id) === "string"
        )
      ) {
        throw new Error("Unexpected course catalog response.");
      }

      return coursesList;
    },
  });

  const categories = useMemo(
    () =>
      [...new Set(courses.map((course) => course.category).filter(Boolean))]
        .filter((value) => typeof value === "string")
        .sort((a, b) => a.localeCompare(b)),
    [courses]
  );

  const levels = useMemo(
    () =>
      [...new Set(courses.map((course) => course.level).filter(Boolean))]
        .filter((value) => typeof value === "string")
        .sort((a, b) => a.localeCompare(b)),
    [courses]
  );

  const visibleCourses = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return courses
      .filter((course) => {
        const searchableValues = [
          course.title,
          course.description,
          course.category,
          course.level,
          ...(Array.isArray(course.objectives) ? course.objectives : []),
        ];

        const matchesSearch =
          !normalizedSearch ||
          searchableValues.some(
            (value) =>
              typeof value === "string" &&
              value.toLowerCase().includes(normalizedSearch)
          );

        return (
          matchesSearch &&
          (!category || course.category === category) &&
          (!level || course.level === level)
        );
      })
      .sort((first, second) => {
        const firstDate = Date.parse(first[sortBy]) || 0;
        const secondDate = Date.parse(second[sortBy]) || 0;
        return secondDate - firstDate;
      });
  }, [courses, search, category, level, sortBy]);

  const resetFilters = () => {
    setSearch("");
    setCategory("");
    setLevel("");
    setSortBy("createdAt");
  };

  return (
    <main className="page">
      <header className="page-header">
        <div>
          <h1>Course Catalog</h1>
          <p>Welcome to EduLearn. Explore our available courses.</p>
        </div>
        <Link to="/login">Login to EduLearn</Link>
      </header>

      {!isPending && !isError && courses.length > 0 && (
        <div className="courses-toolbar">
          <label className="course-filter">
            Search courses
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Title, description, category, or objective"
            />
          </label>

          <label className="course-filter">
            Category
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">All categories</option>
              {categories.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>

          <label className="course-filter">
            Level
            <select value={level} onChange={(event) => setLevel(event.target.value)}>
              <option value="">All levels</option>
              {levels.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>

          <label className="course-filter">
            Sort by
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
              <option value="createdAt">Newest</option>
              <option value="publishedAt">Recently published</option>
            </select>
          </label>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={resetFilters}
            disabled={!search && !category && !level && sortBy === "createdAt"}
          >
            Clear filters
          </button>
        </div>
      )}

      {isPending && <Loading message="Loading courses..." />}

      {isError && (
        <div>
          <p className="error-message" role="alert">
            {error?.message || "Unable to load courses. Please try again."}
          </p>
          <button type="button" className="btn btn-primary" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}

      {!isPending && !isError && courses.length === 0 && (
        <section className="empty-state">
          <h2>No courses available</h2>
          <p>There are no published courses in the catalog yet.</p>
        </section>
      )}

      {!isPending && !isError && courses.length > 0 && visibleCourses.length === 0 && (
        <section className="empty-state">
          <h2>No matching courses</h2>
          <p>Try changing your search or filters.</p>
        </section>
      )}

      {!isPending && !isError && visibleCourses.length > 0 && (
        <section className="courses-list" aria-label="Available courses">
          {visibleCourses.map((course) => {
            const courseId = course.id || course._id;

            return (
              <article className="course-card" key={courseId}>
                <div>
                  <h2>{course.title}</h2>
                  <p>{course.description}</p>
                  <p>Category: {course.category}</p>
                  <p>Level: {course.level}</p>
                  {course.estimatedDuration != null && (
                    <p>Duration: {course.estimatedDuration} minutes</p>
                  )}
                  {course.publishedAt && (
                    <p>Published: {new Date(course.publishedAt).toLocaleDateString()}</p>
                  )}
                  <span>Published</span>
                </div>

                <Link
                  className="btn btn-secondary"
                  to={`/courses/${courseId}`}
                  onMouseEnter={() => prefetchCourse(courseId)}
                  onFocus={() => prefetchCourse(courseId)}
                >
                  View Details
                </Link>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}

export default PublicCourse;
