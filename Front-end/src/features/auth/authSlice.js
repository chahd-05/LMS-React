
import { createSlice } from "@reduxjs/toolkit";
import { login, restoreSession } from "./authThunks";

const initialState = {
  token: null,
  user: null,
  loading: false,
  error: "",
};

const authSlice = createSlice({
  name: "auth",
  initialState,

  reducers: {
    clearCredentials: (state) => {
      state.token = null;
      state.user = null;
      state.loading = false;
      state.error = "";
    },
  },

  extraReducers: (builder) => {
    builder
      .addCase(login.pending, (state) => {
        state.loading = true;
        state.error = "";
      })
      .addCase(login.fulfilled, (state, action) => {
        state.token = action.payload.token;
        state.user = action.payload.user;
        state.loading = false;
        state.error = "";
      })
      .addCase(login.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(restoreSession.pending, (state) => {
        state.loading = true;
        state.error = "";
      })
      .addCase(restoreSession.fulfilled, (state, action) => {
        state.loading = false;

        if (action.payload?.stale) return;

        state.token = action.payload?.token || null;
        state.user = action.payload?.user || null;
        state.error = "";
      })
      .addCase(restoreSession.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      });
  },
});

export const { clearCredentials } = authSlice.actions;

export const selectAuth = (state) => state.auth;
export const selectUser = (state) => state.auth.user;
export const selectToken = (state) => state.auth.token;
export const selectIsAuthenticated = (state) =>
  Boolean(state.auth.token && state.auth.user);
export const selectRole = (state) => state.auth.user?.role;

export default authSlice.reducer;