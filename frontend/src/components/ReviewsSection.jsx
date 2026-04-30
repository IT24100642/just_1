import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, parseJson } from "../services/client.js";
import { useCustomerAuth } from "../context/CustomerAuthContext.jsx";
import { useCustomerStayContext } from "../hooks/useCustomerStayContext.js";

function stars(n) {
  return "★".repeat(Number(n) || 0) + "☆".repeat(5 - (Number(n) || 0));
}

function countWords(value) {
  return String(value || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function reviewOwnerId(review) {
  const raw = review?.customer;
  if (!raw) return "";
  if (typeof raw === "string") return raw;
  if (typeof raw === "object" && raw._id) return String(raw._id);
  return "";
}

export default function ReviewsSection() {
  const navigate = useNavigate();
  const { ready, isAuthenticated, token, user } = useCustomerAuth();
  const { inStay, stayLoading } = useCustomerStayContext(token, ready, isAuthenticated);
  const reviewActionsLocked = isAuthenticated && (stayLoading || !inStay);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editReview, setEditReview] = useState(null);
  const [form, setForm] = useState({ reviewerName: "", text: "", rating: 1 });
  const [starHover, setStarHover] = useState(0);
  const [busy, setBusy] = useState(false);
  const reviewWordCount = countWords(form.text);

  async function loadReviews() {
    const res = await api("/api/public/reviews");
    const data = await parseJson(res);
    if (!res.ok) {
      setError(data.error || "Could not load reviews");
      setReviews([]);
      return;
    }
    setReviews(Array.isArray(data) ? data : []);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      await loadReviews();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!modalOpen) setStarHover(0);
  }, [modalOpen]);

  const ownReviews = useMemo(
    () => reviews.filter((r) => reviewOwnerId(r) === String(user?.id)),
    [reviews, user?.id]
  );

  function openCreate() {
    if (!ready || !isAuthenticated) {
      navigate(`/account/login?returnTo=${encodeURIComponent("/")}`);
      return;
    }
    if (stayLoading) return;
    if (!inStay) {
      setError("You can share a review only after reception has checked you in, during your stay.");
      return;
    }
    setEditReview(null);
    setError("");
    setForm({ reviewerName: "", text: "", rating: 1 });
    setModalOpen(true);
  }

  function openEdit(review) {
    if (stayLoading) return;
    if (!inStay) {
      setError("You can update your review only after reception has checked you in.");
      return;
    }
    setEditReview(review);
    setError("");
    const r = Number(review.rating);
    const rating = Number.isInteger(r) && r >= 1 && r <= 5 ? r : 1;
    setForm({ reviewerName: review.reviewerName || "", text: review.text || "", rating });
    setModalOpen(true);
  }

  async function submit() {
    setBusy(true);
    setError("");
    const rating = Number(form.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setBusy(false);
      setError("Rating must be between 1 and 5 stars.");
      return;
    }
    if (!editReview) {
      const wordCount = countWords(form.text);
      if (wordCount < 5) {
        setBusy(false);
        setError("Cannot add a short review. Review must contain at least 5 words.");
        return;
      }
    }
    const payload = editReview
      ? { rating }
      : { reviewerName: String(form.reviewerName || "").trim(), text: form.text, rating, category: "other" };
    const path = editReview ? `/api/customer-auth/reviews/${editReview._id}` : "/api/customer-auth/reviews";
    const method = editReview ? "PATCH" : "POST";
    const res = await api(path, { method, body: JSON.stringify(payload) }, token);
    const data = await parseJson(res);
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not save review");
      return;
    }
    setModalOpen(false);
    setEditReview(null);
    await loadReviews();
  }

  async function removeOwnReview(id) {
    setBusy(true);
    setError("");
    const res = await api(`/api/customer-auth/reviews/${id}`, { method: "DELETE" }, token);
    const data = await parseJson(res);
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not delete review");
      return;
    }
    await loadReviews();
  }

  return (
    <section id="testimonials">
      <div className="reveal visible">
        <span className="section-label">Guest Voices</span>
        <h2 className="section-title testimonials-heading">
          Stories from <em>our guests</em>
        </h2>
        <div className="divider" />
      </div>

      {loading && <p>Loading reviews…</p>}
      {error && !modalOpen && <p className="portal-login-error">{error}</p>}

      {!loading && (
        <div className="testimonials-grid" id="reviewsGrid">
          {reviews.length === 0 ? (
            <p>No reviews yet. Be the first to share your stay.</p>
          ) : (
            reviews.map((r) => {
              const isOwnReview = reviewOwnerId(r) === String(user?.id);
              return (
              <div className="review-card reveal visible" key={r._id} data-user-review={isOwnReview ? "true" : "false"}>
                <div className="review-actions">
                  {isOwnReview && (
                    <>
                      <button
                        type="button"
                        className="btn-review-action edit"
                        onClick={() => openEdit(r)}
                        disabled={reviewActionsLocked}
                      >
                        Edit stars
                      </button>
                      <button type="button" className="btn-review-action delete" onClick={() => removeOwnReview(r._id)} disabled={busy}>
                        Delete
                      </button>
                    </>
                  )}
                </div>
                <div className="stars">{stars(r.rating)}</div>
                <p className="review-text">"{r.text}"</p>
                {r.adminReply ? (
                  <p className="review-admin-reply" style={{ fontSize: "0.9rem", opacity: 0.9, marginTop: 8 }}>
                    <strong>Maison Velour:</strong> {r.adminReply}
                  </p>
                ) : null}
                <div className="reviewer">
                  <div className="reviewer-avatar">{String(r.customerEmail || "?")[0]?.toUpperCase()}</div>
                  <div className="reviewer-info">
                    <strong>{String(r.reviewerName || "").trim() || `Guest #${r.customerNumber}`}</strong>
                    <span>
                      {isOwnReview ? "Your review" : "Verified guest review"}
                    </span>
                  </div>
                </div>
              </div>
            );
            })
          )}
        </div>
      )}

      <div className="add-review-wrap reveal visible">
        <button type="button" className="btn-add-review" onClick={openCreate} disabled={reviewActionsLocked}>
          + Share Your Experience
        </button>
        <span className="add-review-note">
          {!isAuthenticated
            ? "Sign in required to submit a review"
            : stayLoading
              ? "Checking your stay…"
              : !inStay
                ? "Reviews can be submitted only after reception checks you in, during your stay."
                : `You have ${ownReviews.length} review(s)`}
        </span>
      </div>

      {modalOpen && (
        <div className="modal-overlay open" role="dialog" aria-modal="true">
          <div className="modal">
            <button
              type="button"
              className="modal-close"
              onClick={() => {
                setModalOpen(false);
                setError("");
              }}
              aria-label="Close"
            >
              ×
            </button>
            <h3>{editReview ? "Edit your review" : "Share your stay"}</h3>
            {error ? (
              <p
                className="portal-login-error"
                role="alert"
                style={{
                  marginTop: 8,
                  marginBottom: 12,
                  fontWeight: 700,
                  color: "#b42318",
                  background: "#fef3f2",
                  border: "1px solid #fecdca",
                  borderRadius: 8,
                  padding: "10px 12px",
                }}
              >
                {error}
              </p>
            ) : null}
            <div className="form-group">
              <label id="review-rating-label">Rating</label>
              <div
                className="review-form-star-row"
                role="group"
                aria-labelledby="review-rating-label"
                aria-describedby="review-rating-hint"
              >
                {[1, 2, 3, 4, 5].map((n) => {
                  const preview = starHover > 0 ? starHover : form.rating;
                  const filled = n <= preview;
                  return (
                    <button
                      key={n}
                      type="button"
                      className={`review-form-star-btn${filled ? " is-on" : ""}`}
                      onMouseEnter={() => setStarHover(n)}
                      onMouseLeave={() => setStarHover(0)}
                      onClick={() => setForm((p) => ({ ...p, rating: n }))}
                      aria-label={`${n} star${n > 1 ? "s" : ""}`}
                    >
                      ★
                    </button>
                  );
                })}
              </div>
              <p id="review-rating-hint" className="review-form-rating-hint">
                Tap the stars to rate from 1 to 5.
              </p>
            </div>
            {!editReview ? (
              <div className="form-group">
                <label>Your Name (optional)</label>
                <input
                  type="text"
                  value={form.reviewerName}
                  onChange={(e) => setForm((p) => ({ ...p, reviewerName: e.target.value }))}
                  placeholder="Enter your name"
                  maxLength={80}
                />
              </div>
            ) : null}
            {!editReview ? (
              <div className="form-group">
                <label>Your Review</label>
                <textarea
                  rows={4}
                  value={form.text}
                  onChange={(e) => setForm((p) => ({ ...p, text: e.target.value }))}
                  placeholder="Tell us about your experience…"
                />
                <p
                  className="portal-login-hint"
                  style={{
                    marginTop: 6,
                    color: reviewWordCount < 5 ? "#b42318" : "#475467",
                    fontWeight: reviewWordCount < 5 ? 600 : 400,
                  }}
                >
                  Minimum 5 words required. Current: {reviewWordCount}
                </p>
              </div>
            ) : (
              <p className="portal-login-hint" style={{ marginTop: -6, marginBottom: 8 }}>
                After posting, you can only edit the star rating.
              </p>
            )}
            <button type="button" className="btn-submit" onClick={submit} disabled={busy}>
              {busy ? "Saving…" : editReview ? "Save changes" : "Submit review"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
