export const queryKeys = {
  courses: {
    all: ["courses"],
    lists: () => [...queryKeys.courses.all, "list"],
    list: (filters) => [...queryKeys.courses.lists(), filters],
    details: () => [...queryKeys.courses.all, "detail"],
    detail: (courseId) => [
      ...queryKeys.courses.details(),
      courseId,
    ],
  },

  users: {
    all: ["users"],
    lists: () => [...queryKeys.users.all, "list"],
    list: (filters) => [...queryKeys.users.lists(), filters],
    detail: (userId) => [...queryKeys.users.all, "detail", userId],
  },

  enrollments: {
    all: ["enrollments"],
    byCourse: (courseId) => [
      ...queryKeys.enrollments.all,
      "course",
      courseId,
    ],
    byLearner: (learnerId) => [
      ...queryKeys.enrollments.all,
      "learner",
      learnerId,
    ],
  },

  modules: {
    byCourse: (courseId) => ["modules", courseId],
  },

  resources: {
    byModule: (moduleId) => ["resources", moduleId],
  },

  learners: {
    byCourse: (courseId) => ["learners", courseId],
  },
};
