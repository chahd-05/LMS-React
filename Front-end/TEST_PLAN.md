
# EduLearn LMS — Frontend Test Plan

## 1. Objective

Verify the frontend behavior after the Brief 3 refactoring.

The tests focus on authentication, shared state, server-state management, user interactions and critical Learner/Trainer/Admin journeys.

## 2. Testing tools

| Tool | Purpose |
| --- | --- |
| Vitest | Run automated tests |
| React Testing Library | Render and test React components |
| user-event | Simulate user interactions |
| MSW | Mock backend HTTP requests |
| jsdom | Provide a browser-like test environment |

## 3. Test execution

Run all tests:

```bash
npm run test:run
```

Run tests in watch mode:

```bash
npm run test
```

Run code linting:

```bash
npm run lint
```

Verify the production build:

```bash
npm run build
```

## 4. Automated test coverage

### A. Redux authentication

Verify:

- Initial authentication state
- Login pending, success and failure
- Clearing credentials
- Restoring an existing session
- Authentication selectors
- Authenticated state when token or user is missing
- Preventing an old session response from overwriting a newer login

### B. Redux UI state

Verify:

- Selecting notifications
- Selecting sidebar visibility
- Notification count
- Empty notification state

### C. TanStack Query

Verify:

- Centralized query key generation
- Course and learner-related query keys
- Query loading and error behavior
- Cache-related business logic
- Enrollment mutation behavior

### D. Login component

Verify:

- Required-field validation
- Invalid login feedback
- Submit button disabled while login is pending
- Correct credentials passed to the login handler

### E. Public course catalog

Verify:

- Loading state
- API error feedback
- Retry after an API failure
- Empty catalog state
- Search filtering
- Category filtering
- Resetting filters

### F. Learning Player

Verify:

- Locked module feedback
- Disabled navigation to a locked module
- No resource requests for a locked module
- Backend resume information controls module access

## 5. Manual regression test plan

Execute these scenarios against the running application and backend.

| ID | Scenario | Expected result |
| --- | --- | --- |
| M01 | Login with a valid Learner account | Learner dashboard opens |
| M02 | Login with a valid Trainer account | Trainer course area opens |
| M03 | Login with a valid Admin account | Admin course area opens |
| M04 | Refresh the page after login | Session is restored |
| M05 | Open a protected route without a session | User cannot access the protected page |
| M06 | Open a route belonging to another role | Access is denied or user is redirected |
| M07 | Logout | Credentials are cleared |
| M08 | Login with a different account | Previous account's private data is not displayed |
| M09 | Enroll in a published course | Enrollment is reflected in the Learner area |
| M10 | Open a later locked module | Access remains blocked |
| M11 | Complete the required previous module | Next module becomes available |
| M12 | Trainer creates or edits a course | Updated course data is displayed |
| M13 | Trainer manages modules and resources | Changes are reflected in the interface |
| M14 | Trainer opens course learners | Enrolled learners are displayed |
| M15 | API returns an error | Appropriate error feedback is displayed |

## 6. Cache and mutation verification

Verify manually or through the relevant automated tests:

- Course queries reuse their centralized query keys.
- Successful mutations invalidate the relevant cached data.
- Prefetched data can be reused when the corresponding query is opened.
- Optimistic enrollment updates the interface before the server response.
- A failed enrollment mutation rolls back the optimistic update.
- Private cached data is not reused after logout or account switching.

## 7. Test environment and isolation

- Automated tests must not depend on the live production API.
- Use MSW handlers for HTTP-based component and query tests.
- Use isolated QueryClient instances in tests where needed.
- Disable query retries in tests when testing error scenarios.
- Reset MSW handlers after each test.
- Keep test data separate from real application data.

## 8. Final acceptance checklist

- [ ] Automated tests pass.
- [ ] Lint passes.
- [ ] Production build succeeds.
- [ ] Login and session restoration work.
- [ ] Protected routes enforce user roles.
- [ ] Learner enrollment and module locks work.
- [ ] Trainer course and resource management work.
- [ ] Cache invalidation and optimistic rollback are verified.
- [ ] No private data is reused across user sessions.
- [ ] Manual regression scenarios are executed.
