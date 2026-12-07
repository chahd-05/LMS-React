# EduLearn LMS — Frontend

React frontend for the EduLearn Learning Management System. The application supports three roles: Admin, Trainer and Learner.

## 1. Requirements

- Node.js and npm
- The EduLearn backend API running locally
- Git

## 2. Installation

From the repository root:

```bash
cd Front-end
npm install
```

Create your local environment file:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Update `.env` if your backend API uses a different URL.

## 3. Environment variables

| Variable | Description | Default |
| --- | --- | --- |
| `VITE_API_URL` | Base URL of the backend API | `http://localhost:3000/api` |

Example:

```env
VITE_API_URL=http://localhost:3000/api
```

Vite exposes variables prefixed with `VITE_` to frontend code. Never put passwords, JWT secrets or other private credentials in frontend environment variables.

Restart the Vite development server after changing `.env`.

## 4. Run the application

Start the development server:

```bash
npm run dev
```

Create a production build:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

Run ESLint:

```bash
npm run lint
```

Run all tests once:

```bash
npm run test:run
```

Start Vitest in watch mode:

```bash
npm run test
```

## 5. Architecture

The frontend uses three complementary tools for state management and API communication.

### Redux Toolkit — Client state

Redux Toolkit manages shared client-side state:

- Authentication token and current user
- Authentication loading and error state
- Shared UI notifications
- Sidebar visibility

Main files:

- `src/store/store.js`
- `src/features/auth/authSlice.js`
- `src/features/auth/authThunks.js`
- `src/features/auth/ui/uiSlice.js`
- `src/features/auth/ui/uiSelectors.js`

The Redux store is provided to React through `Provider` in `src/main.jsx`.

Form inputs, search fields and local filters remain component state. Server data is not duplicated in Redux.

### TanStack Query — Server state

TanStack Query manages data fetched from the backend:

- Queries and server responses
- Loading and error states
- Cache and background refetching
- Mutations and cache invalidation
- Prefetching and optimistic updates

Configuration:

- `src/lib/queryClient.js`
- `src/lib/queryKeys.js`

Default query configuration:

| Option | Value |
| --- | --- |
| `staleTime` | 5 minutes |
| `gcTime` | 10 minutes |
| `retry` | 1 |
| `refetchOnWindowFocus` | `false` |

Query keys are centralized to keep cache operations consistent.

### Axios — HTTP communication

`src/services/api.js` exports a shared Axios instance.

It centralizes:

- API base URL
- Request timeout
- JSON request headers
- JWT Authorization header from the stored session token
- API error message normalization

Feature-specific API functions are organized under `src/services/`.

### Application providers

`src/main.jsx` configures the application providers:

1. Redux `Provider`
2. TanStack Query `QueryClientProvider`
3. React Router `BrowserRouter`

React Query Devtools are available during development.

## 6. Authentication and access control

The application supports three roles:

| Role | Main area |
| --- | --- |
| Admin | `/admin` |
| Trainer | `/trainer` |
| Learner | `/learner` |

Authentication is handled through Redux Toolkit async thunks:

- `login`
- `restoreSession`

The session is restored by checking the stored token against the backend `/auth/me` endpoint.

`ProtectedView` checks the authenticated user's role before rendering protected routes. Unauthorized users are redirected or shown an access-denied page.

When a session ends, the application clears authentication credentials and removes selected private query data.

## 7. Main application routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/login` | Public | Sign in |
| `/courses` | Public | Browse published courses |
| `/courses/:courseId` | Public | Course details |
| `/learner` | Learner | Learner dashboard |
| `/learn/:courseId/modules` | Learner | Learning player |
| `/learn/:courseId/modules/:moduleId` | Learner | Open a specific module |
| `/trainer/courses` | Trainer | Manage own courses |
| `/trainer/courses/:courseId/builder` | Trainer | Manage modules and resources |
| `/trainer/courses/:courseId/learners` | Trainer | View enrolled learners |
| `/admin/courses` | Admin | Manage courses |
| `/admin/users` | Admin | Manage users |
| `/403` | Public | Access denied |
 
## 8. Learner learning flow

The Learning Player uses backend progress and resume information to control module access.

- Learners must be enrolled in a course.
- Modules are presented in their defined order.
- A locked module cannot be opened before the previous required module is completed.
- Resource consultation and module completion are handled through backend API mutations.
- Progress and resume information are fetched and cached through TanStack Query.

The backend remains responsible for enforcing enrollment and access permissions.

## 9. Testing

The frontend uses:

- Vitest — test runner
- React Testing Library — component testing
- `@testing-library/user-event` — user interactions
- MSW — mock HTTP requests and responses

Test configuration:

- `vite.config.js`
- `src/test/setup.js`
- `src/test/server.js`

Run the complete test suite:

```bash
npm run test:run
```

See [TEST_PLAN.md](./TEST_PLAN.md) for test coverage areas and manual regression scenarios.

## 10. Project structure

```text
Front-end/
├── src/
│   ├── components/
│   │   ├── common/
│   │   └── layouts/
│   ├── features/
│   │   ├── auth/
│   │   └── courses/
│   ├── hooks/
│   ├── lib/
│   │   ├── queryClient.js
│   │   └── queryKeys.js
│   ├── pages/
│   │   ├── admin/
│   │   ├── learner/
│   │   └── trainer/
│   ├── services/
│   ├── store/
│   └── test/
├── .env.example
├── package.json
├── vite.config.js
└── TEST_PLAN.md
```

## 11. Important architecture rules

- Redux Toolkit is for shared client state, not backend data.
- TanStack Query is the source of truth for cached server data.
- Axios is the shared HTTP client.
- Form values and temporary filters remain local to their components.
- Query keys should be reused from `src/lib/queryKeys.js`.
- Private cached data must not be reused across different user sessions.
- Backend authorization remains mandatory; frontend route protection is not a replacement for backend security.
