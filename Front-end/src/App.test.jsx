import { describe, expect, it, vi, beforeEach } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter, useLocation } from "react-router";

import App from "./App";
import authReducer from "./features/auth/authSlice";
import { getCurrentUserApi, loginApi } from "./services/auth/api";

vi.mock("./features/courses/useManagedCourses", () => ({
  useManagedCourses: () => ({
    coursesQuery: {
      data: [],
      isFetching: false,
      error: null,
      refetch: vi.fn(),
    },
    createCourseMutation: { mutateAsync: vi.fn() },
    updateCourseMutation: { mutateAsync: vi.fn() },
    updateCourseStatusMutation: { mutateAsync: vi.fn() },
  }),
}));

vi.mock("./services/auth/api", () => ({
  getCurrentUserApi: vi.fn(),
  loginApi: vi.fn(),
}));

function LocationProbe() {
  const { pathname } = useLocation();
  return <output data-testid="pathname">{pathname}</output>;
}

function renderApp(initialPath = "/") {
  const store = configureStore({
    reducer: { auth: authReducer },
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <App />
          <LocationProbe />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );

  return store;
}

const roleUsers = [
  {
    role: "learner",
    path: "/learner",
    name: "Learner",
    email: "learner@example.com",
  },
  {
    role: "trainer",
    path: "/trainer/courses",
    name: "Trainer",
    email: "trainer@example.com",
  },
  {
    role: "admin",
    path: "/admin/courses",
    name: "Administrator",
    email: "admin@example.com",
  },
];

describe("role-based navigation", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it.each(roleUsers)(
    "sends a $role to its dashboard after login",
    async ({ role, path, name, email }) => {
      const user = { id: `${role}-1`, name, role };
      loginApi.mockResolvedValue({
        data: { token: `${role}-token`, user },
      });

      const interaction = userEvent.setup();
      const store = renderApp("/login");

      await interaction.type(await screen.findByLabelText("Email"), email);
      await interaction.type(
        await screen.findByLabelText("Password"),
        "password"
      );
      await interaction.click(
        screen.getByRole("button", { name: "Sign In" })
      );

      await waitFor(() => {
        expect(store.getState().auth.user?.role).toBe(role);
      });

      await waitFor(() => {
        expect(screen.getByTestId("pathname").textContent).toBe(path);
      });
    }
  );

  it.each(roleUsers)(
    "restores a $role session to its dashboard after refresh",
    async ({ role, path, name }) => {
      localStorage.setItem("token", `${role}-token`);
      getCurrentUserApi.mockResolvedValue({
        data: { id: `${role}-1`, name, role },
      });

      renderApp("/");

      await waitFor(() => {
        expect(screen.getByTestId("pathname").textContent).toBe(path);
      });
    }
  );
});
