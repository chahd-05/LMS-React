const Module = require("../models/Module");
const ModuleProgress = require("../models/ModuleProgress");
const Resource = require("../models/Resource");
const ResourceProgress = require("../models/ResourceProgress");
const Quiz = require("../models/Quiz")
const QuizAttempt = require("../models/QuizAttempt")
const {
    assertLearnerModuleAccessible,
} = require("../services/courseModuleProgressionService");

const completeModule = async (req, res, next) => {
    try {
        const module = await Module.findById(req.params.moduleId);

        

        if (!module) {
            return res.status(404).json({
                status: 404,
                message: "Module introuvable"
            });
        }

        await assertLearnerModuleAccessible(module, req.user.id);


        const resources = await Resource.find({
            module: module._id
        });

        const consultedResources = await ResourceProgress.countDocuments({
            learner: req.user.id,
            resource: { $in: resources.map(resource => resource._id) },
            consulted: true
        });

        if (consultedResources !== resources.length) {
            return res.status(400).json({
                status: 400,
                message: "Vous devez consulter toutes les ressources avant de terminer ce module"
            });
        }

        const requireQuiz = await Quiz.findOne({
            moduleId: module._id,
            isActive: true,
            isRequired: true
        })

        if(requireQuiz) {
            const passAttempt = await QuizAttempt.exists({
                learner: req.user.id,
                quiz: requireQuiz._id,
                passed: true
            })

            if(!passAttempt) {
                return res.status(400).json({
                    status: 400,
                    message: "You must pass the mandatory quiz before completing this module."
                })
            }
        }

        const progress = await ModuleProgress.findOneAndUpdate(
            {
                learner: req.user.id,
                module: module._id
            },
            {
                status: "completed",
                completedAt: new Date()
            },
            {
                new: true,
                upsert: true,
                runValidators: true,
                setDefaultsOnInsert: true
            }
        );

        return res.status(200).json({
            message: "Module terminé avec succès",
            data: progress
        });



    } catch (error) {
        next(error);
    }
};

module.exports = {
    completeModule
};