import { useEffect, useRef, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useStaffAuth } from "../context/StaffAuthContext.jsx";
import StaffChangePasswordModal from "./StaffChangePasswordModal.jsx";
import "./StaffLayout.css";

export default function StaffLayout() {
  const { isAuthenticated, logout, profile } = useStaffAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const topbarRef = useRef(null);

  useEffect(() => {
    const onScroll = () => {
      if (!topbarRef.current) return;
      topbarRef.current.classList.toggle("scrolled", window.scrollY > 12);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!isAuthenticated) {
    return <Navigate to="/staff/login" replace state={{ from: location.pathname }} />;
  }

  return (
    <div className="staff-shell">
      <header className="staff-topbar" ref={topbarRef}>
        <div>
          <div className="staff-brand">Maison Velour</div>
          {profile && (
            <p className="staff-greeting">
              {profile.name}
              {profile.roleName ? ` · ${profile.roleName}` : ""}
            </p>
          )}
        </div>
        <div className="staff-top-actions">
          {profile?.roleName === "Review Manager" && location.pathname.startsWith("/staff/reviews") ? (
            <button type="button" className="staff-ai-btn" onClick={() => setAiModalOpen(true)}>
              AI Insights
            </button>
          ) : null}
          <NavLink
            to="/staff/dashboard"
            className={({ isActive }) => "staff-nav-link" + (isActive ? " staff-nav-link--active" : "")}
            end
          >
            Dashboard
          </NavLink>
          {profile?.roleName === "Room Manager" && (
            <NavLink
              to="/staff/rooms"
              className={({ isActive }) => "staff-nav-link" + (isActive ? " staff-nav-link--active" : "")}
            >
              Room management
            </NavLink>
          )}
          {profile?.roleName === "Customer Manager" && (
            <NavLink
              to="/staff/customers"
              className={({ isActive }) => "staff-nav-link" + (isActive ? " staff-nav-link--active" : "")}
            >
              Customers
            </NavLink>
          )}
          {profile?.roleName === "Receptionist" && (
            <NavLink
              to="/staff/bookings"
              className={({ isActive }) => "staff-nav-link" + (isActive ? " staff-nav-link--active" : "")}
            >
              Bookings
            </NavLink>
          )}
          {profile?.roleName === "Kitchen Manager" && (
            <NavLink
              to="/staff/kitchen"
              className={({ isActive }) => "staff-nav-link" + (isActive ? " staff-nav-link--active" : "")}
            >
              Kitchen &amp; menu
            </NavLink>
          )}
          {profile?.roleName === "Review Manager" && (
            <NavLink
              to="/staff/reviews"
              className={({ isActive }) => "staff-nav-link" + (isActive ? " staff-nav-link--active" : "")}
            >
              Reviews
            </NavLink>
          )}
          <button type="button" className="staff-link" onClick={() => navigate("/")}>
            Public site
          </button>
          <button type="button" className="staff-link" onClick={() => setPasswordModalOpen(true)}>
            Change password
          </button>
          <button
            type="button"
            className="staff-logout"
            onClick={() => {
              logout();
              navigate("/staff/login");
            }}
          >
            Log out
          </button>
        </div>
      </header>
      <main
        className={`staff-main${
          location.pathname.startsWith("/staff/rooms") ||
          location.pathname.startsWith("/staff/customers") ||
          location.pathname.startsWith("/staff/bookings") ||
          location.pathname.startsWith("/staff/kitchen") ||
          location.pathname.startsWith("/staff/reviews")
            ? " staff-main--wide"
            : ""
        }`}
      >
        <Outlet />
      </main>
      {passwordModalOpen ? <StaffChangePasswordModal onClose={() => setPasswordModalOpen(false)} /> : null}
      {aiModalOpen ? (
        <div className="staff-ai-overlay" role="presentation" onClick={() => setAiModalOpen(false)}>
          <div
            className="staff-ai-modal"
            role="dialog"
            aria-modal="true"
            aria-label="AI insights"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>AI insights (coming soon)</h3>
            <p>
              This will summarize review sentiment, detect recurring themes, and suggest response templates for your team.
            </p>
            <div className="staff-ai-actions">
              <button type="button" className="staff-ai-close" onClick={() => setAiModalOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
