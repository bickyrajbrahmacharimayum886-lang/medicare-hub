import { useEffect, useState, useCallback } from "react";
import axios from "axios";
import { useAuth } from "../AuthContext.jsx";
import { useToast } from "../ToastContext.jsx";
import { CardSkeleton, EmptyState } from "../components/Skeleton.jsx";

const PRIORITY = {
  critical: "bg-red-100 text-red-800",
  urgent: "bg-amber-100 text-amber-800",
  normal: "bg-green-100 text-green-800",
};

export default function Queue() {
  const { user, isDoctor } = useAuth();
  const toast = useToast();
  const [queue, setQueue] = useState({ entries: [], currentWaitMinutes: 0, averageConsultMinutes: 10 });
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [booked, setBooked] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const { data } = await axios.get("/api/queue");
      setQueue(data);
      setError("");
    } catch (err) {
      setError(err.response?.data?.error || "Cannot reach the server. Is it running?");
    } finally {
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isDoctor) {
      axios.get("/api/patients").then((r) => setPatients(r.data)).catch(() => {});
      axios.get("/api/auth/doctors").then((r) => setDoctors(r.data)).catch(() => {});
    }
    const initial = setTimeout(() => {
      void load();
    }, 0);
    const timer = setInterval(() => {
      void load();
    }, 3000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [load, isDoctor]);

  function pickPatient(id) {
    setPatientId(id);
    const p = patients.find((x) => String(x.id) === String(id));
    setName(p ? p.name : "");
  }

  async function book(e) {
    e.preventDefault();
    setError("");
    setBooked(null);
    setSaving(true);
    try {
      const payload = isDoctor
        ? {
            patientId: patientId || undefined,
            doctorId: doctorId || undefined,
            patientName: name,
            reason,
          }
        : { reason };
      const { data } = await axios.post("/api/queue/book", payload);
      setBooked(data);
      setReason("");
      toast.success(`Booked at position #${data.position} (${data.priority}).`);
      load();
    } catch (err) {
      const msg = err.response?.data?.error || "Could not book. Is the server running?";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(id, status) {
    try {
      await axios.patch(`/api/queue/${id}/status`, { status });
      toast.success(`Queue status updated to "${status}".`);
      load();
    } catch (err) {
      const msg = err.response?.data?.error || "Could not update queue status.";
      setError(msg);
      toast.error(msg);
    }
  }

  async function assignDoctor(entryId, nextDoctorId) {
    try {
      await axios.patch(`/api/queue/${entryId}/assign`, {
        doctorId: nextDoctorId ? Number(nextDoctorId) : null,
      });
      toast.success(nextDoctorId ? "Doctor assigned." : "Doctor unassigned.");
      load();
    } catch (err) {
      const msg = err.response?.data?.error || "Could not assign doctor.";
      setError(msg);
      toast.error(msg);
    }
  }

  const waiting = queue.entries.filter((e) => e.status === "waiting").length;

  return (
    <div>
      <h1 className="text-3xl font-extrabold text-teal-800">Queue Management</h1>
      <p className="text-slate-600 mt-1 text-sm">
        Book a visit and see the estimated wait. Urgent and critical patients are moved up automatically.
      </p>

      <div className="grid grid-cols-2 gap-4 mt-6 max-w-md">
        <div className="bg-white rounded-3xl p-5 shadow-sm">
          <p className="text-3xl font-extrabold text-teal-800">{queue.currentWaitMinutes} min</p>
          <p className="text-xs text-slate-500 mt-1">estimated wait for a new booking</p>
        </div>
        <div className="bg-white rounded-3xl p-5 shadow-sm">
          <p className="text-3xl font-extrabold text-teal-800">{waiting}</p>
          <p className="text-xs text-slate-500 mt-1">patients waiting</p>
        </div>
      </div>

      <div className="grid gap-5 mt-6 lg:grid-cols-[1fr_1.4fr]">
        {/* Booking form */}
        <form onSubmit={book} className="bg-white rounded-3xl p-6 shadow-sm h-fit space-y-4">
          <h2 className="font-extrabold text-lg text-slate-900">Book a visit</h2>

          {isDoctor ? (
            <>
              <div>
                <label htmlFor="queue-patient" className="block text-sm font-medium mb-1">
                  Existing patient (optional)
                </label>
                <select
                  id="queue-patient"
                  value={patientId}
                  onChange={(e) => pickPatient(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-2 w-full"
                >
                  <option value="">New walk-in patient</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="queue-name" className="block text-sm font-medium mb-1">Patient name</label>
                <input
                  id="queue-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-2 w-full"
                  placeholder="Full name"
                />
              </div>

              <div>
                <label htmlFor="queue-doctor" className="block text-sm font-medium mb-1">
                  Assign doctor (optional)
                </label>
                <select
                  id="queue-doctor"
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-2 w-full"
                >
                  <option value="">Unassigned</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <p className="text-xs font-medium bg-teal-50 text-teal-900 border border-teal-100 rounded-2xl px-4 py-2.5">
              Booking under your account: <strong>{user?.name}</strong>
            </p>
          )}

          <div>
            <label htmlFor="queue-reason" className="block text-sm font-medium mb-1">Reason for visit</label>
            <textarea
              id="queue-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="border border-slate-300 rounded-xl px-3 py-2 w-full text-sm"
              placeholder="e.g. Fever and cough, or Chest pain"
            />
          </div>

          <button
            disabled={saving}
            className="bg-teal-700 text-white font-semibold px-6 py-3 rounded-full hover:bg-teal-800 transition disabled:opacity-60"
          >
            {saving ? "Booking..." : "Book appointment"}
          </button>

          {error && <p className="text-red-700 text-sm">{error}</p>}

          {booked && (
            <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4">
              <p className="font-semibold text-teal-900">Booked for {booked.patientName}</p>
              <p className="text-sm text-teal-900 mt-1">
                Position <b>#{booked.position}</b> · estimated wait <b>{booked.estimatedWaitMinutes} min</b>
              </p>
              <p className="text-xs text-teal-800 mt-1">Priority: {booked.priority}</p>
            </div>
          )}
        </form>

        {/* Queue list */}
        <div className="bg-white rounded-3xl p-6 shadow-sm">
          <h2 className="font-extrabold text-lg text-slate-900">Live queue</h2>
          {!isDoctor && (
            <p className="text-xs text-slate-500 mt-1">
              Other patients&apos; names and reasons are removed by the server to protect their privacy.
            </p>
          )}
          {initialLoading ? (
            <div className="mt-4">
              <CardSkeleton lines={3} className="shadow-none border-0 p-0" />
            </div>
          ) : queue.entries.length === 0 ? (
            <div className="mt-4">
              <EmptyState title="The queue is empty" description="New bookings will appear here in priority order." />
            </div>
          ) : null}
          <div className="mt-4 space-y-3">
            {queue.entries.map((e) => {
              const showDetails = isDoctor || e.isMine;
              return (
                <div
                  key={e.id}
                  className={`flex items-center gap-4 rounded-2xl border p-3 ${
                    e.priority === "critical"
                      ? "border-red-300 bg-red-50"
                      : e.isMine
                      ? "border-teal-300 bg-teal-50/50"
                      : "border-slate-200"
                  }`}
                >
                  <div className="grid place-items-center size-10 rounded-full bg-teal-700 text-white font-bold shrink-0">
                    {e.status === "in-consult" ? "•" : e.position}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {showDetails ? e.patientName : `Patient #${e.position || "—"}`}
                      {e.isMine && (
                        <span className="ml-2 text-[10px] font-bold uppercase bg-teal-700 text-white px-2 py-0.5 rounded-full">
                          You
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {showDetails ? e.reason : "Private (hidden by server)"}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {e.status === "in-consult" ? "In consultation" : `Wait: ~${e.estimatedWaitMinutes} min`}
                      {showDetails && e.doctorName ? ` · Doctor: ${e.doctorName}` : ""}
                    </p>
                    {isDoctor && (
                      <div className="mt-1.5">
                        <select
                          aria-label={`Assign doctor for ${e.patientName}`}
                          value={e.doctorId || ""}
                          onChange={(ev) => assignDoctor(e.id, ev.target.value)}
                          className="text-xs border border-slate-200 rounded-full px-2.5 py-1 bg-white"
                        >
                          <option value="">Unassigned</option>
                          {doctors.map((d) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full uppercase ${PRIORITY[e.priority]}`}>
                      {e.priority}
                    </span>
                    {isDoctor && e.status === "waiting" && (
                      <button
                        onClick={() => setStatus(e.id, "in-consult")}
                        className="text-xs font-semibold border border-slate-300 rounded-full px-3 py-1 hover:bg-slate-50"
                      >
                        Start consult
                      </button>
                    )}
                    {isDoctor && e.status === "in-consult" && (
                      <button
                        onClick={() => setStatus(e.id, "done")}
                        className="text-xs font-semibold border border-slate-300 rounded-full px-3 py-1 hover:bg-slate-50"
                      >
                        Mark done
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 mt-4">
            Wait time is an estimate: patients ahead × {queue.averageConsultMinutes} minutes.
          </p>
        </div>
      </div>
    </div>
  );
}
