
import { createSlice, nanoid } from "@reduxjs/toolkit";

const initialState = {
  notifications: [],
  sidebarOpen: false,
};

const uiSlice = createSlice({
  name: "ui",
  initialState,

  reducers: {
    addNotification: {
      reducer: (state, action) => {
        state.notifications.push(action.payload);
      },
      prepare: (notification) => ({
        payload: {
          id: nanoid(),
          type: notification.type || "info",
          message: notification.message,
          duration: notification.duration ?? 4000,
        },
      }),
    },

    removeNotification: (state, action) => {
      state.notifications = state.notifications.filter(
        (notification) => notification.id !== action.payload
      );
    },

    clearNotifications: (state) => {
      state.notifications = [];
    },

    toggleSidebar: (state) => {
      state.sidebarOpen = !state.sidebarOpen;
    },

    setSidebarOpen: (state, action) => {
      state.sidebarOpen = action.payload;
    },
  },
});

export const {
  addNotification,
  removeNotification,
  clearNotifications,
  toggleSidebar,
  setSidebarOpen,
} = uiSlice.actions;

export default uiSlice.reducer;
