import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api, apiUpload, parseJson } from "../services/client.js";
import { useStaffAuth } from "../context/StaffAuthContext.jsx";
import "../admin/Panel.css";
import { formatLkr } from "../utils/formatLkr.js";
import "./RoomManagement.css";

const STATUSES = ["Available", "Reserved", "Occupied", "Cleaning", "Maintenance"];
const M_STATUSES = ["scheduled", "in_progress", "completed", "cancelled"];
const H_STATUSES = ["pending", "in_progress", "completed", "cancelled"];
const MAINT_ASSIGNMENT_OPTIONS = [
  { value: "", label: "— Unassigned —" },
  { value: "plumber", label: "Plumber" },
  { value: "room_helper", label: "Room Helper" },
  { value: "electrician", label: "Electrician" },
];
const HOUSEKEEPING_GROUP_OPTIONS = [
  { value: "", label: "— Unassigned —" },
  { value: "group-01", label: "Group-01" },
  { value: "group-02", label: "Group-02" },
  { value: "group-03", label: "Group-03" },
  { value: "group-04", label: "Group-04" },
  { value: "group-05", label: "Group-05" },
];

function sortRoomsByNumber(a, b) {
  return Number(a.roomNumber) - Number(b.roomNumber);
}

export default function RoomManagement() {
  const { token, profile } = useStaffAuth();
  const [rooms, setRooms] = useState([]);
  const [offers, setOffers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [maintenanceRoom, setMaintenanceRoom] = useState(null);
  const [offerEditingId, setOfferEditingId] = useState(null);
  const [offerForm, setOfferForm] = useState({
    title: "",
    description: "",
    packagePrice: 0,
    active: true,
    roomIds: [],
  });
  const [staffList, setStaffList] = useState([]);
  const [err, setErr] = useState("");
  const [detail, setDetail] = useState(null);
  const [detailForm, setDetailForm] = useState({
    description: "",
    basePricePerNight: 0,
    status: "Available",
  });

  const [mForm, setMForm] = useState({
    title: "",
    notes: "",
    status: "scheduled",
    assignedRole: "",
    scheduledFor: "",
  });
  const [maintenanceEditingId, setMaintenanceEditingId] = useState(null);
  const [hForm, setHForm] = useState({
    task: "",
    notes: "",
    status: "pending",
    assignedGroup: "",
  });
  const [photoUploading, setPhotoUploading] = useState(false);
  const [offerPhotoUploading, setOfferPhotoUploading] = useState(false);
  const [pendingOfferPhotos, setPendingOfferPhotos] = useState([]);

  const loadRooms = useCallback(async () => {
    setErr("");
    const res = await api("/api/staff-portal/rooms", {}, token);
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || "Could not load rooms");
      return;
    }
    setRooms(data);
  }, [token]);

  const loadStaff = useCallback(async () => {
    const res = await api("/api/staff-portal/assignable-staff", {}, token);
    const data = await parseJson(res);
    if (res.ok) setStaffList(data);
  }, [token]);

  const loadOffers = useCallback(async () => {
    const res = await api("/api/staff-portal/offers", {}, token);
    const data = await parseJson(res);
    if (res.ok) setOffers(Array.isArray(data) ? data : []);
  }, [token]);

  const loadNotifications = useCallback(async () => {
    if (!token) return;
    const res = await api("/api/staff-portal/notifications", {}, token);
    const data = await parseJson(res);
    if (res.ok) setNotifications(Array.isArray(data) ? data : []);
  }, [token]);

  const loadDetail = useCallback(
    async (id) => {
      if (!id) {
        setDetail(null);
        return;
      }
      setErr("");
      const res = await api(`/api/staff-portal/rooms/${id}`, {}, token);
      const data = await parseJson(res);
      if (!res.ok) {
        setErr(data.error || "Could not load room");
        return;
      }
      setDetail(data);
    },
    [token]
  );

  const loadMaintenanceRoom = useCallback(
    async (id) => {
      if (!id) {
        setMaintenanceRoom(null);
        return;
      }
      setErr("");
      const res = await api(`/api/staff-portal/rooms/${id}`, {}, token);
      const data = await parseJson(res);
      if (!res.ok) {
        setErr(data.error || "Could not load room maintenance");
        return;
      }
      setMaintenanceRoom(data);
    },
    [token]
  );

  useEffect(() => {
    loadRooms();
    loadStaff();
    loadOffers();
    loadNotifications();
  }, [loadRooms, loadStaff, loadOffers, loadNotifications]);

  useEffect(() => {
    if (!detail) return;
    setDetailForm({
      description: detail.description || "",
      basePricePerNight: detail.basePricePerNight ?? 0,
      status: detail.status || "Available",
    });
  }, [detail?._id]);

  const isBookingLockedRoom = detail?.status === "Reserved" || detail?.status === "Occupied";

  if (profile?.roleName !== "Room Manager") {
    return <Navigate to="/staff/dashboard" replace />;
  }

  function openManage(room) {
    loadDetail(room._id);
  }

  async function saveRoomDetails(e) {
    e.preventDefault();
    if (!detail) return;
    setErr("");
    const res = await api(
      `/api/staff-portal/rooms/${detail._id}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          description: detailForm.description,
          basePricePerNight: detailForm.basePricePerNight,
          status: detailForm.status,
        }),
      },
      token
    );
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || "Save failed");
      return;
    }
    await loadRooms();
    await loadDetail(detail._id);
  }

  async function uploadRoomPhoto(file) {
    if (!detail?._id || !file) return;
    if (isBookingLockedRoom) {
      setErr("Cannot modify room photos while the room is reserved or occupied.");
      return;
    }
    setErr("");
    setPhotoUploading(true);
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const res = await apiUpload(`/api/staff-portal/rooms/${detail._id}/photos`, fd, token);
      const data = await parseJson(res);
      if (!res.ok) {
        setErr(data.error || "Upload failed");
        return;
      }
      await loadDetail(detail._id);
      await loadRooms();
    } finally {
      setPhotoUploading(false);
    }
  }

  async function deleteRoomPhoto(photoId) {
    if (!detail?._id || !confirm("Remove this photo from the room?")) return;
    if (isBookingLockedRoom) {
      setErr("Cannot modify room photos while the room is reserved or occupied.");
      return;
    }
    setErr("");
    const res = await api(`/api/staff-portal/rooms/${detail._id}/photos/${photoId}`, { method: "DELETE" }, token);
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || "Could not delete photo");
      return;
    }
    await loadDetail(detail._id);
    await loadRooms();
  }

  async function uploadOfferPhotoByOfferId(offerId, file) {
    if (!offerId || !file) return true;
    setErr("");
    const fd = new FormData();
    fd.append("photo", file);
    const res = await apiUpload(`/api/staff-portal/offers/${offerId}/photos`, fd, token);
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || "Upload failed");
      return false;
    }
    return true;
  }

  async function uploadOfferPhoto(file) {
    if (!file) return;
    if (!offerEditingId) {
      setPendingOfferPhotos((prev) => [...prev, file]);
      return;
    }
    setOfferPhotoUploading(true);
    try {
      const ok = await uploadOfferPhotoByOfferId(offerEditingId, file);
      if (!ok) return;
      await loadOffers();
    } finally {
      setOfferPhotoUploading(false);
    }
  }

  async function deleteOfferPhoto(photoId) {
    if (!offerEditingId || !confirm("Remove this photo from the offer?")) return;
    setErr("");
    const res = await api(`/api/staff-portal/offers/${offerEditingId}/photos/${photoId}`, { method: "DELETE" }, token);
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || "Could not delete photo");
      return;
    }
    await loadOffers();
  }

  function resetOfferForm() {
    setOfferEditingId(null);
    setOfferForm({
      title: "",
      description: "",
      packagePrice: 0,
      active: true,
      roomIds: [],
    });
    setPendingOfferPhotos([]);
  }

  function startEditOffer(offer) {
    setOfferEditingId(offer._id);
    setOfferForm({
      title: offer.title || "",
      description: offer.description || "",
      packagePrice: offer.packagePrice ?? 0,
      active: offer.active !== false,
      roomIds: (offer.rooms || []).map((r) => r._id).filter(Boolean),
    });
    setErr("");
  }

  const editingOffer = offerEditingId ? offers.find((o) => o._id === offerEditingId) : null;

  async function submitOffer(e) {
    e.preventDefault();
    setErr("");
    if (offerForm.roomIds.length < 2) {
      setErr("Select at least two rooms for each offer.");
      return;
    }
    const body = {
      title: offerForm.title.trim(),
      description: offerForm.description.trim(),
      packagePrice: Number(offerForm.packagePrice) || 0,
      active: offerForm.active,
      roomIds: offerForm.roomIds,
    };
    if (!body.title) {
      setErr("Offer title is required.");
      return;
    }
    const isEdit = Boolean(offerEditingId);
    const res = await api(
      isEdit ? `/api/staff-portal/offers/${offerEditingId}` : "/api/staff-portal/offers",
      {
        method: isEdit ? "PATCH" : "POST",
        body: JSON.stringify(body),
      },
      token
    );
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || "Could not save offer");
      return;
    }

    if (!isEdit && pendingOfferPhotos.length > 0) {
      setOfferPhotoUploading(true);
      try {
        for (const photo of pendingOfferPhotos) {
          const ok = await uploadOfferPhotoByOfferId(data?._id, photo);
          if (!ok) break;
        }
      } finally {
        setOfferPhotoUploading(false);
      }
    }

    await loadOffers();
    resetOfferForm();
  }
  function removePendingOfferPhoto(index) {
    setPendingOfferPhotos((prev) => prev.filter((_, i) => i !== index));
  }


  async function deleteOffer(id) {
    if (!confirm("Delete this offer? It will no longer appear on the public Reservations page.")) return;
    setErr("");
    const res = await api(`/api/staff-portal/offers/${id}`, { method: "DELETE" }, token);
    if (!res.ok) {
      setErr((await parseJson(res)).error || "Delete failed");
      return;
    }
    if (offerEditingId === id) resetOfferForm();
    loadOffers();
  }

  async function toggleOfferHidden(offer) {
    if (!offer?._id) return;
    const nextActive = !Boolean(offer.active);
    const label = nextActive ? "unhide" : "hide";
    if (!confirm(`Are you sure you want to ${label} this offer?`)) return;
    setErr("");
    const res = await api(
      `/api/staff-portal/offers/${offer._id}`,
      { method: "PATCH", body: JSON.stringify({ active: nextActive }) },
      token
    );
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || "Update failed");
      return;
    }
    if (offerEditingId === offer._id) {
      setOfferForm((f) => ({ ...f, active: nextActive }));
    }
    loadOffers();
  }

  function resetMaintenanceForm() {
    setMaintenanceEditingId(null);
    setMForm({
      title: "",
      notes: "",
      status: "scheduled",
      assignedRole: "",
      scheduledFor: "",
    });
  }

  function toDateTimeLocalValue(input) {
    if (!input) return "";
    const d = new Date(input);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function startEditMaintenance(rec) {
    setMaintenanceEditingId(rec._id);
    setMForm({
      title: rec.title || "",
      notes: rec.notes || "",
      status: rec.status || "scheduled",
      assignedRole: rec.assignedRole || "",
      scheduledFor: toDateTimeLocalValue(rec.scheduledFor),
    });
  }

  async function addMaintenance(e) {
    e.preventDefault();
    if (!maintenanceRoom?._id) return;
    setErr("");
    const body = {
      title: mForm.title.trim(),
      notes: mForm.notes.trim(),
      status: mForm.status,
      assignedRole: mForm.assignedRole || "",
      scheduledFor: mForm.scheduledFor || null,
    };
    const isEdit = Boolean(maintenanceEditingId);
    const res = await api(
      isEdit ? `/api/staff-portal/maintenance/${maintenanceEditingId}` : `/api/staff-portal/rooms/${maintenanceRoom._id}/maintenance`,
      {
        method: isEdit ? "PATCH" : "POST",
        body: JSON.stringify(body),
      },
      token
    );
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || (isEdit ? "Could not update maintenance record" : "Could not add maintenance record"));
      return;
    }
    resetMaintenanceForm();
    await loadMaintenanceRoom(maintenanceRoom._id);
  }

  async function addHousekeeping(e) {
    e.preventDefault();
    if (!detail) return;
    setErr("");
    const body = {
      task: hForm.task.trim(),
      notes: hForm.notes.trim(),
      status: hForm.status,
      assignedGroup: hForm.assignedGroup || "",
    };
    const res = await api(`/api/staff-portal/rooms/${detail._id}/housekeeping`, {
      method: "POST",
      body: JSON.stringify(body),
    }, token);
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || "Could not add housekeeping record");
      return;
    }
    setHForm({ task: "", notes: "", status: "pending", assignedGroup: "" });
    loadDetail(detail._id);
  }

  async function patchMaintenance(rec, patch) {
    setErr("");
    const res = await api(`/api/staff-portal/maintenance/${rec._id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }, token);
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || "Update failed");
      return;
    }
    if (maintenanceRoom?._id) loadMaintenanceRoom(maintenanceRoom._id);
  }

  async function deleteMaintenance(id) {
    if (!confirm("Remove this maintenance entry?")) return;
    setErr("");
    const res = await api(`/api/staff-portal/maintenance/${id}`, { method: "DELETE" }, token);
    if (!res.ok) {
      setErr((await parseJson(res)).error || "Delete failed");
      return;
    }
    if (maintenanceRoom?._id) loadMaintenanceRoom(maintenanceRoom._id);
  }

  async function patchHousekeeping(rec, patch) {
    setErr("");
    const res = await api(`/api/staff-portal/housekeeping/${rec._id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }, token);
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || "Update failed");
      return;
    }
    loadDetail(detail._id);
  }

  async function deleteHousekeeping(id) {
    if (!confirm("Remove this housekeeping entry?")) return;
    setErr("");
    const res = await api(`/api/staff-portal/housekeeping/${id}`, { method: "DELETE" }, token);
    if (!res.ok) {
      setErr((await parseJson(res)).error || "Delete failed");
      return;
    }
    loadDetail(detail._id);
  }

  async function markRoomAvailableFromHousekeeping() {
    if (!detail?._id) return;
    setErr("");
    const res = await api(
      `/api/staff-portal/rooms/${detail._id}`,
      { method: "PATCH", body: JSON.stringify({ status: "Available" }) },
      token
    );
    const data = await parseJson(res);
    if (!res.ok) {
      setErr(data.error || "Could not set room to available");
      return;
    }
    await loadRooms();
    await loadDetail(detail._id);
  }

  const staffSelect = <option value="">— Unassigned —</option>;
  const staffOptions = staffList.map((s) => (
    <option key={s._id} value={s._id}>
      {s.name} ({s.roleName || s.username})
    </option>
  ));

  function roomIdFromNotification(n) {
    const msg = `${n?.title || ""} ${n?.message || ""}`;
    const match = msg.match(/room\s*(\d+)/i);
    if (!match) return null;
    const num = Number(match[1]);
    if (!Number.isFinite(num)) return null;
    const room = rooms.find((r) => Number(r.roomNumber) === num);
    return room?._id || null;
  }

  async function openMaintenanceFromNotification(n) {
    const roomId = roomIdFromNotification(n);
    if (!roomId) {
      setErr("Could not find a room number in this notification.");
      return;
    }
    await loadMaintenanceRoom(roomId);
  }

  return (
    <div className="panel-page room-mgmt">
      <div className="room-mgmt-layout">
        {err && (
          <p className="panel-err room-mgmt-err" role="alert">
            {err}
          </p>
        )}

        <section className="room-mgmt-offers card-like">
          <h2 className="panel-subtitle">Guest offers</h2>
          <p className="panel-muted room-mgmt-offers-intro">
            Bundle two or more rooms into a package. Active offers appear when guests click <strong>Offers</strong> on
            the Reservations page. Set a package price in LKR to show a headline rate (use 0 to hide the price).
          </p>

          {offers.length > 0 && (
            <div className="table-wrap room-mgmt-offers-table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Rooms</th>
                    <th>Package (LKR)</th>
                    <th>Active</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {offers.map((o) => (
                    <tr key={o._id}>
                      <td>{o.title}</td>
                      <td>{(o.rooms || []).length}</td>
                      <td>{o.packagePrice > 0 ? formatLkr(o.packagePrice) : "—"}</td>
                      <td>{o.active ? "Yes" : "No"}</td>
                      <td>
                        <button type="button" className="btn-ghost-sm" onClick={() => startEditOffer(o)}>
                          Edit
                        </button>{" "}
                        <button type="button" className="btn-ghost-sm" onClick={() => toggleOfferHidden(o)}>
                          {o.active ? "Hide" : "Unhide"}
                        </button>{" "}
                        <button type="button" className="btn-danger-sm" onClick={() => deleteOffer(o._id)}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3 className="room-detail-h3">{offerEditingId ? "Edit offer" : "Create offer"}</h3>
          <form className="form-grid room-subform room-mgmt-offer-form" onSubmit={submitOffer}>
            <label className="span-2">
              Title
              <input
                value={offerForm.title}
                onChange={(e) => setOfferForm((f) => ({ ...f, title: e.target.value }))}
                required
              />
            </label>
            <label className="span-2">
              Description
              <textarea
                rows={2}
                value={offerForm.description}
                onChange={(e) => setOfferForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>
            <label>
              Package price (LKR)
              <input
                type="number"
                min={0}
                step={1}
                value={offerForm.packagePrice}
                onChange={(e) => setOfferForm((f) => ({ ...f, packagePrice: Number(e.target.value) }))}
              />
            </label>
            <label className="span-2 room-mgmt-offer-rooms-label">
              Rooms in this offer (select at least two — hold Ctrl or ⌘ while clicking)
              <select
                multiple
                size={12}
                className="room-mgmt-offer-multiselect"
                value={offerForm.roomIds}
                onChange={(e) => {
                  const roomIds = Array.from(e.target.selectedOptions).map((opt) => opt.value);
                  setOfferForm((f) => ({ ...f, roomIds }));
                }}
              >
                {[...rooms].sort(sortRoomsByNumber).map((r) => (
                  <option key={r._id} value={r._id}>
                    Room {r.roomNumber} · {r.variant}
                  </option>
                ))}
              </select>
            </label>
            <div className="form-actions span-2">
              <button type="submit" className="btn-primary-sm btn-primary-xs room-mgmt-offer-submit">
                {offerEditingId ? "Update offer" : "Create offer"}
              </button>
              {offerEditingId && (
                <button type="button" className="btn-ghost-sm" onClick={resetOfferForm}>
                  Cancel edit
                </button>
              )}
            </div>
          </form>

          <div className="room-mgmt-offer-photos">
            <h4 className="room-mgmt-offer-photos-title">Offer photos</h4>
            <p className="panel-muted room-mgmt-offer-photos-hint">
              {offerEditingId
                ? "Upload photos that guests will see in the Offers dialog."
                : "You can upload now; photos will be added right after you create the offer."}
            </p>
            <div className="room-mgmt-offer-photo-upload">
              <label className="room-photo-file-label">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={offerPhotoUploading}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadOfferPhoto(f);
                    e.target.value = "";
                  }}
                />
                <span className="btn-primary-sm room-photo-file-btn">
                  {offerPhotoUploading ? "Uploading…" : "Upload photo"}
                </span>
              </label>
            </div>

            {!offerEditingId && pendingOfferPhotos.length > 0 && (
              <div className="room-mgmt-offer-pending-list">
                {pendingOfferPhotos.map((file, idx) => (
                  <div key={`${file.name}-${idx}`} className="room-mgmt-offer-pending-item">
                    <span>{file.name}</span>
                    <button type="button" className="btn-danger-sm" onClick={() => removePendingOfferPhoto(idx)}>
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            {offerEditingId && ((editingOffer?.photos || []).length > 0 ? (
              <div className="room-mgmt-offer-photo-grid">
                {(editingOffer.photos || []).map((ph) => (
                  <div key={ph._id} className="room-mgmt-offer-photo-tile">
                    <img src={ph.url} alt="" />
                    <button
                      type="button"
                      className="btn-danger-sm room-mgmt-offer-photo-remove"
                      onClick={() => deleteOfferPhoto(ph._id)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="panel-muted room-mgmt-offer-photos-empty">No offer photos yet.</p>
            ))}
          </div>
        </section>

        <div className="room-mgmt-title-row">
          <h2 className="panel-subtitle room-mgmt-title-all">All rooms</h2>
          <h1 className="panel-title room-mgmt-title-page">Room management</h1>
        </div>
        <div className="room-mgmt-col room-mgmt-col--list">
          <div className="table-wrap room-mgmt-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Room_No</th>
              <th>Room type</th>
              <th>Floor</th>
              <th>Status</th>
              <th>Price / night</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={r._id}>
                <td>
                  <strong>{String(r.roomNumber || "").padStart(3, "0")}</strong>
                </td>
                <td>{r.roomType}</td>
                <td>{r.floor}</td>
                <td>
                  <span className={`room-status room-status--${r.status?.toLowerCase()}`}>{r.status}</span>
                </td>
                <td>{formatLkr(r.basePricePerNight)}</td>
                <td>
                  <button type="button" className="btn-ghost-sm" onClick={() => openManage(r)}>
                    Manage
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
          </div>
        </div>

        <aside className="room-mgmt-col room-mgmt-col--detail">
          {detail ? (
        <section className="room-detail card-like">
          <div className="room-detail-head">
            <h2 className="panel-subtitle">Room {detail.roomNumber}</h2>
            <button
              type="button"
              className="btn-ghost-sm"
              onClick={() => {
                setDetail(null);
              }}
            >
              Close panel
            </button>
          </div>
          <p className="panel-muted room-detail-meta">
            <strong>{detail.variant}</strong> · {detail.roomType} · Floor {detail.floor} · Up to {detail.capacity}{" "}
            guests · {detail.airConditioned ? "Air conditioned" : "Non-AC"}
          </p>

          <h3 className="room-detail-h3">Room details</h3>
          <p className="panel-muted">Description, rate, and booking status (category and room number are fixed).</p>
          <form className="form-grid room-subform" onSubmit={saveRoomDetails}>
            <label className="span-2">
              Description
              <textarea
                rows={3}
                value={detailForm.description}
                disabled={isBookingLockedRoom}
                onChange={(e) => setDetailForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>
            <label>
              Base price / night (LKR)
              <input
                type="number"
                min={0}
                step="1"
                value={detailForm.basePricePerNight}
                disabled={isBookingLockedRoom}
                onChange={(e) => setDetailForm((f) => ({ ...f, basePricePerNight: Number(e.target.value) }))}
              />
            </label>
            <label>
              Status
              <select
                value={detailForm.status}
                disabled={isBookingLockedRoom}
                onChange={(e) => setDetailForm((f) => ({ ...f, status: e.target.value }))}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              {isBookingLockedRoom && (
                <small className="panel-muted">
                  Room details are locked while this room is reserved or occupied.
                </small>
              )}
            </label>
            <div className="form-actions span-2">
              <button type="submit" className="btn-primary-sm">
                Save room details
              </button>
            </div>
          </form>

          <h3 className="room-detail-h3">Photos</h3>
          <p className="panel-muted">JPEG, PNG, WebP, or GIF. Maximum 5 MB per image. Shown on the public Reservations page.</p>
          <div className="room-photo-upload">
            <label className="room-photo-file-label">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                disabled={photoUploading || isBookingLockedRoom}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadRoomPhoto(f);
                  e.target.value = "";
                }}
              />
              <span className="btn-primary-sm room-photo-file-btn">
                {photoUploading ? "Uploading…" : "Upload photo"}
              </span>
            </label>
          </div>
          {(detail.photos || []).length > 0 ? (
            <div className="room-photo-grid">
              {(detail.photos || []).map((ph) => (
                <div key={ph._id} className="room-photo-tile">
                  <img src={ph.url} alt="" />
                  <button
                    type="button"
                    className="btn-danger-sm room-photo-remove"
                    disabled={isBookingLockedRoom}
                    onClick={() => deleteRoomPhoto(ph._id)}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="panel-muted">No photos yet — guests will see a placeholder until you upload.</p>
          )}

          <h3 className="room-detail-h3">Housekeeping</h3>
          <form className="form-grid room-subform" onSubmit={addHousekeeping}>
            <label>
              Task
              <input value={hForm.task} onChange={(e) => setHForm((f) => ({ ...f, task: e.target.value }))} required />
            </label>
            <label>
              Status
              <select value={hForm.status} onChange={(e) => setHForm((f) => ({ ...f, status: e.target.value }))}>
                {H_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Assigned group
              <select value={hForm.assignedGroup} onChange={(e) => setHForm((f) => ({ ...f, assignedGroup: e.target.value }))}>
                {HOUSEKEEPING_GROUP_OPTIONS.map((opt) => (
                  <option key={opt.value || "none"} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="span-2">
              Notes
              <input value={hForm.notes} onChange={(e) => setHForm((f) => ({ ...f, notes: e.target.value }))} />
            </label>
            <div className="form-actions span-2">
              <button type="submit" className="btn-primary-sm">
                Add housekeeping record
              </button>
            </div>
          </form>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Status</th>
                  <th>Assigned</th>
                  <th>Notes</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(detail.housekeeping || []).map((rec) => (
                  <tr key={rec._id}>
                    <td>{rec.task}</td>
                    <td>
                      <select
                        value={rec.status}
                        onChange={(e) => patchHousekeeping(rec, { status: e.target.value })}
                        className="inline-select"
                      >
                        {H_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{rec.assignedGroup ? rec.assignedGroup.replace("-", " ").toUpperCase() : rec.assignedStaff?.name || "—"}</td>
                    <td>{rec.notes || "—"}</td>
                    <td>
                      {rec.status === "completed" && detail?.status !== "Available" && (
                        <>
                          <button type="button" className="btn-ghost-sm" onClick={markRoomAvailableFromHousekeeping}>
                            Set room available
                          </button>{" "}
                        </>
                      )}
                      <button type="button" className="btn-danger-sm" onClick={() => deleteHousekeeping(rec._id)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
          ) : (
            <div className="room-mgmt-detail-placeholder card-like">
              <h2 className="panel-subtitle room-mgmt-placeholder-title">Manage room</h2>
              <p className="panel-muted">
                Select a room in the table and click <strong>Manage</strong> to edit details, photos, and logs here.
                Use <strong>Guest offers</strong> above for multi-room packages.
              </p>
            </div>
          )}
        </aside>
      </div>

      <section className="room-mgmt-notifications card-like">
        <div className="room-mgmt-notifications-grid">
          <div className="room-mgmt-notifications-main">
            <h2 className="panel-subtitle">My notifications</h2>
            {notifications.length === 0 ? (
              <p className="panel-muted">No notifications right now.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Title</th>
                      <th>Message</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {notifications.slice(0, 12).map((n) => (
                      <tr key={n._id}>
                        <td>{new Date(n.createdAt).toLocaleString()}</td>
                        <td>{n.title}</td>
                        <td>{n.message}</td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <button type="button" className="btn-ghost-sm" onClick={() => openMaintenanceFromNotification(n)}>
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {maintenanceRoom && (
            <aside className="room-mgmt-notifications-side">
              <div className="room-mgmt-maint-head">
                <h2 className="panel-subtitle">Maintenance</h2>
                <button type="button" className="btn-ghost-sm" onClick={() => setMaintenanceRoom(null)}>
                  Close
                </button>
              </div>
              <p className="panel-muted" style={{ marginTop: 0 }}>
                Room <strong>{maintenanceRoom.roomNumber}</strong> · {maintenanceRoom.variant}
              </p>
              <form className="form-grid room-subform" onSubmit={addMaintenance}>
                <label>
                  Title
                  <input
                    value={mForm.title}
                    onChange={(e) => setMForm((f) => ({ ...f, title: e.target.value }))}
                    required
                  />
                </label>
                <label>
                  Status
                  <select value={mForm.status} onChange={(e) => setMForm((f) => ({ ...f, status: e.target.value }))}>
                    {M_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Assigned role
                  <select
                    value={mForm.assignedRole}
                    onChange={(e) => setMForm((f) => ({ ...f, assignedRole: e.target.value }))}
                  >
                    {MAINT_ASSIGNMENT_OPTIONS.map((opt) => (
                      <option key={opt.value || "none"} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Scheduled for
                  <input
                    type="datetime-local"
                    value={mForm.scheduledFor}
                    onChange={(e) => setMForm((f) => ({ ...f, scheduledFor: e.target.value }))}
                  />
                </label>
                <label className="span-2">
                  Notes
                  <input value={mForm.notes} onChange={(e) => setMForm((f) => ({ ...f, notes: e.target.value }))} />
                </label>
                <div className="form-actions span-2">
                  <button type="submit" className="btn-primary-sm">
                    {maintenanceEditingId ? "Update maintenance record" : "Add maintenance record"}
                  </button>
                  {maintenanceEditingId && (
                    <button type="button" className="btn-ghost-sm" onClick={resetMaintenanceForm}>
                      Cancel edit
                    </button>
                  )}
                </div>
              </form>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Status</th>
                      <th>Assigned</th>
                      <th>Notes</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {(maintenanceRoom.maintenance || []).map((rec) => (
                      <tr key={rec._id}>
                        <td>{rec.title}</td>
                        <td>
                          <select
                            value={rec.status}
                            onChange={(e) => patchMaintenance(rec, { status: e.target.value })}
                            className="inline-select"
                          >
                            {M_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          {rec.assignedRole === "plumber"
                            ? "Plumber"
                            : rec.assignedRole === "room_helper"
                            ? "Room Helper"
                            : rec.assignedRole === "electrician"
                            ? "Electrician"
                            : rec.assignedStaff?.name || "—"}
                        </td>
                        <td>{rec.notes || "—"}</td>
                        <td>
                          <button type="button" className="btn-ghost-sm" onClick={() => startEditMaintenance(rec)}>
                            Edit
                          </button>{" "}
                          <button type="button" className="btn-danger-sm" onClick={() => deleteMaintenance(rec._id)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </aside>
          )}
        </div>
      </section>
    </div>
  );
}
