import { Outlet } from "react-router";
import DashboardNavigation from "./DashboardNavigation";

function AdminLayout({ onLogout, onLoadUsers }) {
  return (
    <div className="app-layout">
      <header className="app-header">
        <h1>EduLearn — Administration</h1>

        <button type="button" onClick={onLogout}>
          Déconnexion
        </button>
      </header>

      <DashboardNavigation
        items={[
          { to: "/admin/courses", label: "Courses" },
          {
            to: "/admin/users",
            label: "Users",
            onClick: onLoadUsers,
          },
        ]}
      />

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}

export default AdminLayout;