import { createSlice } from "@reduxjs/toolkit";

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
    setCredentials: (state, action) => {
      state.token = action.payload.token;
      state.user = action.payload.user;
      state.loading = false;
      state.error = "";
    },

    setLoading: (state, action) => {
      state.loading = action.payload;
    },

    setError: (state, action) => {
      state.error = action.payload;
      state.loading = false;
    },

    clearCredentials: (state) => {
      state.token = null;
      state.user = null;
      state.loading = false;
      state.error = "";
    },
  },
});

export const {
  setCredentials,
  setLoading,
  setError,
  clearCredentials,
} = authSlice.actions;

export const selectAuth = (state) => state.auth;
export const selectUser = (state) => state.auth.user;
export const selectToken = (state) => state.auth.token;
export const selectIsAuthenticated = (state) =>
  Boolean(state.auth.token && state.auth.user);
export const selectRole = (state) => state.auth.user?.role;

export default authSlice.reducer;