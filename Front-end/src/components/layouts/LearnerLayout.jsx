import { Outlet } from "react-router";
import { useSelector } from "react-redux";
import { selectUser } from "../../features/auth/authSlice";
import DashboardNavigation from "./DashboardNavigation";

function LearnerLayout({ onLogout }) {
  const user = useSelector(selectUser);

  return (
    <div className="app-layout">
      <header className="app-header">
        <div className="learner-layout-title">
          <h1>EduLearn — Espace apprenant</h1>
          {user?.name && <p>{user.name}</p>}
        </div>

        <button
          type="button"
          onClick={onLogout}
          aria-label="Se déconnecter"
        >
          Déconnexion
        </button>
      </header>

      <DashboardNavigation
        items={[
          { to: "/learner", label: "My Learning", end: true },
          { to: "/courses", label: "Course Catalog", end: true },
        ]}
      />

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}

export default LearnerLayout;