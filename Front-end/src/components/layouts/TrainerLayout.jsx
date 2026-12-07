import { Outlet } from "react-router";
import DashboardNavigation from "./DashboardNavigation";

function TrainerLayout({ onLogout }) {
  return (
    <div className="app-layout">
      <header className="app-header">
        <h1>EduLearn — Trainer</h1>

        <button type="button" onClick={onLogout}>
          Logout
        </button>
      </header>

      <DashboardNavigation
        items={[{ to: "/trainer/courses", label: "My Courses" }]}
      />

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}

export default TrainerLayout;
