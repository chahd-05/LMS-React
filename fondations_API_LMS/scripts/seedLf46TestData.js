const { randomBytes, randomUUID } = require("crypto");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const bcrypt = require("bcrypt");
const mongoose = require("mongoose");

const User = require("../models/User");
const Course = require("../models/Course");
const Module = require("../models/Module");
const Resource = require("../models/Resource");
const Enrollment = require("../models/Enrollment");
const ModuleProgress = require("../models/ModuleProgress");
const ResourceProgress = require("../models/ResourceProgress");
const Quiz = require("../models/Quiz");

const DATABASE_NAME = "lms_test";
const manifestDirectory = path.join(os.tmpdir(), "lms-react-lf46-testdata");

const manifestPathFor = (runId) => {
  if (!/^[\da-f-]{36}$/i.test(runId)) {
    throw new Error("Run ID must be the UUID printed by the seed command.");
  }
  return path.join(manifestDirectory, `${runId}.json`);
};

const requireObjectId = (value, label) => {
  if (!mongoose.Types.ObjectId.isValid(value)) {
    throw new Error(`Invalid ${label} in seed manifest.`);
  }
  return new mongoose.Types.ObjectId(value);
};

const connectToTestDatabase = async () => {
  const uri = process.env.MONGO_TEST_URI;
  if (!uri) {
    throw new Error("Set MONGO_TEST_URI to a MongoDB URI ending in /lms_test.");
  }

  let target;
  try {
    target = new URL(uri);
  } catch {
    throw new Error("MONGO_TEST_URI is not a valid MongoDB URI.");
  }

  if (
    !["mongodb:", "mongodb+srv:"].includes(target.protocol) ||
    decodeURIComponent(target.pathname.replace(/^\/+/, "")) !== DATABASE_NAME
  ) {
    throw new Error("Refusing to connect: MONGO_TEST_URI must target lms_test exactly.");
  }

  await mongoose.connect(uri, {
    dbName: DATABASE_NAME,
    serverSelectionTimeoutMS: 10000,
  });

  if (mongoose.connection.name !== DATABASE_NAME) {
    await mongoose.disconnect();
    throw new Error("Refusing to write: connected database is not lms_test.");
  }
}

const removePartiallyCreatedRecords = async (created) => {
  const ids = (records) => records.map((record) => record._id);
  const learnerIds = ids(created.learners);
  const trainerIds = ids(created.trainers);
  const courseIds = ids(created.courses);
  const moduleIds = ids(created.modules);
  const resourceIds = ids(created.resources);

  if (learnerIds.length && resourceIds.length) {
    await ResourceProgress.deleteMany({
      learner: { $in: learnerIds },
      resource: { $in: resourceIds },
    });
  }
  if (learnerIds.length && moduleIds.length) {
    await ModuleProgress.deleteMany({
      learner: { $in: learnerIds },
      module: { $in: moduleIds },
    });
  }
  if (learnerIds.length && courseIds.length) {
    await Enrollment.deleteMany({
      learner: { $in: learnerIds },
      course: { $in: courseIds },
    });
  }
  if (resourceIds.length) await Resource.deleteMany({ _id: { $in: resourceIds } });
  if (moduleIds.length) await Module.deleteMany({ _id: { $in: moduleIds } });
  if (courseIds.length) await Course.deleteMany({ _id: { $in: courseIds } });
  if (learnerIds.length) await User.deleteMany({ _id: { $in: learnerIds } });
  if (trainerIds.length) await User.deleteMany({ _id: { $in: trainerIds } });
};

const createSeedData = async () => {
  const runId = randomUUID();
  const learnerEmail = `lf46-learner-${runId}@example.test`;
  const trainerEmail = `lf46-trainer-${runId}@example.test`;
  const password = `${randomBytes(12).toString("base64url")}LF46!`;
  const created = {
    learners: [],
    trainers: [],
    courses: [],
    modules: [],
    resources: [],
  };
  let manifestPath;

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const learner = await User.create({
      name: "LF46 Test Learner",
      email: learnerEmail,
      password: passwordHash,
      role: "learner",
      status: "active",
    });
    created.learners.push(learner);

    const trainer = await User.create({
      name: "LF46 Test Trainer",
      email: trainerEmail,
      password: passwordHash,
      role: "trainer",
      status: "active",
    });
    created.trainers.push(trainer);

    const courseTitle = `LF-46 Test Course ${runId}`;
    const course = await Course.create({
      trainer: trainer._id,
      title: courseTitle,
      description: "Isolated course for verifying sequential learning progression.",
      objectives: ["Consult resources", "Complete modules in order"],
      level: "beginner",
      category: "Testing",
      estimatedDuration: 60,
      status: "published",
      publishedAt: new Date(),
    });
    created.courses.push(course);

    const moduleSpecs = [
      {
        title: "Module 1 - First steps",
        description: "Consult both resources before completing this module.",
        order: 1,
      },
      {
        title: "Module 2 - Next steps",
        description: "This module starts locked until module 1 is completed.",
        order: 2,
      },
    ];
    const modules = [];
    for (const spec of moduleSpecs) {
      const module = await Module.create({
        course: course._id,
        ...spec,
        estimatedDuration: 30,
        status: "published",
      });
      modules.push(module);
      created.modules.push(module);
    }

    const resourceSpecs = [
      {
        module: modules[0]._id,
        type: "link",
        url: "https://example.com/lf46/module-1/reading",
        order: 1,
      },
      {
        module: modules[0]._id,
        type: "video",
        url: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
        order: 2,
      },
      {
        module: modules[1]._id,
        type: "link",
        url: "https://example.com/lf46/module-2/reading",
        order: 1,
      },
    ];
    const resources = [];
    for (const spec of resourceSpecs) {
      const resource = await Resource.create(spec);
      resources.push(resource);
      created.resources.push(resource);
    }

    await Enrollment.create({
      learner: learner._id,
      course: course._id,
      status: "active",
      progress: 0,
    });

    const manifest = {
      version: 1,
      runId,
      learner: { id: learner.id, email: learner.email },
      trainer: { id: trainer.id, email: trainer.email },
      course: { id: course.id, title: course.title },
      modules: modules.map((module) => ({
        id: module.id,
        title: module.title,
        order: module.order,
      })),
      resources: resources.map((resource) => ({
        id: resource.id,
        moduleId: resource.module.toString(),
        type: resource.type,
        url: resource.url,
        order: resource.order,
      })),
    };

    await fs.mkdir(manifestDirectory, { recursive: true });
    manifestPath = manifestPathFor(runId);
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), {
      encoding: "utf8",
      flag: "wx",
    });

    console.log(JSON.stringify({
      result: "created",
      database: mongoose.connection.name,
      runId,
      learner: { id: learner.id, email: learner.email, password, role: learner.role },
      trainer: { id: trainer.id, email: trainer.email, password, role: trainer.role },
      course: { id: course.id, title: course.title, status: course.status },
      modules: manifest.modules.map((module, index) => ({
        ...module,
        initialAccess: index === 0 ? "accessible" : "locked",
      })),
      resources: manifest.resources,
      progressRecordsCreated: 0,
      quizRecordsCreated: 0,
    }, null, 2));
  } catch (error) {
    try {
      await removePartiallyCreatedRecords(created);
      if (manifestPath) await fs.rm(manifestPath, { force: true });
    } catch (cleanupError) {
      console.error("Partial seed cleanup failed:", cleanupError.message);
    }
    throw error;
  }
};

const readAndValidateManifest = async (runId) => {
  const manifestPath = manifestPathFor(runId);
  const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  if (
    manifest.version !== 1 ||
    manifest.runId !== runId ||
    manifest.modules?.length !== 2 ||
    manifest.resources?.length !== 3
  ) {
    throw new Error("Seed manifest is invalid or does not belong to this seed script.");
  }

  return { manifest, manifestPath };
};

const cleanupSeedData = async (runId) => {
  const { manifest, manifestPath } = await readAndValidateManifest(runId);
  const learnerId = requireObjectId(manifest.learner.id, "learner ID");
  const trainerId = requireObjectId(manifest.trainer.id, "trainer ID");
  const courseId = requireObjectId(manifest.course.id, "course ID");
  const moduleIds = manifest.modules.map((module) =>
    requireObjectId(module.id, "module ID"),
  );
  const resourceIds = manifest.resources.map((resource) =>
    requireObjectId(resource.id, "resource ID"),
  );

  const learner = await User.findOne({
    _id: learnerId,
    email: manifest.learner.email,
    role: "learner",
  });
  const trainer = await User.findOne({
    _id: trainerId,
    email: manifest.trainer.email,
    role: "trainer",
  });
  const course = await Course.findOne({
    _id: courseId,
    trainer: trainerId,
    title: manifest.course.title,
  });
  if (!learner || !trainer || !course) {
    throw new Error("Refusing cleanup: seeded learner, trainer, or course identity changed.");
  }

  const [modules, resources, extraModules, extraResources, otherEnrollments,
    otherResourceProgress, otherModuleProgress, quizzes, otherLearnerData,
    otherTrainerCourses] = await Promise.all([
    Module.find({ _id: { $in: moduleIds } }).select("_id course"),
    Resource.find({ _id: { $in: resourceIds } }).select("_id module"),
    Module.find({ course: courseId, _id: { $nin: moduleIds } }).select("_id").limit(1),
    Resource.find({ module: { $in: moduleIds }, _id: { $nin: resourceIds } })
      .select("_id").limit(1),
    Enrollment.find({ course: courseId, learner: { $ne: learnerId } })
      .select("_id").limit(1),
    ResourceProgress.find({ resource: { $in: resourceIds }, learner: { $ne: learnerId } })
      .select("_id").limit(1),
    ModuleProgress.find({ module: { $in: moduleIds }, learner: { $ne: learnerId } })
      .select("_id").limit(1),
    Quiz.find({ moduleId: { $in: moduleIds } }).select("_id").limit(1),
    Promise.all([
      Enrollment.find({ learner: learnerId, course: { $ne: courseId } }).select("_id").limit(1),
      ResourceProgress.find({ learner: learnerId, resource: { $nin: resourceIds } }).select("_id").limit(1),
      ModuleProgress.find({ learner: learnerId, module: { $nin: moduleIds } }).select("_id").limit(1),
    ]),
    Course.find({ trainer: trainerId, _id: { $ne: courseId } }).select("_id").limit(1),
  ]);
  if (
    modules.length !== moduleIds.length ||
    modules.some((module) => module.course.toString() !== courseId.toString()) ||
    resources.length !== resourceIds.length ||
    resources.some((resource) =>
      !moduleIds.some((moduleId) => moduleId.toString() === resource.module.toString()),
    ) ||
    extraModules.length ||
    extraResources.length ||
    otherEnrollments.length ||
    otherResourceProgress.length ||
    otherModuleProgress.length ||
    quizzes.length ||
    otherLearnerData.some((records) => records.length) ||
    otherTrainerCourses.length
  ) {
    throw new Error(
      "Refusing cleanup: related records were added or changed. Review the seeded IDs before removing anything.",
    );
  }

  await ResourceProgress.deleteMany({
    learner: learnerId,
    resource: { $in: resourceIds },
  });
  await ModuleProgress.deleteMany({
    learner: learnerId,
    module: { $in: moduleIds },
  });
  await Enrollment.deleteMany({ learner: learnerId, course: courseId });
  await Resource.deleteMany({ _id: { $in: resourceIds }, module: { $in: moduleIds } });
  await Module.deleteMany({ _id: { $in: moduleIds }, course: courseId });
  await Course.deleteOne({ _id: courseId, trainer: trainerId, title: manifest.course.title });
  await User.deleteOne({ _id: learnerId, email: manifest.learner.email, role: "learner" });
  await User.deleteOne({ _id: trainerId, email: manifest.trainer.email, role: "trainer" });
  await fs.rm(manifestPath);

  console.log(JSON.stringify({
    result: "cleaned",
    database: mongoose.connection.name,
    runId,
    removed: {
      learnerId: learner.id,
      trainerId: trainer.id,
      courseId: course.id,
      moduleIds: moduleIds.map(String),
      resourceIds: resourceIds.map(String),
      relatedEnrollmentAndLearnerProgress: true,
    },
  }, null, 2));
};

const main = async () => {
  const [command, runId] = process.argv.slice(2);
  if (!["seed", "cleanup"].includes(command)) {
    throw new Error("Usage: node scripts/seedLf46TestData.js <seed|cleanup> [runId]");
  }
  if (command === "cleanup" && !runId) {
    throw new Error("Provide the run ID printed by the seed command.");
  }

  await connectToTestDatabase();
  try {
    if (command === "seed") {
      await createSeedData();
    } else {
      await cleanupSeedData(runId);
    }
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
