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

    learning: {
        all: ["learning"],
        course: (courseId) => ["learning", "course", courseId],
        modules: (courseId) => ["learning", "modules", courseId],
        resume: (courseId) => ["learning", "resume", courseId],
        progress: (courseId) => ["learning", "progress", courseId],
        resources: (moduleId) => ["learning", "resources", moduleId],
        resourceProgress: (moduleId) => [
            "learning",
            "resourceProgress",
            moduleId,
        ],
        file: (moduleId, resourceId) => [
            "learning",
            "file",
            moduleId,
            resourceId,
        ],
    },

    trainer: {
        courseLearners: (courseId) => ["trainer", "courses", courseId, "learners"],
    },
};
