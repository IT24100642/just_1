import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, parseJson } from "../services/client.js";
import { clearBookingDraft, loadBookingDraft, saveBookingDraft } from "../utils/bookingDraftStorage.js";
import { formatLkr } from "../utils/formatLkr.js";
import { processAdvancePayment } from "../utils/advancePayment.js";
import { validateCustomerPhone } from "../utils/customerValidation.js";
import {
  ADVANCE_LKR,
  MAX_STAY_NIGHTS,
  computeBookingTotals,
  defaultCheckout,
  maxCheckoutDateStr,
  nightsBetween,
} from "../utils/bookingPricing.js";
import "./BookingFormModal.css";

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export default function BookingFormModal({
  detail,
  token,
  defaultName,
  defaultEmail,
  defaultPhone,
  initialDraft,
  onDraftConsumed,
  onClose,
  onSuccess,
}) {
  const navigate = useNavigate();
  const draftAppliedRef = useRef(false);
  const bookingType = detail?.type;
  const room = detail?.type === "room" ? detail.room : null;
  const offer = detail?.type === "offer" ? detail.offer : null;

  const [checkIn, setCheckIn] = useState(todayStr());
  const [checkOut, setCheckOut] = useState(() => defaultCheckout(todayStr()));
  const [fullName, setFullName] = useState(defaultName || "");
  const [contactEmail, setContactEmail] = useState(defaultEmail || "");
  const [phone, setPhone] = useState(defaultPhone || "");
  const [address, setAddress] = useState("");
  const [mealsAddLater, setMealsAddLater] = useState(false);
  const [specialRequests, setSpecialRequests] = useState("");
  const [advanceAck, setAdvanceAck] = useState(false);
  const [advancePaymentMethod, setAdvancePaymentMethod] = useState("online");
  const [showCardGateway, setShowCardGateway] = useState(false);
  const [pendingBookingBody, setPendingBookingBody] = useState(null);
  const [cardName, setCardName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [restaurantFolioSubtotal, setRestaurantFolioSubtotal] = useState(0);
  const [linkedFoodOrderIds, setLinkedFoodOrderIds] = useState([]);
  /** Room-folio items chosen during Book now → Restaurant (created on server when booking is submitted). */
  const [pendingFoodLines, setPendingFoodLines] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [availabilityMsg, setAvailabilityMsg] = useState("");
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [step, setStep] = useState(1);

  useEffect(() => {
    setFullName((prev) => prev || defaultName || "");
  }, [defaultName]);

  useEffect(() => {
    setContactEmail(defaultEmail || "");
  }, [defaultEmail]);

  useEffect(() => {
    setPhone((prev) => prev || defaultPhone || "");
  }, [defaultPhone]);

  useEffect(() => {
    draftAppliedRef.current = false;
  }, [bookingType, room?._id, offer?._id, initialDraft]);

  useEffect(() => {
    if (draftAppliedRef.current) return;
    const draft = initialDraft || loadBookingDraft();
    if (!draft) return;
    const matchRoom = bookingType === "room" && room?._id && String(draft.roomId) === String(room._id);
    const matchOffer = bookingType === "offer" && offer?._id && String(draft.offerId) === String(offer._id);
    if (!matchRoom && !matchOffer) return;
    draftAppliedRef.current = true;
    if (draft.checkIn) setCheckIn(draft.checkIn);
    if (draft.checkOut) setCheckOut(draft.checkOut);
    // Only apply non-empty values from draft.
    // This keeps the logged-in user's account details (passed as props) user-friendly,
    // even when an older draft stored empty strings for some fields.
    if (typeof draft.fullName === "string") {
      const v = draft.fullName.trim();
      if (v) setFullName(v);
    }
    if (typeof draft.contactEmail === "string") {
      const v = draft.contactEmail.trim();
      if (v) setContactEmail(v);
    }
    if (typeof draft.phone === "string") {
      const digits = draft.phone.replace(/\D/g, "").slice(0, 10);
      if (digits) setPhone(digits);
    }
    if (typeof draft.address === "string") {
      const v = draft.address.trim();
      if (v) setAddress(v);
    }
    if (typeof draft.mealsAddLater === "boolean") setMealsAddLater(draft.mealsAddLater);
    if (typeof draft.specialRequests === "string") setSpecialRequests(draft.specialRequests);
    if (typeof draft.advanceAck === "boolean") setAdvanceAck(draft.advanceAck);
    if (typeof draft.advancePaymentMethod === "string") {
      setAdvancePaymentMethod("online");
    }
    setRestaurantFolioSubtotal(Math.round(Number(draft.restaurantFolioSubtotal)) || 0);
    setLinkedFoodOrderIds(Array.isArray(draft.linkedFoodOrderIds) ? draft.linkedFoodOrderIds.map(String) : []);
    setPendingFoodLines(
      Array.isArray(draft.pendingFoodLines)
        ? draft.pendingFoodLines.map((row) => ({
            foodItemId: String(row?.foodItemId ?? row?.foodItem ?? "").trim(),
            quantity: Math.floor(Number(row?.quantity)) || 0,
          })).filter((row) => row.foodItemId && row.quantity > 0)
        : []
    );
    const restoredStep = Math.floor(Number(draft.resumeStep));
    if (restoredStep >= 1 && restoredStep <= 4) setStep(restoredStep);
    if (initialDraft) onDraftConsumed?.();
  }, [initialDraft, bookingType, room?._id, offer?._id, onDraftConsumed]);

  function goToRestaurantWhileBooking() {
    const draft = {
      roomId: bookingType === "room" ? room?._id : undefined,
      offerId: bookingType === "offer" ? offer?._id : undefined,
      checkIn,
      checkOut,
      fullName,
      contactEmail,
      phone,
      address,
      mealsAddLater,
      specialRequests,
      advanceAck,
      advancePaymentMethod,
      restaurantFolioSubtotal,
      linkedFoodOrderIds,
      pendingFoodLines,
      resumeStep: 3,
    };
    saveBookingDraft(draft);
    navigate("/restaurant?fromBookFlow=1");
  }

  const minCheckout = useMemo(() => defaultCheckout(checkIn), [checkIn]);
  const maxCheckout = useMemo(() => maxCheckoutDateStr(checkIn), [checkIn]);

  useEffect(() => {
    if (!checkIn || !minCheckout || !maxCheckout) return;
    setCheckOut((prev) => {
      if (!prev || prev <= checkIn) return minCheckout;
      if (prev > maxCheckout) return maxCheckout;
      if (prev < minCheckout) return minCheckout;
      return prev;
    });
  }, [checkIn, minCheckout, maxCheckout]);

  useEffect(() => {
    if (bookingType !== "room" || !room?._id) {
      setAvailabilityMsg("");
      setCheckingAvailability(false);
      return;
    }
    if (!checkIn || !checkOut) {
      setAvailabilityMsg("");
      setCheckingAvailability(false);
      return;
    }
    if (checkOut <= checkIn) {
      setAvailabilityMsg("");
      setCheckingAvailability(false);
      return;
    }
    let cancelled = false;
    setCheckingAvailability(true);
    (async () => {
      const q = new URLSearchParams({ checkIn, checkOut }).toString();
      const res = await api(`/api/public/rooms/${encodeURIComponent(room._id)}/availability?${q}`);
      const data = await parseJson(res);
      if (cancelled) return;
      if (!res.ok) {
        setAvailabilityMsg(data.error || "Could not check room availability.");
      } else {
        setAvailabilityMsg(data.available ? "" : data.reason || "This room is not available for selected dates.");
      }
      setCheckingAvailability(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [bookingType, room?._id, checkIn, checkOut]);

  const nights = useMemo(() => nightsBetween(checkIn, checkOut), [checkIn, checkOut]);

  const totals = useMemo(() => {
    if (nights < 1) {
      return { roomSubtotal: 0, mealSubtotal: 0, taxAmount: 0, totalAmount: 0, remainingAmount: 0 };
    }
    return computeBookingTotals({
      bookingType,
      room,
      offer,
      nights,
      breakfast: false,
      lunch: false,
      dinner: false,
    });
  }, [bookingType, room, offer, nights]);

  const folio = Math.max(0, Math.round(Number(restaurantFolioSubtotal)) || 0);
  const grandTotal = useMemo(() => {
    if (nights < 1) return 0;
    return totals.totalAmount + folio;
  }, [nights, totals.totalAmount, folio]);
  const grandRemaining = useMemo(() => Math.max(0, grandTotal - ADVANCE_LKR), [grandTotal]);

  function parseExpiryMonth(expRaw) {
    const exp = String(expRaw ?? "").trim();
    if (!/^\d{2}\/\d{2}$/.test(exp)) return { ok: false, month: null };
    const mm = Number(exp.slice(0, 2));
    if (!Number.isInteger(mm) || mm < 1 || mm > 12) return { ok: false, month: mm };
    return { ok: true, month: mm };
  }

  const advancePayCardReady = useMemo(() => {
    const num = cardNumber.replace(/\D/g, "");
    const cvv = cardCvv.replace(/\D/g, "");
    const expiryOk = parseExpiryMonth(cardExpiry).ok;
    return num.length === 16 && (cvv.length === 3 || cvv.length === 4) && expiryOk;
  }, [cardNumber, cardCvv, cardExpiry]);

  const title =
    bookingType === "room"
      ? `Book Room ${room?.roomNumber}`
      : bookingType === "offer"
        ? `Book offer: ${offer?.title}`
        : "Book";

  function validateStepTwo() {
    if (!fullName.trim() || !contactEmail.trim()) {
      setError("Full name and email are required.");
      return false;
    }
    const phoneCheck = validateCustomerPhone(phone);
    if (phoneCheck.error) {
      setError(phoneCheck.error);
      return false;
    }
    return true;
  }

  function goNext() {
    setError("");
    if (step === 1) {
      if (nights < 1) {
        setError("Choose a valid check-in and check-out.");
        return;
      }
      if (nights > MAX_STAY_NIGHTS) {
        setError(`Maximum stay is ${MAX_STAY_NIGHTS} nights. Adjust your check-out date.`);
        return;
      }
      if (availabilityMsg) {
        setError(availabilityMsg);
        return;
      }
    }
    if (step === 2 && !validateStepTwo()) return;
    setStep((s) => Math.min(4, s + 1));
  }

  function goBack() {
    setError("");
    setStep((s) => Math.max(1, s - 1));
  }

  const subtitleParts = [];
  if (bookingType === "room" && room?.variant) subtitleParts.push(room.variant);
  if (checkIn && checkOut) {
    try {
      const a = new Date(`${checkIn}T12:00:00`);
      const b = new Date(`${checkOut}T12:00:00`);
      subtitleParts.push(
        `${a.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} → ${b.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`
      );
    } catch {
      subtitleParts.push(`${checkIn} → ${checkOut}`);
    }
  }
  if (nights > 0) subtitleParts.push(`${nights} night${nights === 1 ? "" : "s"}`);

  /** Advance pay: card number, CVV lengths, and expiry month (01–12) in MM/YY. */
  function validateAdvanceCardLengths() {
    const num = cardNumber.replace(/\D/g, "");
    const cvv = cardCvv.replace(/\D/g, "");
    if (num.length !== 16) return "Enter all 16 digits of the card number.";
    if (cvv.length !== 3 && cvv.length !== 4) return "CVV must be 3 or 4 digits.";
    const exp = String(cardExpiry ?? "").trim();
    if (!/^\d{2}\/\d{2}$/.test(exp)) return "Enter expiry as MM/YY (e.g. 08/28).";
    if (!parseExpiryMonth(cardExpiry).ok) return "Expiry month must be between 01 and 12.";
    return "";
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!advanceAck) {
      setError(`You must confirm the compulsory advance of ${formatLkr(ADVANCE_LKR)}.`);
      return;
    }
    if (nights < 1) {
      setError("Choose a valid check-in and check-out.");
      return;
    }
    if (nights > MAX_STAY_NIGHTS) {
      setError(`Maximum stay is ${MAX_STAY_NIGHTS} nights. Adjust your check-out date.`);
      return;
    }
    if (availabilityMsg) {
      setError(availabilityMsg);
      return;
    }
    if (!fullName.trim() || !contactEmail.trim()) {
      setError("Full name and email are required.");
      return;
    }
    const phoneCheck = validateCustomerPhone(phone);
    if (phoneCheck.error) {
      setError(phoneCheck.error);
      return;
    }
    const hasPendingFood = pendingFoodLines.length > 0;
    if (folio > 0 && linkedFoodOrderIds.length === 0 && !hasPendingFood) {
      setError(
        "Restaurant charges are on your bill but no menu selection is saved. Open the restaurant again from this form to add food, or refresh the page."
      );
      return;
    }
    if (folio === 0 && (linkedFoodOrderIds.length > 0 || hasPendingFood)) {
      setError("Clear your session draft and try again, or match restaurant charges to your saved selections.");
      return;
    }

    setSubmitting(true);
    try {
      const body = {
        checkIn,
        checkOut,
        fullName: fullName.trim(),
        contactEmail: contactEmail.trim(),
        phone: phoneCheck.phone,
        address: address.trim(),
        mealsAddLater,
        specialRequests: specialRequests.trim(),
        advanceAcknowledged: true,
        advancePaymentCompleted: true,
        restaurantFolioSubtotal: folio,
        linkedFoodOrderIds,
        ...(hasPendingFood ? { pendingFoodLines } : {}),
      };
      if (bookingType === "room") body.roomId = room._id;
      else body.offerId = offer._id;

      if (advancePaymentMethod === "online") {
        setPendingBookingBody(body);
        setShowCardGateway(true);
        return;
      }

      await processAdvancePayment(ADVANCE_LKR, { method: advancePaymentMethod });
      const res = await api("/api/customer-auth/bookings", { method: "POST", body: JSON.stringify(body) }, token);
      const data = await parseJson(res);
      if (!res.ok) throw new Error(data.error || "Booking failed");
      clearBookingDraft();
      onSuccess?.(data);
    } catch (err) {
      setError(err.message || "Booking failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCardGatewayPay() {
    if (!pendingBookingBody) return;
    const cardErr = validateAdvanceCardLengths();
    if (cardErr) {
      setError(cardErr);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await processAdvancePayment(ADVANCE_LKR, {
        method: "online",
        cardLast4: cardNumber.replace(/\D/g, "").slice(-4),
      });
      const res = await api("/api/customer-auth/bookings", { method: "POST", body: JSON.stringify(pendingBookingBody) }, token);
      const data = await parseJson(res);
      if (!res.ok) throw new Error(data.error || "Booking failed");
      clearBookingDraft();
      setShowCardGateway(false);
      setPendingBookingBody(null);
      onSuccess?.(data);
    } catch (err) {
      setError(err.message || "Booking failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="booking-modal-overlay" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="booking-modal" role="dialog" aria-labelledby="booking-modal-title">
        <div className="booking-modal__head">
          <div className="bk-head-left">
            <div className="bk-room-tag">
              {bookingType === "room"
                ? `${room?.roomType || "Room"} · Room ${room?.roomNumber || "—"}`
                : `Offer · ${offer?.title || "Selected package"}`}
            </div>
            <h2 id="booking-modal-title" className="bk-title">Reserve your stay</h2>
            <p className="bk-subtitle">{subtitleParts.join(" · ")}</p>
          </div>
          <div className="bk-badge">{nights} night{nights === 1 ? "" : "s"}</div>
          <button type="button" className="booking-modal__close" onClick={() => onClose?.()} aria-label="Close">
            ×
          </button>
        </div>

        <div className="bk-steps">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="bk-step">
              <div className={`bk-step-dot ${idx < step ? "done" : idx === step ? "active" : "idle"}`}>
                {idx < step ? "✓" : idx}
              </div>
              <div className={`bk-step-label ${idx === step ? "active" : ""}`}>
                {idx === 1 ? "Stay" : idx === 2 ? "Details" : idx === 3 ? "Extras" : "Confirm"}
              </div>
              {idx < 4 && <div className="bk-step-line" />}
            </div>
          ))}
        </div>

        <form className="booking-modal__form" onSubmit={handleSubmit}>
          <div className={`bk-panel ${step === 1 ? "visible" : ""}`}>
            <div className="bk-dates">
              <label className="booking-modal__label">
                Check-in <span className="booking-modal__req">*</span>
                <input type="date" value={checkIn} min={todayStr()} onChange={(e) => setCheckIn(e.target.value)} required />
              </label>
              <label className="booking-modal__label">
                Check-out <span className="booking-modal__req">*</span>
                <input
                  type="date"
                  value={checkOut}
                  min={minCheckout || undefined}
                  max={maxCheckout || undefined}
                  onChange={(e) => {
                    let v = e.target.value;
                    if (maxCheckout && v > maxCheckout) v = maxCheckout;
                    if (minCheckout && v && v < minCheckout) v = minCheckout;
                    setCheckOut(v);
                  }}
                  required
                />
              </label>
            </div>
            <p className="booking-modal__date-hint">
              Minimum 1 night · Maximum <strong>{MAX_STAY_NIGHTS} nights</strong>.
            </p>
            {bookingType === "room" && checkingAvailability && (
              <p className="booking-modal__date-hint">Checking room availability…</p>
            )}
            {bookingType === "room" && availabilityMsg && (
              <p className="booking-modal__error">{availabilityMsg}</p>
            )}
          </div>

          <div className={`bk-panel ${step === 2 ? "visible" : ""}`}>
            <div className="booking-modal__grid">
              <label className="booking-modal__label">
                Full name <span className="booking-modal__req">*</span>
                <input
                  name="fullName"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  required
                />
              </label>
              <label className="booking-modal__label">
                Email <span className="booking-modal__req">*</span>
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </label>
            </div>
            <div className="booking-modal__grid">
              <label className="booking-modal__label">
                Phone <span className="booking-modal__req">*</span>
                <input
                  name="phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="0771234567"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={10}
                  pattern="[0-9]{10}"
                  title="10 digits, numbers only"
                  required
                />
                <span className="booking-modal__field-hint">10 digits, numbers only (e.g. local mobile).</span>
              </label>
              <label className="booking-modal__label">
                Address
                <input
                  name="address"
                  autoComplete="street-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="City, Country"
                />
              </label>
            </div>
          </div>

          <div className={`bk-panel ${step === 3 ? "visible" : ""}`}>
            <fieldset className="booking-modal__meals">
              <legend>Restaurant &amp; meals</legend>
              <p className="booking-modal__meals-intro">
                Open the restaurant to add food to your cart. Your room booking details are saved — after you place your food
                order you&apos;ll come back here automatically to finish the reservation. Food is added to your room folio.
              </p>
              <button type="button" className="booking-modal__restaurant-btn" onClick={goToRestaurantWhileBooking}>
                Browse menu &amp; order
              </button>
              <label className="booking-modal__check booking-modal__check--later">
                <input type="checkbox" checked={mealsAddLater} onChange={(e) => setMealsAddLater(e.target.checked)} />
                I&apos;ll add or decide on meals later
              </label>
            </fieldset>
            <label className="booking-modal__label">
              Special requests
              <textarea rows={3} value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} placeholder="Any special requirements or preferences…" />
            </label>
          </div>

          <div className={`bk-panel ${step === 4 ? "visible" : ""}`}>
            <div className="booking-modal__summary">
              <div className="booking-modal__summary-row">
                <span>
                  {nights < 1
                    ? "Room / package (select dates)"
                    : `Room / package (${formatLkr(Math.round(totals.roomSubtotal / nights))} × ${nights} night${nights === 1 ? "" : "s"})`}
                </span>
                <span>{nights < 1 ? "—" : formatLkr(totals.roomSubtotal)}</span>
              </div>
              <div className="booking-modal__summary-row">
                <span>Tax (12%)</span>
                <span>{nights < 1 ? "—" : formatLkr(totals.taxAmount)}</span>
              </div>
              {folio > 0 && (
                <div className="booking-modal__summary-row booking-modal__summary-row--folio">
                  <span>Restaurant (room folio)</span>
                  <span>{formatLkr(folio)}</span>
                </div>
              )}
              <div className="booking-modal__summary-row booking-modal__summary-row--total">
                <span>Total</span>
                <span>{nights < 1 ? "—" : formatLkr(grandTotal)}</span>
              </div>
              <div className="booking-modal__summary-row booking-modal__summary-row--advance">
                <span>Advance (compulsory)</span>
                <span>{formatLkr(ADVANCE_LKR)}</span>
              </div>
              <div className="booking-modal__summary-row booking-modal__summary-row--remaining">
                <span>Remaining (pay at hotel)</span>
                <span>{nights < 1 ? "—" : formatLkr(grandRemaining)}</span>
              </div>
            </div>

            <label className="booking-modal__label">
              Advance payment method
              <select
                value={advancePaymentMethod}
                onChange={(e) => setAdvancePaymentMethod(e.target.value)}
              >
                <option value="online">Online</option>
              </select>
            </label>

            <label className="booking-modal__check booking-modal__check--advance">
              <input type="checkbox" checked={advanceAck} onChange={(e) => setAdvanceAck(e.target.checked)} />
              I agree to pay the compulsory advance of {formatLkr(ADVANCE_LKR)} to confirm this booking (remaining balance is due at the hotel).
            </label>
          </div>

          {error && <p className="booking-modal__error">{error}</p>}

          <div className="bk-footer">
            <button type="button" className="bk-btn bk-btn-ghost" onClick={goBack} style={{ visibility: step > 1 ? "visible" : "hidden" }}>
              ← Back
            </button>
            {step < 4 ? (
              <button type="button" className="bk-btn bk-btn-primary" onClick={goNext}>
                Continue →
              </button>
            ) : (
              <button type="submit" className="booking-modal__submit" disabled={submitting}>
                {submitting ? "Submitting…" : "Confirm reservation"}
              </button>
            )}
          </div>
        </form>

        {showCardGateway ? (
          <div className="booking-modal__gateway-overlay" role="presentation" onClick={() => !submitting && setShowCardGateway(false)}>
            <div className="booking-modal__gateway" role="dialog" aria-labelledby="card-gateway-title" onClick={(e) => e.stopPropagation()}>
              <h3 id="card-gateway-title">Online payment gateway</h3>
              <p className="booking-modal__gateway-hint">Pay advance {formatLkr(ADVANCE_LKR)} to confirm reservation.</p>
              <label className="booking-modal__label">
                Cardholder name
                <input
                  value={cardName}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^a-zA-Z\s.'-]/g, "");
                    setCardName(clean);
                  }}
                  placeholder="Name on card"
                />
              </label>
              <label className="booking-modal__label">
                Card number
                <input
                  value={cardNumber}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 16);
                    const groups = digits.match(/.{1,4}/g) || [];
                    setCardNumber(groups.join(" "));
                  }}
                  placeholder="1234 5678 9012 3456"
                  inputMode="numeric"
                />
              </label>
              <div className="booking-modal__grid">
                <label className="booking-modal__label">
                  Expiry (MM/YY)
                  <input
                    value={cardExpiry}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                      const mm = digits.slice(0, 2);
                      const yy = digits.slice(2, 4);
                      setCardExpiry(yy ? `${mm}/${yy}` : mm);
                    }}
                    placeholder="08/28"
                  />
                </label>
                <label className="booking-modal__label">
                  CVV
                  <input value={cardCvv} onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="123" inputMode="numeric" />
                </label>
              </div>
              <div className="booking-modal__gateway-actions">
                <button type="button" className="booking-modal__gateway-cancel" disabled={submitting} onClick={() => setShowCardGateway(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="booking-modal__gateway-pay"
                  disabled={submitting || !advancePayCardReady}
                  onClick={handleCardGatewayPay}
                >
                  {submitting ? "Processing…" : `Pay ${formatLkr(ADVANCE_LKR)} & confirm`}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
