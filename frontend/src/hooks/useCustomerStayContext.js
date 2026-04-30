import { useCallback, useEffect, useState } from "react";
import { api, parseJson } from "../services/client.js";

/**
 * Loads whether the signed-in guest is within a confirmed stay window (check-in through check-out).
 */
export function useCustomerStayContext(token, ready, isAuthenticated) {
  const [inStay, setInStay] = useState(false);
  const [activeBookingIds, setActiveBookingIds] = useState([]);
  const [stayLoading, setStayLoading] = useState(true);

  const reloadStay = useCallback(async () => {
    if (!token || !isAuthenticated) {
      setInStay(false);
      setActiveBookingIds([]);
      setStayLoading(false);
      return;
    }
    setStayLoading(true);
    try {
      const res = await api("/api/customer-auth/stay-status", {}, token);
      const data = await parseJson(res);
      if (res.ok) {
        setInStay(Boolean(data.inStay));
        setActiveBookingIds(Array.isArray(data.activeBookingIds) ? data.activeBookingIds.map(String) : []);
      } else {
        setInStay(false);
        setActiveBookingIds([]);
      }
    } catch {
      setInStay(false);
      setActiveBookingIds([]);
    } finally {
      setStayLoading(false);
    }
  }, [token, isAuthenticated]);

  useEffect(() => {
    if (!ready) return;
    if (!isAuthenticated || !token) {
      setInStay(false);
      setActiveBookingIds([]);
      setStayLoading(false);
      return;
    }
    reloadStay();
  }, [ready, isAuthenticated, token, reloadStay]);

  return { inStay, activeBookingIds, stayLoading, reloadStay };
}
