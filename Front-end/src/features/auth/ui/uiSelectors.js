export const selectNotifications = (state) => state.ui.notifications;

export const selectSidebarOpen = (state) => state.ui.sidebarOpen;

export const selectNotificationCount = (state) =>
  state.ui.notifications.length;
