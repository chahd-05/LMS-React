
const express = require("express");
const router = express.Router();

const {
    enrollInCourse,
    getMyEnrollments
} = require("../controllers/enrollmentController");

const {
    getCourseProgress
} = require("../controllers/courseProgressController");

const authenticate = require("../middlewares/authenticate");
const { authorize } = require("../middlewares/authorize");
const { roles } = require("../consts/roles");

/**
 * @swagger
 * /api/courses/{courseId}/enroll:
 *   post:
 *     summary: Enroll in a published course
 *     description: Authenticated learners may enroll; no request body is required.
 *     tags:
 *       - Enrollments
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: courseId
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB ObjectId.
 *     responses:
 *       '201':
 *         description: Returns message and the new enrollment in enrollment.
 *       '400':
 *         description: Invalid course ID or course is not published.
 *       '401':
 *         description: Missing, invalid, or expired Bearer token.
 *       '403':
 *         description: The authenticated account is not a learner.
 *       '404':
 *         description: Course not found.
 *       '409':
 *         description: An enrollment already exists for the learner/course pair.
 *       '500':
 *         description: Internal server error.
 */
router.post(
    "/courses/:courseId/enroll",
    authenticate,
    authorize(roles.LEARNER),
    enrollInCourse
);

/**
 * @swagger
 * /api/enrollments/me:
 *   get:
 *     summary: List my enrollments
 *     description: Returns all enrollments for the authenticated account with populated course documents.
 *     tags:
 *       - Enrollments
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: An array of enrollment documents, including their course.
 *       '401':
 *         description: Missing, invalid, or expired Bearer token.
 *       '500':
 *         description: Internal server error.
 */
router.get(
    "/enrollments/me",
    authenticate,
    getMyEnrollments
);

/**
 * @swagger
 * /api/courses/{courseId}/progress:
 *   get:
 *     summary: Calculate course progress
 *     description: >-
 *       Counts completed published modules and consulted resources equally. Saves the percentage to
 *       enrollment and marks it completed at 100 percent. Accepts active or completed enrollments.
 *       Missing active or completed enrollment returns 404.
 *     tags:
 *       - Progress
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: courseId
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB ObjectId.
 *     responses:
 *       '200':
 *         description: >-
 *           Returns message and data with courseId, learnerId, totalModules, completedModules,
 *           totalResources, consultedResources, percentage and enrollmentStatus.
 *       '400':
 *         description: Invalid course ID.
 *       '401':
 *         description: Missing, invalid, or expired Bearer token.
 *       '404':
 *         description: Active or completed enrollment not found.
 *       '500':
 *         description: Internal server error.
 */
router.get(
    "/courses/:courseId/progress",
    authenticate,
    getCourseProgress
);

module.exports = router;
