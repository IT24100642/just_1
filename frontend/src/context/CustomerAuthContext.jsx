import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, parseJson } from "../services/client.js";
import {
  activatePortalRole,
  assertPortalRoleAvailable,
  canUsePortalRole,
  clearPortalRole,
} from "../utils/portalSessionLock.js";

const CustomerAuthContext = createContext(null);

function normalizeCustomer(data) {
  if (!data) return null;
  return {
    id: data._id,
    name: data.name,
    phone: data.phone,
    email: data.email,
    customerNumber: data.customerNumber,
    profileFirstName: data.profileFirstName || "",
    profileLastName: data.profileLastName || "",
    profileMobile: data.profileMobile || "",
    profileServiceUrl: data.profileServiceUrl || "",
    profilePhotoUrl: data.profilePhotoUrl || "",
    createdAt: data.createdAt,
  };
}

export function CustomerAuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    if (!canUsePortalRole("customer")) return null;
    return localStorage.getItem("customer_token");
  });
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const reloadMe = useCallback(async () => {
    if (!token) {
      setUser(null);
      return;
    }
    const res = await api("/api/customer-auth/me", {}, token);
    const data = await parseJson(res);
    if (res.ok) {
      setUser(normalizeCustomer(data));
    }
  }, [token]);

  const logout = useCallback(async () => {
    // Allow sign out at any time (even if there are outstanding balances or active stays).
    // This keeps the profile sign-out UX user-friendly.
    localStorage.removeItem("customer_token");
    clearPortalRole("customer");
    setToken(null);
    setUser(null);
    return { ok: true };
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!token) {
        setUser(null);
        setReady(true);
        return;
      }
      const res = await api("/api/customer-auth/me", {}, token);
      const data = await parseJson(res);
      if (cancelled) return;
      if (res.ok) {
        setUser(normalizeCustomer(data));
      } else {
        localStorage.removeItem("customer_token");
        clearPortalRole("customer");
        setToken(null);
        setUser(null);
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const login = useCallback(async (email, password) => {
    assertPortalRoleAvailable("customer");
    const res = await api("/api/customer-auth/login", {
      method: "POST",
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new Error(data.error || "Login failed");
    localStorage.setItem("customer_token", data.token);
    activatePortalRole("customer");
    setToken(data.token);
    setUser(normalizeCustomer(data.customer));
  }, []);

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const res = await api(
      "/api/customer-auth/change-password",
      { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) },
      token
    );
    const data = await parseJson(res);
    if (!res.ok) throw new Error(data.error || "Could not update password");
  }, [token]);

  const register = useCallback(async (name, phone, email, password, confirmPassword) => {
    assertPortalRoleAvailable("customer");
    const res = await api("/api/customer-auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: name.trim(),
        phone,
        email: email.trim(),
        password,
        confirmPassword,
      }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new Error(data.error || "Registration failed");
    localStorage.setItem("customer_token", data.token);
    activatePortalRole("customer");
    setToken(data.token);
    const customer = normalizeCustomer(data.customer);
    setUser(customer);
    return customer;
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      ready,
      isAuthenticated: ready && Boolean(user),
      login,
      register,
      changePassword,
      logout,
      reloadMe,
    }),
    [token, user, ready, login, register, changePassword, logout, reloadMe]
  );

  return <CustomerAuthContext.Provider value={value}>{children}</CustomerAuthContext.Provider>;
}

export function useCustomerAuth() {
  const ctx = useContext(CustomerAuthContext);
  if (!ctx) throw new Error("useCustomerAuth requires CustomerAuthProvider");
  return ctx;
}
