import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, parseJson } from "../services/client.js";
import { formatLkr } from "../utils/formatLkr.js";
import "./Reservations.css";

function statusClass(status) {
  const s = (status || "").toLowerCase();
  return `res-room__status res-room__status--${s}`;
}

function sortByRoomNumber(a, b) {
  return Number(a.roomNumber) - Number(b.roomNumber);
}

export default function Reservations() {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roomTypeFilter, setRoomTypeFilter] = useState("all");
  const [maxPriceFilter, setMaxPriceFilter] = useState("");
  const [guestFilter, setGuestFilter] = useState("all");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErr("");
      const res = await api("/api/public/rooms");
      const data = await parseJson(res);
      if (cancelled) return;
      if (!res.ok) {
        setErr(data.error || "Could not load rooms");
        setRooms([]);
      } else {
        setRooms(Array.isArray(data) ? data : []);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const roomTypes = useMemo(() => {
    return [...new Set(rooms.map((r) => String(r.roomType || "").trim()).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b)
    );
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    return [...rooms]
      .filter((r) => {
        if (statusFilter === "all") return true;
        return String(r.status || "").toLowerCase() === statusFilter;
      })
      .filter((r) => {
        if (roomTypeFilter === "all") return true;
        return String(r.roomType || "") === roomTypeFilter;
      })
      .filter((r) => {
        if (!maxPriceFilter.trim()) return true;
        const parsed = Number(maxPriceFilter);
        if (!Number.isFinite(parsed) || parsed < 0) return true;
        return Number(r.basePricePerNight) <= parsed;
      })
      .filter((r) => {
        if (guestFilter === "all") return true;
        const wanted = Number(guestFilter);
        if (!Number.isFinite(wanted) || wanted < 1) return true;
        return Number(r.capacity) >= wanted;
      })
      .sort(sortByRoomNumber);
  }, [rooms, statusFilter, roomTypeFilter, maxPriceFilter, guestFilter]);

  function resetFilters() {
    setStatusFilter("all");
    setRoomTypeFilter("all");
    setMaxPriceFilter("");
    setGuestFilter("all");
  }

  return (
    <div className="reservations-page">
      <header className="res-header">
        <Link to="/" className="res-back">
          ← Maison Velour
        </Link>
      </header>
      <main className="res-main res-main--wide">
        <div className="res-title-row">
          <h1>Reservations</h1>
          <Link to="/offers" className="res-offers-btn">
            Offers
          </Link>
        </div>
        <p className="res-muted">All rooms are air conditioned.</p>

        {!loading && rooms.length > 0 && (
          <section className="res-filters" aria-label="Filter rooms">
            <div className="res-filters__grid">
              <label>
                Status
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All</option>
                  <option value="available">Available</option>
                  <option value="reserved">Reserved</option>
                  <option value="occupied">Occupied</option>
                  <option value="cleaning">Cleaning</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </label>
              <label>
                Room type
                <select value={roomTypeFilter} onChange={(e) => setRoomTypeFilter(e.target.value)}>
                  <option value="all">All</option>
                  {roomTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Max price (LKR)
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={maxPriceFilter}
                  onChange={(e) => setMaxPriceFilter(e.target.value)}
                  placeholder="No limit"
                />
              </label>
              <label>
                Guests
                <select value={guestFilter} onChange={(e) => setGuestFilter(e.target.value)}>
                  <option value="all">Any</option>
                  <option value="1">1+</option>
                  <option value="2">2+</option>
                  <option value="3">3+</option>
                  <option value="4">4+</option>
                  <option value="5">5+</option>
                </select>
              </label>
            </div>
            <div className="res-filters__foot">
              <p className="res-muted">
                Showing {filteredRooms.length} of {rooms.length} rooms
              </p>
              <button type="button" className="res-filters__clear" onClick={resetFilters}>
                Clear filters
              </button>
            </div>
          </section>
        )}

        {loading && <p className="res-muted">Loading rooms…</p>}
        {err && <p className="res-err">{err}</p>}

        {!loading && !err && rooms.length === 0 && (
          <p className="res-muted">No rooms are listed yet. Our room manager will publish inventory soon.</p>
        )}

        {!loading && rooms.length > 0 && (
          <ul className="res-room-grid">
            {filteredRooms.map((r) => {
              const photos = r.photos || [];
              const roomNo = String(r.roomNumber || "").padStart(3, "0");
              return (
              <li key={r._id} className="res-room-card">
                <div className="res-room__gallery" role="group" aria-label={`Photos for room ${roomNo}`}>
                  {photos.length > 0 ? (
                    <>
                      <div className="res-room__gallery-main">
                        <img src={photos[0].url} alt={`Room ${r.roomNumber}`} loading="lazy" />
                      </div>
                      {photos.length > 1 && (
                        <div className="res-room__gallery-thumbs">
                          {photos.slice(1).map((ph) => (
                            <img key={ph._id} src={ph.url} alt="" loading="lazy" />
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="res-room__gallery-placeholder">Photos coming soon</div>
                  )}
                </div>
                <div className="res-room__head">
                  <span className="res-room__number">Room_No {roomNo}</span>
                  <span className={statusClass(r.status)}>{r.status}</span>
                </div>
                <p className="res-room__type">{r.roomType}</p>
                {(r.variant || typeof r.airConditioned === "boolean") && (
                  <p className="res-room__variant">
                    {r.variant ? <span className="res-room__variant-name">{r.variant}</span> : null}
                    {r.variant && typeof r.airConditioned === "boolean" ? (
                      <span className="res-room__variant-dot"> · </span>
                    ) : null}
                    {typeof r.airConditioned === "boolean" ? <span>Air conditioned</span> : null}
                  </p>
                )}
                {r.description && <p className="res-room__desc">{r.description}</p>}
                <div className="res-room__meta">
                  <span>Floor {r.floor}</span>
                  <span>·</span>
                  <span>Up to {r.capacity} guests</span>
                </div>
                <p className="res-room__price">
                  From <strong>{formatLkr(r.basePricePerNight)}</strong> / night
                </p>
                <Link to={`/book?roomId=${encodeURIComponent(r._id)}`} className="res-book-now">
                  Book now
                </Link>
              </li>
            );
            })}
          </ul>
        )}

        {!loading && !err && rooms.length > 0 && filteredRooms.length === 0 && (
          <p className="res-muted">No rooms match your filters. Try relaxing one or more options.</p>
        )}

        <Link to="/" className="res-cta">
          Back to home
        </Link>
      </main>
    </div>
  );
}
