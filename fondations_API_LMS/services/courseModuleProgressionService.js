const Enrollment = require("../models/Enrollment");
const Module = require("../models/Module");
const ModuleProgress = require("../models/ModuleProgress");

const createAccessError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getCourseModuleProgression = async (courseId, learnerId) => {
  const modules = await Module.find({
    course: courseId,
    status: "published",
  }).sort({ order: 1 });

  const completedProgress = modules.length
    ? await ModuleProgress.find({
        learner: learnerId,
        module: { $in: modules.map((module) => module._id) },
        status: "completed",
      }).select("module")
    : [];
  const completedModuleIds = new Set(
    completedProgress.map((progress) => progress.module.toString()),
  );
  const currentIndex = modules.findIndex(
    (module) => !completedModuleIds.has(module._id.toString()),
  );

  return {
    modules,
    completedModuleIds,
    currentIndex,
  };
};

const assertLearnerModuleAccessible = async (module, learnerId) => {
  const enrollment = await Enrollment.findOne({
    learner: learnerId,
    course: module.course,
    status: "active",
  });

  if (!enrollment) {
    throw createAccessError(403, "An active enrollment is required.");
  }

  if (module.status !== "published") {
    throw createAccessError(403, "This module is not published.");
  }

  const progression = await getCourseModuleProgression(
    module.course,
    learnerId,
  );
  const moduleIndex = progression.modules.findIndex(
    (courseModule) => courseModule._id.toString() === module._id.toString(),
  );
  const isCompleted = progression.completedModuleIds.has(
    module._id.toString(),
  );

  if (
    moduleIndex < 0 ||
    (!isCompleted && moduleIndex !== progression.currentIndex)
  ) {
    throw createAccessError(
      403,
      "This module is locked until earlier modules are completed.",
    );
  }

  return { enrollment, progression, isCompleted };
};

module.exports = {
  assertLearnerModuleAccessible,
  getCourseModuleProgression,
};
