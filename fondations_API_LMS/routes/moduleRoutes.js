const express = require("express");
const router = express.Router();

const authenticate = require("../middlewares/authenticate");
const { authorize } = require("../middlewares/authorize");
const { roles } = require("../consts/roles");

const {
    completeModule
} = require("../controllers/moduleProgressController");

/**
 * @swagger
 * /api/modules/{moduleId}/complete:
 *   post:
 *     summary: Complete a module
 *     description: >-
 *       Requires an active learner enrollment and an accessible module, all module resources
 *       consulted, and a passed attempt for an active mandatory quiz if one exists. Optional quizzes
 *       do not block completion. Modules must be completed in published order.
 *       Upserts completion progress. No request body required.
 *     tags:
 *       - Progress
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: moduleId
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB ObjectId.
 *     responses:
 *       '200':
 *         description: Returns message and module progress in data.
 *       '400':
 *         description: Invalid ID, resources remain unconsulted, or the active mandatory quiz has not been passed.
 *       '401':
 *         description: Missing, invalid, or expired Bearer token.
 *       '403':
 *         description: No active enrollment or the module is locked.
 *       '404':
 *         description: Module not found.
 *       '500':
 *         description: Internal server error.
 */
router.post(
    "/:moduleId/complete",
    authenticate,
    authorize(roles.LEARNER),
    completeModule
);

module.exports = router;
