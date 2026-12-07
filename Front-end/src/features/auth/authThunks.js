import { createAsyncThunk } from "@reduxjs/toolkit";
import {
  loginApi,
  getCurrentUserApi,
} from "../../services/auth/api";

const allowedRoles = ["learner", "trainer", "admin"];

const isUserProfile = (user) =>
  user &&
  typeof user.id === "string" &&
  typeof user.name === "string" &&
  allowedRoles.includes(user.role);

export const login = createAsyncThunk(
  "auth/login",
  async (credentials, { rejectWithValue }) => {
    try {
      const response = await loginApi(credentials);
      const { token, user } = response?.data ?? response;
      if (
        typeof token !== "string" ||
        !token ||
        !isUserProfile(user)
      ) {
        return rejectWithValue("The login response was invalid.");
      }

      localStorage.setItem("token", token);

      return { token, user };
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || error.message
      );
    }
  }
);

export const restoreSession = createAsyncThunk(
  "auth/restoreSession",
  async (_, { signal, rejectWithValue }) => {
    const token = localStorage.getItem("token");

    if (!token) return null;

    try {
      const profileResponse = await getCurrentUserApi({ signal });
      const user = profileResponse?.data ?? profileResponse;

      if (!isUserProfile(user)) {
        throw new Error("The session profile response was invalid.");
      }

      if (localStorage.getItem("token") !== token) {
        return { stale: true };
      }

      return { token, user };
    } catch (error) {
      if (signal.aborted) throw error;

      if (localStorage.getItem("token") !== token) {
        return { stale: true };
      }

      const status = error.response?.status;

      if (status === 401 || status === 404) {
        localStorage.removeItem("token");
        return null;
      }

      return rejectWithValue(
        error.response?.data?.message ||
        "Unable to verify your session. Check your connection and retry."
      );
    }
  }
);