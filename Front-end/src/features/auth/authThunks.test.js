import { describe, it, expect, vi, beforeEach } from "vitest";
import { configureStore } from "@reduxjs/toolkit";

import authReducer from "./authSlice";
import { login, restoreSession } from "./authThunks";

import { getCurrentUserApi, loginApi } from "../../services/auth/api";

vi.mock("../../services/auth/api", () => ({
  loginApi: vi.fn(),
  getCurrentUserApi: vi.fn(),
}));

describe("restoreSession", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("does not overwrite a newer session with an old response", async () => {
    let resolveRequest;

    getCurrentUserApi.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        })
    );

    const store = configureStore({
      reducer: {
        auth: authReducer,
      },
    });

    localStorage.setItem("token", "old-token");

    // Start restoring the old session.
    const restorePromise = store.dispatch(restoreSession());

    // Simulate a new login while the old request is still pending.
    store.dispatch({
      type: "auth/login/fulfilled",
      payload: {
        token: "new-token",
        user: {
          id: "new-user",
          name: "New User",
          role: "admin",
        },
      },
    });

    localStorage.setItem("token", "new-token");

    // The old request finally returns.
    resolveRequest({
      id: "old-user",
      name: "Old User",
      role: "learner",
    });

    await restorePromise;

    expect(store.getState().auth.token).toBe("new-token");
    expect(store.getState().auth.user).toEqual({
      id: "new-user",
      name: "New User",
      role: "admin",
    });
    expect(localStorage.getItem("token")).toBe("new-token");
    expect(store.getState().auth.loading).toBe(false);
  });

  it("returns null when no token exists", async () => {
    const store = configureStore({
      reducer: {
        auth: authReducer,
      },
    });

    const result = await store.dispatch(restoreSession());

    expect(result.payload).toBeNull();
    expect(getCurrentUserApi).not.toHaveBeenCalled();
    expect(store.getState().auth.token).toBeNull();
  });

  it("unwraps the backend profile envelope when restoring a session", async () => {
    const user = {
      id: "admin-1",
      name: "Admin",
      role: "admin",
    };
    getCurrentUserApi.mockResolvedValue({ data: user });

    const store = configureStore({
      reducer: {
        auth: authReducer,
      },
    });
    localStorage.setItem("token", "admin-token");

    await store.dispatch(restoreSession());

    expect(store.getState().auth).toMatchObject({
      token: "admin-token",
      user,
      loading: false,
      error: "",
    });
  });
});

describe("login", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("unwraps the backend login envelope and stores the role", async () => {
    const user = {
      id: "admin-1",
      name: "Admin",
      role: "admin",
    };
    loginApi.mockResolvedValue({
      data: { token: "admin-token", user },
    });

    const store = configureStore({
      reducer: {
        auth: authReducer,
      },
    });

    await store.dispatch(login({ email: "admin@example.com", password: "pass" }));

    expect(store.getState().auth).toMatchObject({
      token: "admin-token",
      user,
      loading: false,
      error: "",
    });
    expect(localStorage.getItem("token")).toBe("admin-token");
  });
});