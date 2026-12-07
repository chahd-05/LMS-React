import { describe, it, expect } from "vitest";

import uiReducer, {
  addNotification,
  removeNotification,
  clearNotifications,
  toggleSidebar,
  setSidebarOpen,
} from "./uiSlice";

import {
  selectNotifications,
  selectNotificationCount,
  selectSidebarOpen,
} from "./uiSelectors";

describe("uiSlice", () => {
  it("adds a notification with default values", () => {
    const state = uiReducer(
      undefined,
      addNotification({ message: "Course created successfully." })
    );

    expect(state.notifications).toHaveLength(1);
    expect(state.notifications[0].message).toBe(
      "Course created successfully."
    );
    expect(state.notifications[0].type).toBe("info");
    expect(state.notifications[0].duration).toBe(4000);
    expect(state.notifications[0].id).toBeTruthy();
  });

  it("adds a notification with custom values", () => {
    const state = uiReducer(
      undefined,
      addNotification({
        type: "success",
        message: "Enrollment completed.",
        duration: 2000,
      })
    );

    expect(state.notifications[0]).toMatchObject({
      type: "success",
      message: "Enrollment completed.",
      duration: 2000,
    });
  });

  it("removes a notification by its ID", () => {
    const notification = addNotification({
      message: "Temporary message",
    });

    const stateWithNotification = uiReducer(
      undefined,
      notification
    );

    const notificationId = stateWithNotification.notifications[0].id;

    const state = uiReducer(
      stateWithNotification,
      removeNotification(notificationId)
    );

    expect(state.notifications).toHaveLength(0);
  });

  it("clears all notifications", () => {
    let state = uiReducer(
      undefined,
      addNotification({ message: "First" })
    );

    state = uiReducer(
      state,
      addNotification({ message: "Second" })
    );

    state = uiReducer(state, clearNotifications());

    expect(state.notifications).toHaveLength(0);
  });

  it("toggles the sidebar state", () => {
    let state = uiReducer(undefined, toggleSidebar());

    expect(state.sidebarOpen).toBe(true);

    state = uiReducer(state, toggleSidebar());

    expect(state.sidebarOpen).toBe(false);
  });

  it("sets the sidebar state explicitly", () => {
    const state = uiReducer(
      undefined,
      setSidebarOpen(true)
    );

    expect(state.sidebarOpen).toBe(true);
  });

  it("exposes UI selectors", () => {
    const state = {
      ui: {
        notifications: [
          { id: "1", message: "First" },
          { id: "2", message: "Second" },
        ],
        sidebarOpen: true,
      },
    };

    expect(selectNotifications(state)).toHaveLength(2);
    expect(selectNotificationCount(state)).toBe(2);
    expect(selectSidebarOpen(state)).toBe(true);
  });
});