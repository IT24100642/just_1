const ACTIVE_ROLE_KEY = "active_portal_role";

const ROLE_TOKEN_KEY = {
  admin: "admin_token",
  staff: "staff_token",
  customer: "customer_token",
};

const ROLE_LABEL = {
  admin: "Admin",
  staff: "Staff",
  customer: "Guest",
};

function isKnownRole(role) {
  return role === "admin" || role === "staff" || role === "customer";
}

function tokenKeyForRole(role) {
  return ROLE_TOKEN_KEY[role] || "";
}

function hasRoleToken(role) {
  const key = tokenKeyForRole(role);
  if (!key) return false;
  return Boolean(localStorage.getItem(key));
}

export function getActivePortalRole() {
  const locked = localStorage.getItem(ACTIVE_ROLE_KEY);
  if (isKnownRole(locked)) {
    return locked;
  }
  for (const role of ["admin", "staff", "customer"]) {
    if (hasRoleToken(role)) {
      localStorage.setItem(ACTIVE_ROLE_KEY, role);
      return role;
    }
  }
  localStorage.removeItem(ACTIVE_ROLE_KEY);
  return "";
}

export function canUsePortalRole(role) {
  const activeRole = getActivePortalRole();
  return !activeRole || activeRole === role;
}

export function assertPortalRoleAvailable(role) {
  const activeRole = getActivePortalRole();
  if (activeRole && activeRole !== role) {
    throw new Error(
      `Already signed in as ${ROLE_LABEL[activeRole] || activeRole}. Please log out first.`
    );
  }
}

export function activatePortalRole(role) {
  if (!isKnownRole(role)) return;
  localStorage.setItem(ACTIVE_ROLE_KEY, role);
}

export function clearPortalRole(role) {
  const activeRole = getActivePortalRole();
  if (!activeRole) return;
  if (!role || activeRole === role) {
    localStorage.removeItem(ACTIVE_ROLE_KEY);
  }
}
