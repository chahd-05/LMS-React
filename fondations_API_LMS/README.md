# LMS API

A REST API for a learning management system. Trainers manage courses, modules and resources; learners enroll, consult resources, complete modules and track progress.

Built with Node.js, Express, MongoDB/Mongoose, JWT, bcrypt, Zod and Multer. Swagger UI provides interactive documentation. Jest and Supertest cover authentication, roles, enrollment and progress.

## Local setup

Use Node.js 20 (the Dockerfile version), npm and MongoDB.

```powershell
npm ci
Copy-Item .env.example .env
```

If `.env` exists, keep it and update the needed values.

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port; defaults to `3000` |
| `MONGO_URI` | Application database, e.g. `mongodb://localhost:27018/lms` |
| `JWT_SECRET` | Your own long random signing secret |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `1h` |
| `MONGO_TEST_URI` | Test database connection; test setup selects `lms_test` |

```powershell
npm run dev
```

Use `npm start` without automatic restarts. API: <http://localhost:3000>. Swagger UI: <http://localhost:3000/api-docs>.

## Docker

Configure `.env`, then run:

```powershell
docker compose up -d --build
```

Compose exposes the API on `3000` and MongoDB on host port `27018`. The container API uses `mongodb://mongo:27017/lms`. For Compass or a locally running API connecting to this database, use `mongodb://localhost:27018/lms`.

MongoDB data persists in `mongo_data`. The API has no source bind mount; rebuild after source or Swagger edits:

```powershell
docker compose up -d --build --no-deps api
```

Uploads have no configured Docker volume and can be lost when the API container is recreated. Stop services with `docker compose down`.

## Authentication and learning workflow

1. Register at `POST /api/auth/register` with `name`, `email` and `password` (at least eight characters). Registration creates a learner.
2. Log in at `POST /api/auth/login` with email and password.
3. Paste the returned token into Swagger's **Authorize** dialog. Protected requests use `Authorization: Bearer <token>`.
4. List published courses, enroll, then list published modules and resources.
5. Mark resources consulted before completing their module. Complete published modules in their returned order; every earlier published module must be completed first.
6. Read course progress or resume information to calculate and save the enrollment percentage.

Trainer routes require an existing trainer account. There is no public role-promotion endpoint. The admin role exists but is not automatically allowed on trainer-only routes.

Progress gives each published module and each resource in those modules equal weight:

```text
percentage = (completed modules + consulted resources)
             / (published modules + their resources) * 100
```

The percentage is rounded to two decimals; an empty course has 0%. Reading progress or resume saves it and marks enrollment completed at 100%.

## Routes

Swagger describes request bodies, parameters, authentication and responses. Paths below include their full prefixes.

| Method | Path | Access / purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Public; create learner |
| POST | `/api/auth/login` | Public; obtain JWT |
| GET | `/api/auth/me` | Authenticated profile |
| GET | `/api/courses` | Public published catalogue; category, level, keyword and sortBy filters |
| GET | `/api/courses/:id` | Public course detail |
| POST | `/api/courses` | Trainer; create draft course |
| PUT, DELETE | `/api/courses/:id` | Owning trainer; update or delete |
| PATCH | `/api/courses/:id/:status` | Owning trainer; draft or published |
| GET | `/api/courses/:id/modules` | Active enrollment; published modules |
| POST | `/api/courses/:courseId/modules` | Trainer; create module |
| PUT, DELETE | `/api/courses/modules/:moduleId` | Trainer; update or delete module |
| PATCH | `/api/courses/modules/:moduleId/status/:status` | Owning trainer; module status |
| GET | `/api/trainer/courses/:courseId/modules` | Owning trainer; all modules, ordered |
| GET | `/api/modules/:id/resources` | Learner with active enrollment and module access; owning trainer or admin |
| GET | `/api/modules/:id/resources/progress` | Learner; own per-resource consultation status for an accessible module |
| GET | `/api/modules/:moduleId/resources/:resourceId/file` | Learner with module access; owning trainer or admin; uploaded PDF/image stream |
| POST | `/api/modules/:id/resources` | Owning trainer; create URL resource |
| PUT, DELETE | `/api/modules/:id/resources/:resourceId` | Owning trainer; update or delete resource |
| POST | `/api/modules/:id/resources/upload` | Owning trainer; PDF, JPEG or PNG up to 5 MiB |
| POST | `/api/courses/:courseId/enroll` | Authenticated; enroll in published course |
| GET | `/api/enrollments/me` | Authenticated; own enrollments |
| POST | `/api/modules/:resourceId/consult` | Learner with active enrollment; consult only accessible-module resources |
| POST | `/api/modules/:moduleId/complete` | Active enrollment; complete module |
| GET | `/api/courses/:courseId/progress` | Active or completed enrollment; calculate progress |
| GET | `/api/courses/:courseId/resume` | Active or completed enrollment; current and next module |
| GET | `/api/trainer/courses` | Trainer; own courses, optional status filter |
| GET | `/api/trainer/courses/:courseId/learners` | Owning trainer; active and completed enrollments |
| GET | `/api/trainer/courses/:courseId/learners/:learnerId/progress` | Owning trainer; learner progress |

`GET /` and `GET /api/modules/test` are public diagnostic endpoints returning messages, not database health checks.

## Current behavior to know

- Module and URL resource creation, update and deletion require the trainer to own the associated course. Module creation also verifies the course exists.
- Module status updates require a complete module body because the route uses the creation validator, although the controller only changes status from the URL.
- Course deletion is blocked when modules or enrollments exist. Resource deletion is blocked when learner progress exists. Module deletion has no dependency check or cascade cleanup.
- Learner resource listing, resource progress, consultation and completion require active enrollment. Learners can access completed modules and the first unfinished published module; later modules remain locked. Course progress and resume also accept completed enrollment.
- The error handler accepts both `error.statusCode` and `error.status`. Expected progress/resume/trainer failures preserve their declared 403 or 404 status; unexpected server errors use a generic message. See [the draft error contract](docs/error-contract.md).
- Uploaded resource files are stored under `uploads/`. API resource responses do not expose their filesystem paths; authenticated file streaming checks learner module access or trainer course ownership. The public course catalogue remains unchanged.
- Response shapes vary: most wrap results in `data`, enrollment creation uses `enrollment`, and listing your enrollments returns an array directly.

## Tests

Tests require MongoDB and `JWT_SECRET`. They create and remove records in `lms_test`; use a development database server.

With Compose MongoDB running, in PowerShell:

```powershell
$env:MONGO_TEST_URI = "mongodb://localhost:27018/lms_test"
npm test
```

For standard local MongoDB use port `27017`. Run only enrollment tests with:

```powershell
npm test -- tests/enrollment.test.js
```

## LF-46 isolated browser fixture

Use the dedicated fixture script for Learning Player verification. It reads only
`MONGO_TEST_URI`, requires the URI database path and connected database name to
be exactly `lms_test`, and does not use or fall back to `MONGO_URI`. It creates
tagged learner/trainer accounts, one published course, two ordered published
modules, three external link/video resources, and one active enrollment. It
does not create progress or quiz records, so module 1 is accessible and module
2 starts locked.

From this directory in PowerShell:

```powershell
$env:MONGO_TEST_URI = "mongodb://127.0.0.1:27017/lms_test"
node .\scripts\seedLf46TestData.js seed
```

The script prints both test accounts' login credentials, all IDs, and a run ID.
It stores a manifest without passwords under the operating system temp directory.
After testing, remove only that run's fixture and learner progress created while
testing with:

```powershell
node .\scripts\seedLf46TestData.js cleanup <runId>
```

Cleanup uses the exact manifest IDs, preserves extra modules/resources and
unrelated learner data, and refuses to proceed if related records have been
added or reassigned. Keep `MONGO_TEST_URI` pointed at `lms_test` for both
commands. Do not use the legacy `npm run seed` command for this fixture.

## Legacy seed script

`npm run seed` is not a required setup step. It deletes all courses, modules and resources in `MONGO_URI` before inserting samples. The samples currently omit the required course `trainer`, so insertion fails against the current schema. Update the script before using it; it also does not reset enrollment or progress records.

### Notification et jobs

La configuration des notifications et des tâches planifiées
est stockée dans MongoDB dans le document `NotificationConfig`
dont la clé est `global`.

Le driver email est configuré par `notifications.emailDriver`
avec les valeurs `log`, `sandbox` ou `smtp`.

Les tâches sont configurées individuellement avec `enabled`
et `frequency`. Le rappel des apprenants inactifs utilise
également `inactiveDays`.

## Project structure

```text
app.js          Express app, route mounting and Swagger UI
server.js       Database connection and HTTP server startup
config/         Database configuration
routes/         Endpoints, middleware ordering and Swagger comments
controllers/    Request handling and responses
services/       Progress, resume and trainer queries
models/         Mongoose documents and relationships
validators/     Zod request body schemas
middlewares/    Authentication, roles, enrollment, uploads and errors
docs/           Swagger setup, diagrams and workshop notes
tests/          Integration tests and helpers
seed/           Legacy sample-data script
uploads/        Local uploaded files
```

Keep Swagger comments beside their route when changing an endpoint. `docs/swagger.js` collects `@swagger` blocks from `routes/*.js`. Restart the local API or rebuild its Docker image to refresh Swagger UI.
