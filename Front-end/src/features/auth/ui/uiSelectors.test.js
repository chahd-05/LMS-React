import { describe, it, expect } from "vitest";
import {
  selectNotifications,
  selectSidebarOpen,
  selectNotificationCount,
} from "./uiSelectors";

describe("uiSelectors", () => {
  const state = {
    ui: {
      notifications: [
        { id: "1", message: "Saved" },
        { id: "2", message: "Updated" },
      ],
      sidebarOpen: true,
    },
  };

  it("selects notifications", () => {
    expect(selectNotifications(state)).toEqual(state.ui.notifications);
  });

  it("selects sidebar state", () => {
    expect(selectSidebarOpen(state)).toBe(true);
  });

  it("selects notification count", () => {
    expect(selectNotificationCount(state)).toBe(2);
  });

  it("returns zero when there are no notifications", () => {
    expect(
      selectNotificationCount({
        ui: { notifications: [], sidebarOpen: false },
      })
    ).toBe(0);
  });
});