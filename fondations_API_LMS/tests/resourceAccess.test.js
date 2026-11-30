const { randomUUID } = require("crypto");
const { mkdir, unlink } = require("fs/promises");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const app = require("../app");
const Enrollment = require("../models/Enrollment");
const Resource = require("../models/Resource");
const ResourceProgress = require("../models/ResourceProgress");
const User = require("../models/User");
const {
  getUploadedResourcePath,
} = require("../utils/resourceFiles");
const { domain, useTestAccounts } = require("./helpers/accounts");
const { createLearningFixture } = require("./helpers/learning");

describe("Learner module resource access", () => {
  useTestAccounts();

  let fixture;
  let uploadedFilePath;

  beforeAll(async () => {
    await mkdir("uploads", { recursive: true });
  });

  beforeEach(async () => {
    fixture = await createLearningFixture();
    await Enrollment.create({
      learner: fixture.learner._id,
      course: fixture.course._id,
    });
  });

  afterEach(async () => {
    if (uploadedFilePath) {
      await unlink(uploadedFilePath).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
      uploadedFilePath = null;
    }
  });

  const learnerToken = (learnerId) =>
    jwt.sign({ role: "learner" }, process.env.JWT_SECRET, {
      subject: learnerId.toString(),
      expiresIn: "5m",
    });

  const trainerToken = () =>
    jwt.sign({ role: "trainer" }, process.env.JWT_SECRET, {
      subject: fixture.course.trainer.toString(),
      expiresIn: "5m",
    });

  const createAdditionalLearner = async () => {
    const learner = await User.create({
      name: "Other Test Learner",
      email: `other-${randomUUID()}@${domain}`,
      password: await bcrypt.hash("Password123", 10),
      role: "learner",
    });
    return { learner, token: learnerToken(learner._id) };
  };

  test("returns only the authenticated learner's progress for accessible module resources", async () => {
    const other = await createAdditionalLearner();
    await Enrollment.create({
      learner: other.learner._id,
      course: fixture.course._id,
    });
    await ResourceProgress.create({
      learner: other.learner._id,
      resource: fixture.resource._id,
      consulted: true,
      consultedAt: new Date(),
    });

    const ownResponse = await request(app)
      .get(
        `/api/modules/${fixture.modules[0].id}/resources/progress?learnerId=${other.learner.id}`,
      )
      .set("Authorization", `Bearer ${fixture.token}`);
    expect(ownResponse.statusCode).toBe(200);
    expect(ownResponse.body).toMatchObject({
      moduleId: fixture.modules[0].id,
      count: 1,
      data: [{
        resourceId: fixture.resource.id,
        consulted: false,
        consultedAt: null,
      }],
    });

    const otherResponse = await request(app)
      .get(`/api/modules/${fixture.modules[0].id}/resources/progress`)
      .set("Authorization", `Bearer ${other.token}`);
    expect(otherResponse.statusCode).toBe(200);
    expect(otherResponse.body.data[0]).toMatchObject({
      resourceId: fixture.resource.id,
      consulted: true,
    });

    const trainerResponse = await request(app)
      .get(`/api/modules/${fixture.modules[0].id}/resources/progress`)
      .set("Authorization", `Bearer ${trainerToken()}`);
    expect(trainerResponse.statusCode).toBe(403);
  });

  test("allows consultation in the current module and rejects a locked module", async () => {
    const lockedResource = await Resource.create({
      module: fixture.modules[1]._id,
      type: "link",
      url: "https://example.test/locked",
      order: 1,
    });

    const accessibleListing = await request(app)
      .get(`/api/modules/${fixture.modules[0].id}/resources`)
      .set("Authorization", `Bearer ${fixture.token}`);
    expect(accessibleListing.statusCode).toBe(200);
    expect(accessibleListing.body.data.map((resource) => resource._id)).toContain(
      fixture.resource.id,
    );

    const accessibleConsultation = await request(app)
      .post(`/api/modules/${fixture.resource.id}/consult`)
      .set("Authorization", `Bearer ${fixture.token}`);
    expect(accessibleConsultation.statusCode).toBe(201);

    const lockedListing = await request(app)
      .get(`/api/modules/${fixture.modules[1].id}/resources`)
      .set("Authorization", `Bearer ${fixture.token}`);
    expect(lockedListing.statusCode).toBe(403);

    const lockedProgress = await request(app)
      .get(`/api/modules/${fixture.modules[1].id}/resources/progress`)
      .set("Authorization", `Bearer ${fixture.token}`);
    expect(lockedProgress.statusCode).toBe(403);

    const lockedConsultation = await request(app)
      .post(`/api/modules/${lockedResource.id}/consult`)
      .set("Authorization", `Bearer ${fixture.token}`);
    expect(lockedConsultation.statusCode).toBe(403);
    expect(
      await ResourceProgress.countDocuments({
        learner: fixture.learner._id,
        resource: lockedResource._id,
      }),
    ).toBe(0);
  });

  test("requires authentication for learner resource listing", async () => {
    const response = await request(app).get(
      `/api/modules/${fixture.modules[0].id}/resources`,
    );
    expect(response.statusCode).toBe(401);
  });

  test("streams uploaded files only to authorized users without exposing their paths", async () => {
    const uploadResponse = await request(app)
      .post(`/api/modules/${fixture.modules[0].id}/resources/upload`)
      .set("Authorization", `Bearer ${trainerToken()}`)
      .field("order", "2")
      .attach("file", Buffer.from("%PDF-1.4\nTest document\n"), {
        filename: "lesson.pdf",
        contentType: "application/pdf",
      });

    expect(uploadResponse.statusCode).toBe(201);
    expect(uploadResponse.body.data).toMatchObject({
      url: null,
      fileAvailable: true,
      originalName: "lesson.pdf",
    });
    expect(JSON.stringify(uploadResponse.body)).not.toContain("uploads");

    const uploadedResourceId = uploadResponse.body.data._id;
    const storedResource = await Resource.findById(uploadedResourceId);
    uploadedFilePath = getUploadedResourcePath(storedResource.url);
    expect(uploadedFilePath).toBeTruthy();

    const listing = await request(app)
      .get(`/api/modules/${fixture.modules[0].id}/resources`)
      .set("Authorization", `Bearer ${fixture.token}`);
    const listedUpload = listing.body.data.find(
      (resource) => resource._id === uploadedResourceId,
    );
    expect(listedUpload).toMatchObject({ url: null, fileAvailable: true });
    expect(JSON.stringify(listing.body)).not.toContain("uploads");

    const fileResponse = await request(app)
      .get(
        `/api/modules/${fixture.modules[0].id}/resources/${uploadedResourceId}/file`,
      )
      .set("Authorization", `Bearer ${fixture.token}`);
    expect(fileResponse.statusCode).toBe(200);
    expect(fileResponse.headers["content-type"]).toMatch(/application\/pdf/);
    expect(fileResponse.headers["cache-control"]).toBe("private, no-store");
    expect(fileResponse.body.toString("utf8", 0, 5)).toBe("%PDF-");

    const trainerFileResponse = await request(app)
      .get(
        `/api/modules/${fixture.modules[0].id}/resources/${uploadedResourceId}/file`,
      )
      .set("Authorization", `Bearer ${trainerToken()}`);
    expect(trainerFileResponse.statusCode).toBe(200);

    const nonOwnerTrainerToken = jwt.sign(
      { role: "trainer" },
      process.env.JWT_SECRET,
      { subject: "000000000000000000000000", expiresIn: "5m" },
    );
    const nonOwnerFileResponse = await request(app)
      .get(
        `/api/modules/${fixture.modules[0].id}/resources/${uploadedResourceId}/file`,
      )
      .set("Authorization", `Bearer ${nonOwnerTrainerToken}`);
    expect(nonOwnerFileResponse.statusCode).toBe(403);

    const other = await createAdditionalLearner();
    const unauthorizedFileResponse = await request(app)
      .get(
        `/api/modules/${fixture.modules[0].id}/resources/${uploadedResourceId}/file`,
      )
      .set("Authorization", `Bearer ${other.token}`);
    expect(unauthorizedFileResponse.statusCode).toBe(403);

    const publicFileResponse = await request(app).get(
      `/uploads/${encodeURIComponent(storedResource.url.split(/[\\/]/).pop())}`,
    );
    expect(publicFileResponse.statusCode).toBe(404);
  });

  test("rejects resources whose file reference escapes the upload directory", async () => {
    const unsafeResource = await Resource.create({
      module: fixture.modules[0]._id,
      type: "document",
      url: "uploads/../private.pdf",
      order: 2,
    });

    const response = await request(app)
      .get(
        `/api/modules/${fixture.modules[0].id}/resources/${unsafeResource.id}/file`,
      )
      .set("Authorization", `Bearer ${fixture.token}`);
    expect(response.statusCode).toBe(404);
  });
});
