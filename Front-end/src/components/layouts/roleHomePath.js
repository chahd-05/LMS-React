const roleHomePaths = {
  learner: "/learner",
  trainer: "/trainer/courses",
  admin: "/admin/courses",
};

export const getHomePath = (role) => roleHomePaths[role] ?? "/login";
