const DRAFT_KEY = "mv_booking_draft_v1";
const RESUME_MODAL_KEY = "mv_resume_booking_modal";
const FOOD_SUCCESS_KEY = "mv_food_order_during_booking_done";

/**
 * Persist in-progress room/offer booking while guest visits the restaurant, then return to /book.
 */
export function saveBookingDraft(draft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* ignore quota */
  }
}

export function loadBookingDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearBookingDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * After placing a room-bill food order during /book → /restaurant flow, add it to the saved draft
 * so the booking form total and submit payload include restaurant charges.
 * @param {{ _id?: string, subtotal?: number }} order
 */
export function appendFoodOrderToDraft(order) {
  if (!order?._id) return;
  try {
    const draft = loadBookingDraft();
    if (!draft) return;
    const sub = Math.round(Number(order.subtotal) || 0);
    const id = String(order._id);
    const next = { ...draft };
    next.restaurantFolioSubtotal = (Math.round(Number(next.restaurantFolioSubtotal)) || 0) + sub;
    next.linkedFoodOrderIds = Array.isArray(next.linkedFoodOrderIds) ? [...next.linkedFoodOrderIds] : [];
    if (!next.linkedFoodOrderIds.includes(id)) next.linkedFoodOrderIds.push(id);
    saveBookingDraft(next);
  } catch {
    /* ignore */
  }
}

function mergeFoodLinesByItem(existing, incoming) {
  const map = new Map();
  for (const row of [...(existing || []), ...(incoming || [])]) {
    const id = String(row?.foodItemId ?? row?.foodItem ?? "").trim();
    const q = Math.floor(Number(row?.quantity));
    if (!id || !Number.isFinite(q) || q < 1) continue;
    map.set(id, Math.min(99, (map.get(id) || 0) + q));
  }
  return [...map.entries()].map(([foodItemId, quantity]) => ({ foodItemId, quantity }));
}

/**
 * During Book now → Restaurant, merge cart lines into the draft (no food API until booking is submitted).
 * @param {Array<{ foodItemId: string, quantity: number }>} lines
 * @param {number} subtotalDelta
 */
export function mergeFoodIntoBookingDraft(lines, subtotalDelta) {
  if (!Array.isArray(lines) || lines.length === 0) return false;
  try {
    const draft = loadBookingDraft();
    if (!draft) return false;
    const prev = Array.isArray(draft.pendingFoodLines) ? draft.pendingFoodLines : [];
    const merged = mergeFoodLinesByItem(prev, lines);
    const next = {
      ...draft,
      pendingFoodLines: merged,
      linkedFoodOrderIds: [],
      restaurantFolioSubtotal:
        (Math.round(Number(draft.restaurantFolioSubtotal)) || 0) + Math.round(Number(subtotalDelta) || 0),
    };
    saveBookingDraft(next);
    return true;
  } catch {
    return false;
  }
}

export function setResumeBookingModalFlag() {
  try {
    sessionStorage.setItem(RESUME_MODAL_KEY, "1");
  } catch {
    /* ignore */
  }
}

/** @returns {boolean} */
export function consumeResumeBookingModalFlag() {
  try {
    const v = sessionStorage.getItem(RESUME_MODAL_KEY);
    sessionStorage.removeItem(RESUME_MODAL_KEY);
    return v === "1";
  } catch {
    return false;
  }
}

export function setFoodDuringBookingSuccessFlag() {
  try {
    sessionStorage.setItem(FOOD_SUCCESS_KEY, "1");
  } catch {
    /* ignore */
  }
}

/** @returns {boolean} */
export function consumeFoodDuringBookingSuccessFlag() {
  try {
    const v = sessionStorage.getItem(FOOD_SUCCESS_KEY);
    sessionStorage.removeItem(FOOD_SUCCESS_KEY);
    return v === "1";
  } catch {
    return false;
  }
}
