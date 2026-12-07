import { describe, it, expect } from "vitest";
import authReducer, {
  clearCredentials,
  selectAuth,
  selectUser,
  selectToken,
  selectIsAuthenticated,
  selectRole,
} from "./authSlice";
import { login, restoreSession } from "./authThunks";

describe("authSlice", () => {
  const initialState = {
    token: null,
    user: null,
    loading: false,
    error: "",
  };

  it("returns the initial state", () => {
    expect(authReducer(undefined, { type: "unknown" })).toEqual(initialState);
  });

  it("clears credentials", () => {
    const state = {
      token: "token-123",
      user: { id: "1", name: "Test", role: "learner" },
      loading: true,
      error: "Previous error",
    };

    expect(authReducer(state, clearCredentials())).toEqual(initialState);
  });

  it("sets loading when login starts", () => {
    const state = authReducer(initialState, {
      type: login.pending.type,
    });

    expect(state.loading).toBe(true);
    expect(state.error).toBe("");
  });

  it("stores user credentials when login succeeds", () => {
    const payload = {
      token: "token-123",
      user: { id: "1", name: "Test", role: "learner" },
    };

    const state = authReducer(initialState, {
      type: login.fulfilled.type,
      payload,
    });

    expect(state.token).toBe("token-123");
    expect(state.user).toEqual(payload.user);
    expect(state.loading).toBe(false);
    expect(state.error).toBe("");
  });

  it("stores the error when login fails", () => {
    const state = authReducer(initialState, {
      type: login.rejected.type,
      payload: "Invalid credentials",
    });

    expect(state.loading).toBe(false);
    expect(state.error).toBe("Invalid credentials");
  });

  it("restores the session when restoration succeeds", () => {
    const payload = {
      token: "token-456",
      user: { id: "2", name: "Learner", role: "learner" },
    };

    const state = authReducer(initialState, {
      type: restoreSession.fulfilled.type,
      payload,
    });

    expect(state.token).toBe(payload.token);
    expect(state.user).toEqual(payload.user);
    expect(state.loading).toBe(false);
  });

  it("does not overwrite credentials when the restored session is stale", () => {
    const currentState = {
      token: "new-token",
      user: { id: "3", name: "Current user", role: "admin" },
      loading: true,
      error: "",
    };

    const state = authReducer(currentState, {
      type: restoreSession.fulfilled.type,
      payload: { stale: true },
    });

    expect(state.token).toBe("new-token");
    expect(state.user).toEqual(currentState.user);
    expect(state.loading).toBe(false);
  });

  it("exposes auth selectors", () => {
    const state = {
      auth: {
        token: "token-123",
        user: { id: "1", name: "Test", role: "trainer" },
        loading: false,
        error: "",
      },
    };

    expect(selectAuth(state)).toEqual(state.auth);
    expect(selectUser(state)).toEqual(state.auth.user);
    expect(selectToken(state)).toBe("token-123");
    expect(selectIsAuthenticated(state)).toBe(true);
    expect(selectRole(state)).toBe("trainer");
  });

  it("returns false when the user or token is missing", () => {
    expect(
      selectIsAuthenticated({
        auth: { token: "token-123", user: null },
      })
    ).toBe(false);

    expect(
      selectIsAuthenticated({
        auth: { token: null, user: { id: "1" } },
      })
    ).toBe(false);
  });
});