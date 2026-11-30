const bcrypt = require("bcrypt");
const request = require("supertest");
const { randomUUID } = require("crypto");
const mongoose = require("mongoose");

const app = require("../app");
const User = require("../models/User");
const Course = require("../models/Course");

describe("Trainer course management", () => {
  const domain = `${randomUUID()}.example.test`;
  const password = "Password123";
  const trainerEmail = `trainer@${domain}`;
  const otherTrainerEmail = `other-trainer@${domain}`;
  const learnerEmail = `learner@${domain}`;
  let trainer;
  let trainerToken;
  let learnerToken;

  beforeEach(async () => {
    const hashedPassword = await bcrypt.hash(password, 10);
    trainer = await User.create({
      name: "Course Trainer",
      email: trainerEmail,
      password: hashedPassword,
      role: "trainer",
    });
    await User.create({
      name: "Course Learner",
      email: learnerEmail,
      password: hashedPassword,
      role: "learner",
    });

    const trainerLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: trainerEmail, password });
    trainerToken = trainerLogin.body.data.token;

    const learnerLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: learnerEmail, password });
    learnerToken = learnerLogin.body.data.token;
  });

  afterEach(async () => {
    if (trainer) {
      await Course.deleteMany({ trainer: trainer._id });
    }
    await User.deleteMany({
      email: { $in: [trainerEmail, otherTrainerEmail, learnerEmail] },
    });
  });

  const coursePayload = (title = "Test Course") => ({
    title,
    description: "Course description",
    objectives: ["Learn the basics"],
    level: "beginner",
    category: "Development",
    estimatedDuration: 60,
  });

  test("allows a trainer to create a course", async () => {
    const response = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${trainerToken}`)
      .send(coursePayload());

    expect(response.statusCode).toBe(201);
    expect(response.body.data.status).toBe("draft");
  });

  test("lists and mutates only courses owned by the authenticated trainer", async () => {
    const course = await Course.create({
      ...coursePayload("Owned Course"),
      trainer: trainer._id,
    });
    const otherTrainer = await User.create({
      name: "Other Course Trainer",
      email: otherTrainerEmail,
      password: await bcrypt.hash(password, 10),
      role: "trainer",
    });
    const otherTrainerLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: otherTrainerEmail, password });
    const otherTrainerToken = otherTrainerLogin.body.data.token;

    const ownerList = await request(app)
      .get("/api/trainer/courses")
      .set("Authorization", `Bearer ${trainerToken}`);
    const otherTrainerList = await request(app)
      .get("/api/trainer/courses")
      .set("Authorization", `Bearer ${otherTrainerToken}`);
    const otherTrainerUpdate = await request(app)
      .put(`/api/courses/${course._id}`)
      .set("Authorization", `Bearer ${otherTrainerToken}`)
      .send(coursePayload("Unauthorized update"));
    const otherTrainerStatusChange = await request(app)
      .patch(`/api/courses/${course._id}/published`)
      .set("Authorization", `Bearer ${otherTrainerToken}`);

    expect(ownerList.statusCode).toBe(200);
    expect(ownerList.body.data.map((item) => item._id)).toContain(
      course._id.toString(),
    );
    expect(otherTrainerList.statusCode).toBe(200);
    expect(otherTrainerList.body.data).toHaveLength(0);
    expect(otherTrainerUpdate.statusCode).toBe(403);
    expect(otherTrainerStatusChange.statusCode).toBe(403);
    expect(await Course.findById(course._id).select("title status")).toMatchObject({
      title: "Owned Course",
      status: "draft",
    });

    await User.deleteOne({ _id: otherTrainer._id });
  });

  test("rejects invalid course creation data", async () => {
    const response = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${trainerToken}`)
      .send({ title: "", level: "invalid" });

    expect(response.statusCode).toBe(400);
  });

  test("requires estimatedDuration when creating a course", async () => {
    const courseWithoutDuration = coursePayload();
    delete courseWithoutDuration.estimatedDuration;

    const response = await request(app)
      .post("/api/courses")
      .set("Authorization", `Bearer ${trainerToken}`)
      .send(courseWithoutDuration);

    expect(response.statusCode).toBe(400);
    expect(response.body.errors).toContainEqual(
      expect.objectContaining({ field: "estimatedDuration" })
    );
  });

  test("requires estimatedDuration when updating a course", async () => {
    const course = await Course.create({
      ...coursePayload("Missing Duration Update"),
      trainer: trainer._id,
    });
    const courseWithoutDuration = coursePayload("Updated Course");
    delete courseWithoutDuration.estimatedDuration;

    const response = await request(app)
      .put(`/api/courses/${course._id}`)
      .set("Authorization", `Bearer ${trainerToken}`)
      .send(courseWithoutDuration);

    expect(response.statusCode).toBe(400);
    expect(response.body.errors).toContainEqual(
      expect.objectContaining({ field: "estimatedDuration" })
    );
  });

  test("allows a trainer to update and archive their course", async () => {
    const course = await Course.create({
      ...coursePayload("Update Me"),
      trainer: trainer._id,
    });

    const updateResponse = await request(app)
      .put(`/api/courses/${course._id}`)
      .set("Authorization", `Bearer ${trainerToken}`)
      .send(coursePayload("Updated Course"));

    expect(updateResponse.statusCode).toBe(200);
    expect(updateResponse.body.data.title).toBe("Updated Course");

    const archiveResponse = await request(app)
      .patch(`/api/courses/${course._id}/archived`)
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(archiveResponse.statusCode).toBe(200);
    expect(archiveResponse.body.data.status).toBe("archived");
  });

  test("allows a trainer to publish, unpublish and archive a course", async () => {
    const course = await Course.create({
      ...coursePayload("Status Workflow"),
      trainer: trainer._id,
    });

    const expectRefreshedStatus = async (expectedStatus) => {
      const refreshResponse = await request(app)
        .get("/api/trainer/courses")
        .set("Authorization", `Bearer ${trainerToken}`);

      expect(refreshResponse.statusCode).toBe(200);
      const refreshedCourse = refreshResponse.body.data.find(
        candidate => candidate._id === course._id.toString()
      );
      expect(refreshedCourse?.status).toBe(expectedStatus);
    };

    const publishResponse = await request(app)
      .patch(`/api/courses/${course._id}/published`)
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(publishResponse.statusCode).toBe(200);
    expect(publishResponse.body.data.status).toBe("published");
    expect(publishResponse.body.data.estimatedDuration).toBe(60);
    await expectRefreshedStatus("published");

    const unpublishResponse = await request(app)
      .patch(`/api/courses/${course._id}/draft`)
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(unpublishResponse.statusCode).toBe(200);
    expect(unpublishResponse.body.data.status).toBe("draft");
    expect(unpublishResponse.body.data.estimatedDuration).toBe(60);
    await expectRefreshedStatus("draft");

    const archiveResponse = await request(app)
      .patch(`/api/courses/${course._id}/archived`)
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(archiveResponse.statusCode).toBe(200);
    expect(archiveResponse.body.data.status).toBe("archived");
    expect(archiveResponse.body.data.estimatedDuration).toBe(60);
    await expectRefreshedStatus("archived");

    const archivedPublicCourses = await request(app).get("/api/courses");
    expect(
      archivedPublicCourses.body.data.some(
        candidate => candidate._id === course._id.toString()
      )
    ).toBe(false);

    const restoreResponse = await request(app)
      .patch(`/api/courses/${course._id}/draft`)
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(restoreResponse.statusCode).toBe(200);
    expect(restoreResponse.body.data.status).toBe("draft");
    expect(restoreResponse.body.data.estimatedDuration).toBe(60);
    await expectRefreshedStatus("draft");

    const republishResponse = await request(app)
      .patch(`/api/courses/${course._id}/published`)
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(republishResponse.statusCode).toBe(200);
    expect(republishResponse.body.data.status).toBe("published");
    expect(republishResponse.body.data.estimatedDuration).toBe(60);
    await expectRefreshedStatus("published");

    const publishedPublicCourses = await request(app).get("/api/courses");
    expect(
      publishedPublicCourses.body.data.some(
        candidate => candidate._id === course._id.toString()
      )
    ).toBe(true);
  });

  test("changes status when a legacy course lacks estimatedDuration", async () => {
    const courseId = new mongoose.Types.ObjectId();
    await Course.collection.insertOne({
      _id: courseId,
      trainer: trainer._id,
      title: "Legacy Course",
      description: "Course missing estimated duration",
      objectives: [],
      level: "beginner",
      category: "Development",
      status: "draft",
      publishedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    for (const status of ["published", "draft", "archived"]) {
      const response = await request(app)
        .patch(`/api/courses/${courseId}/${status}`)
        .set("Authorization", `Bearer ${trainerToken}`);

      expect(response.statusCode).toBe(200);
      expect(response.body.data.status).toBe(status);
      expect(response.body.data.estimatedDuration).toBeUndefined();
    }

    const storedCourse = await Course.collection.findOne({ _id: courseId });
    expect(storedCourse.status).toBe("archived");
    expect(storedCourse).not.toHaveProperty("estimatedDuration");
  });

  test("rejects unauthorized course mutations", async () => {
    const course = await Course.create({
      ...coursePayload("Private Course"),
      trainer: trainer._id,
    });

    const updateResponse = await request(app)
      .put(`/api/courses/${course._id}`)
      .set("Authorization", `Bearer ${learnerToken}`)
      .send(coursePayload("Unauthorized"));

    expect(updateResponse.statusCode).toBe(403);

    const archiveResponse = await request(app)
      .patch(`/api/courses/${course._id}/archived`)
      .set("Authorization", `Bearer ${learnerToken}`);

    expect(archiveResponse.statusCode).toBe(403);
  });

  test("rejects an invalid course status", async () => {
    const course = await Course.create({
      ...coursePayload("Status Course"),
      trainer: trainer._id,
    });

    const response = await request(app)
      .patch(`/api/courses/${course._id}/invalid`)
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(response.statusCode).toBe(400);
  });
});
