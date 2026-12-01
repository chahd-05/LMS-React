const bcrypt = require("bcrypt");
const request = require("supertest");
const app = require("../app");
const User = require("../models/User");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const {
  useTestAccounts,
  domain,
  trainerEmail,
} = require("./helpers/accounts");

describe("Trainer course learners", () => {
  useTestAccounts();

  let trainer;
  let trainerToken;
  let learnerToken;

  beforeEach(async () => {
    trainer = await User.findOne({ email: trainerEmail });
    const trainerLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: trainerEmail, password: "Password123" });
    trainerToken = trainerLogin.body.data.token;

    const learnerLogin = await request(app)
      .post("/api/auth/login")
      .send({
        email: `learner@${domain}`,
        password: "Password123",
      });
    learnerToken = learnerLogin.body.data.token;
  });

  const createCourse = (owner, title) =>
    Course.create({
      trainer: owner._id,
      title,
      description: "Course for trainer learner tests",
      level: "beginner",
      category: "Testing",
      estimatedDuration: 30,
      status: "published",
    });

  const createLearner = async (name, email) =>
    User.create({
      name,
      email,
      password: await bcrypt.hash("Password123", 10),
      role: "learner",
    });

  test("returns only enrolled learners and exposes safe fields with stored progress", async () => {
    const course = await createCourse(trainer, "Learner Progress Course");
    const learnerOne = await User.findOne({ email: `learner@${domain}` });
    const learnerTwo = await createLearner("Progress Learner", `progress@${domain}`);
    const unrelatedLearner = await createLearner(
      "Other Course Learner",
      `unrelated@${domain}`,
    );
    const otherCourse = await createCourse(trainer, "Other Course");

    await Enrollment.create([
      {
        course: course._id,
        learner: learnerOne._id,
        status: "active",
        progress: 25,
      },
      {
        course: course._id,
        learner: learnerTwo._id,
        status: "completed",
        progress: 100,
      },
      {
        course: otherCourse._id,
        learner: unrelatedLearner._id,
        status: "active",
        progress: 50,
      },
    ]);

    const response = await request(app)
      .get(`/api/trainer/courses/${course._id}/learners`)
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(
      response.body.data.map(({ learner, status, progress }) => ({
        name: learner.name,
        email: learner.email,
        status,
        progress,
      })),
    ).toEqual(
      expect.arrayContaining([
        {
          name: learnerOne.name,
          email: learnerOne.email,
          status: "active",
          progress: 25,
        },
        {
          name: learnerTwo.name,
          email: learnerTwo.email,
          status: "completed",
          progress: 100,
        },
      ]),
    );
    for (const enrollment of response.body.data) {
      expect(enrollment.learner).not.toHaveProperty("password");
      expect(enrollment.learner).not.toHaveProperty("role");
      expect(enrollment.learner).not.toHaveProperty("status");
    }
    expect(JSON.stringify(response.body)).not.toContain(unrelatedLearner.email);
  });

  test("returns an empty list for a course with no enrolled learners", async () => {
    const course = await createCourse(trainer, "Empty Learner Course");

    const response = await request(app)
      .get(`/api/trainer/courses/${course._id}/learners`)
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  test("rejects a trainer who does not own the course", async () => {
    const course = await createCourse(trainer, "Private Learner Course");
    const otherTrainer = await User.create({
      name: "Other Trainer",
      email: `other-trainer@${domain}`,
      password: await bcrypt.hash("Password123", 10),
      role: "trainer",
    });
    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: otherTrainer.email, password: "Password123" });

    const response = await request(app)
      .get(`/api/trainer/courses/${course._id}/learners`)
      .set("Authorization", `Bearer ${login.body.data.token}`);

    expect(response.statusCode).toBe(404);
    expect(response.body.message).toBe("Cours introuvable ou non autorisé");
  });

  test("requires trainer authorization", async () => {
    const course = await createCourse(trainer, "Role Protected Course");

    const response = await request(app)
      .get(`/api/trainer/courses/${course._id}/learners`)
      .set("Authorization", `Bearer ${learnerToken}`);

    expect(response.statusCode).toBe(403);
  });
});
