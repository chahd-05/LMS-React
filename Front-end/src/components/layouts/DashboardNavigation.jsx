import { NavLink } from "react-router";

function DashboardNavigation({ items }) {
  return (
    <nav className="dashboard-navigation" aria-label="Dashboard navigation">
      <ul>
        {items.map(({ to, label, end = false, onClick }) => (
          <li key={to}>
            <NavLink to={to} end={end} onClick={onClick}>
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default DashboardNavigation;
