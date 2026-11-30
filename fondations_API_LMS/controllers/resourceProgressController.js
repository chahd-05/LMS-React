
const ResourceProgress = require("../models/ResourceProgress");
const Resource = require("../models/Resource");
const Module = require("../models/Module");
const {
    assertLearnerModuleAccessible,
} = require("../services/courseModuleProgressionService");

const getModuleResourceProgress = async (req, res, next) => {
    try {
        const module = await Module.findById(req.params.id);
        if (!module) {
            return res.status(404).json({
                status: 404,
                message: "Module not found",
            });
        }

        await assertLearnerModuleAccessible(module, req.user.id);
        const resources = await Resource.find({ module: module._id })
            .sort({ order: 1 })
            .select("_id");
        const progress = resources.length
            ? await ResourceProgress.find({
                learner: req.user.id,
                resource: { $in: resources.map((resource) => resource._id) },
            }).select("resource consulted consultedAt")
            : [];
        const progressByResource = new Map(
            progress.map((item) => [item.resource.toString(), item]),
        );

        return res.status(200).json({
            moduleId: module._id,
            count: resources.length,
            data: resources.map((resource) => {
                const item = progressByResource.get(resource._id.toString());
                return {
                    resourceId: resource._id,
                    consulted: item?.consulted === true,
                    consultedAt: item?.consultedAt || null,
                };
            }),
        });
    } catch (error) {
        next(error);
    }
};

const markResourceAsConsulted = async (req, res, next) => {
    try {
        const { resourceId } = req.params;
        const learnerId = req.user.id;

        // verifier que la ressource existe
        const resource = await Resource.findById(resourceId);

        if (!resource) {
            return res.status(404).json({
                status: 404,
                message: "Ressource introuvable"
            });
        }

        // recupérer le module associé à la ressource
        const module = await Module.findById(resource.module);

        if (!module) {
            return res.status(404).json({
                status: 404,
                message: "Module introuvable"
            });
        }

        await assertLearnerModuleAccessible(module, learnerId);

        // verifier si la ressource est déjà consultée
        const existingProgress = await ResourceProgress.findOne({
            learner: learnerId,
            resource: resourceId
        });

        if (existingProgress) {
            return res.status(200).json({
                message: "Ressource déjà consultée",
                data: existingProgress
            });
        }

        // enregistrer la consultation
        const progress = await ResourceProgress.create({
            learner: learnerId,
            resource: resourceId,
            consulted: true,
            consultedAt: new Date()
        });

        return res.status(201).json({
            message: "Ressource marquée comme consultée",
            data: progress
        });

    } catch (error) {
        next(error);
    }
};

module.exports = {
    getModuleResourceProgress,
    markResourceAsConsulted
};
