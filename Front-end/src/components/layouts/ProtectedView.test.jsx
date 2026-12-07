import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter, Routes, Route } from "react-router";

import ProtectedView from "./ProtectedView";
import authReducer from "../../features/auth/authSlice";
import uiReducer from "../../features/auth/ui/uiSlice";

const createStore = (user = null, token = null) =>
  configureStore({
    reducer: {
      auth: authReducer,
      ui: uiReducer,
    },
    preloadedState: {
      auth: {
        token,
        user,
        loading: false,
        error: "",
      },
      ui: {
        notifications: [],
        sidebarOpen: false,
      },
    },
  });

function renderProtectedView({ user, token, allowedRoles }) {
  const store = createStore(user, token);

  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/private"]}>
        <Routes>
          <Route
            element={<ProtectedView allowedRoles={allowedRoles} />}
          >
            <Route
              path="/private"
              element={<p>Private content</p>}
            />
          </Route>

          <Route path="/login" element={<p>Login page</p>} />
          <Route path="/403" element={<p>Forbidden page</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
}

describe("ProtectedView", () => {
  it.each(["learner", "trainer", "admin"])(
    "allows an authenticated %s to access an authorized route",
    (role) => {
      renderProtectedView({
        user: { id: "user-1", name: "Test User", role },
        token: "valid-token",
        allowedRoles: [role],
      });

      expect(screen.getByText("Private content")).not.toBeNull();
    }
  );

  it("redirects an unauthenticated user to login", () => {
    renderProtectedView({
      user: null,
      token: null,
      allowedRoles: ["learner"],
    });

    expect(screen.getByText("Login page")).not.toBeNull();
  });

  it("redirects an authenticated user with the wrong role to 403", () => {
    renderProtectedView({
      user: { id: "user-2", name: "Trainer", role: "trainer" },
      token: "valid-token",
      allowedRoles: ["learner"],
    });

    expect(screen.getByText("Forbidden page")).not.toBeNull();
  });

  it.each([
    ["admin", "trainer"],
    ["trainer", "admin"],
    ["learner", "trainer"],
    ["learner", "admin"],
    ["trainer", "learner"],
    ["admin", "learner"],
  ])("blocks a %s from a %s route", (userRole, routeRole) => {
    renderProtectedView({
      user: { id: "user-2", name: userRole, role: userRole },
      token: "valid-token",
      allowedRoles: [routeRole],
    });

    expect(screen.getByText("Forbidden page")).not.toBeNull();
  });

  it("does not authenticate a user when the token is missing", () => {
    renderProtectedView({
      user: { id: "user-3", name: "Learner", role: "learner" },
      token: null,
      allowedRoles: ["learner"],
    });

    expect(screen.getByText("Login page")).not.toBeNull();
  });
});