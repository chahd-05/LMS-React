
const Enrollment = require("../models/Enrollment");
const { calculateCourseProgress } = require("./courseProgressService");
const { getCourseModuleProgression } = require("./courseModuleProgressionService");

const getCourseResume = async (courseId, learnerId) => {
    // verifier l'inscription
    const enrollment = await Enrollment.findOne({
        course: courseId,
        learner: learnerId,
        status: { $in: ["active", "completed"] }
    });

    if (!enrollment) {
        const error = new Error("Vous n'êtes pas inscrit à ce cours");
        error.status = 403;
        throw error;
    }

    const { modules, currentIndex } = await getCourseModuleProgression(
        courseId,
        learnerId,
    );

    const currentModule =
        currentIndex === -1 ? null : modules[currentIndex];

    // identifier le module suivant
    const nextModule =
        currentIndex === -1
            ? null
            : modules[currentIndex + 1] || null;

    // calculer la progression globale
    const progress = await calculateCourseProgress(courseId, learnerId);

    return {
        courseId,
        currentModule,
        nextModule,
        courseCompleted: modules.length > 0 && currentModule === null,
        progress
    };
};

module.exports = { getCourseResume };
