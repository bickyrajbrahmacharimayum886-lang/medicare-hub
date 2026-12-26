import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../AuthContext.jsx";
import { useToast } from "../ToastContext.jsx";
import { CardSkeleton, EmptyState } from "../components/Skeleton.jsx";

// SQLite CURRENT_TIMESTAMP values are UTC without a trailing "Z"
const when = (s) => {
  if (!s) return "";
  const iso = s.includes("T") ? s : s.replace(" ", "T") + "Z";
  return new Date(iso).toLocaleString();
};

const RISK_BADGE = {
  normal: "bg-green-100 text-green-800",
  watch: "bg-amber-100 text-amber-800",
  critical: "bg-red-100 text-red-800",
};

const VITAL_STATUS = {
  normal: { label: "Stable", badge: "bg-green-100 text-green-800" },
  warning: { label: "Warning", badge: "bg-amber-100 text-amber-800" },
  critical: { label: "Critical", badge: "bg-red-100 text-red-800" },
};

const TEST_STATUS = {
  normal: "bg-green-100 text-green-800",
  low: "bg-yellow-100 text-yellow-800",
  high: "bg-orange-100 text-orange-800",
  critical: "bg-red-100 text-red-800",
};

const PRIORITY_BADGE = {
  critical: "bg-red-100 text-red-800",
  urgent: "bg-amber-100 text-amber-800",
  normal: "bg-green-100 text-green-800",
};

const METRIC_LABEL = {
  heartRate: "Heart rate",
  spo2: "SpO2",
  systolic: "Systolic BP",
  temperature: "Temperature",
};

export default function PatientDashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const [vitals, setVitals] = useState(null);
  const [reports, setReports] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [myQueue, setMyQueue] = useState([]);
  const [currentWait, setCurrentWait] = useState(0);
  const [reason, setReason] = useState("");
  const [booking, setBooking] = useState(false);
  const [bookMsg, setBookMsg] = useState("");
  const [bookError, setBookError] = useState("");
  const [error, setError] = useState("");
  const [initialLoading, setInitialLoading] = useState(true);

  const patientId = user?.patientId;

  const load = useCallback(async () => {
    if (!patientId) return;
    try {
      const [v, r, a, q] = await Promise.all([
        axios.get("/api/vitals/me"),
        axios.get("/api/reports"),
        axios.get(`/api/alerts/patient/${patientId}`),
        axios.get("/api/queue"),
      ]);
      setVitals(v.data);
      setReports(r.data);
      setAlerts(a.data);
      setCurrentWait(q.data.currentWaitMinutes || 0);
      setMyQueue((q.data.entries || []).filter((e) => e.isMine));
      setError("");
    } catch (err) {
      setError(err.response?.data?.error || "Could not load your health summary.");
    } finally {
      setInitialLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    const initial = setTimeout(() => {
      void load();
    }, 0);
    const timer = setInterval(() => {
      void load();
    }, 4000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [load]);

  async function handleQuickBook(e) {
    e.preventDefault();
    setBookMsg("");
    setBookError("");
    if (!reason.trim()) {
      setBookError("Please describe your reason for the visit.");
      return;
    }
    setBooking(true);
    try {
      const { data } = await axios.post("/api/queue/book", { reason: reason.trim() });
      setReason("");
      setBookMsg(
        `Booked! Position #${data.position} · Estimated wait ~${data.estimatedWaitMinutes} min (${data.priority} priority).`
      );
      toast.success(`Visit booked at position #${data.position}`);
      load();
    } catch (err) {
      const msg = err.response?.data?.error || "Could not book a visit.";
      setBookError(msg);
      toast.error(msg);
    } finally {
      setBooking(false);
    }
  }

  const openAlerts = alerts.filter((a) => !a.acknowledged);
  const vs = vitals ? VITAL_STATUS[vitals.status] || VITAL_STATUS.normal : null;

  if (initialLoading) {
    return (
      <div className="space-y-5">
        <CardSkeleton lines={2} />
        <div className="grid gap-5 lg:grid-cols-2">
          <CardSkeleton lines={4} />
          <CardSkeleton lines={4} />
        </div>
        <CardSkeleton lines={3} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Greeting header */}
      <div className="bg-white rounded-3xl p-6 shadow-sm flex items-center justify-between flex-wrap gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">Patient Portal</p>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-1">Hello, {user?.name}</h1>
          <p className="text-sm text-slate-600 mt-1">
            {user?.age != null ? `Age ${user.age}` : "Age not set"}
            {user?.sex && user.sex !== "unspecified" ? ` · ${user.sex}` : ""}
            {` · Patient ID #${user?.patientId}`}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {vitals?.riskLevel && (
            <span
              className={`text-xs font-semibold uppercase px-3 py-1.5 rounded-full ${
                RISK_BADGE[vitals.riskLevel] || RISK_BADGE.normal
              }`}
            >
              Status: {vitals.riskLevel}
            </span>
          )}
          <Link
            to="/reports"
            className="bg-teal-700 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-teal-800 transition"
          >
            Analyze a report
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-2xl px-4 py-3">
          {error}
        </div>
      )}

      {/* Top grid: Simulated vitals + Queue & quick book */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Latest vitals (simulated) */}
        <section className="bg-white rounded-3xl p-6 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-lg text-slate-900">My latest vitals</h2>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                Simulated sensor data (for demo only)
              </p>
            </div>
            {vs && (
              <span className={`text-xs font-semibold px-3 py-1 rounded-full ${vs.badge}`}>
                {vs.label}
              </span>
            )}
          </div>

          {!vitals ? (
            <p className="text-sm text-slate-500 mt-5">
              Waiting for the first simulated reading (updates every 4 seconds)...
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 mt-4">
                <div className="bg-teal-50/70 rounded-2xl p-4">
                  <p className="text-xs text-slate-500">Heart rate</p>
                  <p className="text-2xl font-extrabold text-teal-900 mt-1">
                    {vitals.heartRate} <span className="text-xs font-medium text-slate-500">bpm</span>
                  </p>
                </div>
                <div className="bg-teal-50/70 rounded-2xl p-4">
                  <p className="text-xs text-slate-500">SpO2</p>
                  <p className="text-2xl font-extrabold text-teal-900 mt-1">
                    {vitals.spo2} <span className="text-xs font-medium text-slate-500">%</span>
                  </p>
                </div>
                <div className="bg-teal-50/70 rounded-2xl p-4">
                  <p className="text-xs text-slate-500">Blood pressure</p>
                  <p className="text-2xl font-extrabold text-teal-900 mt-1">
                    {vitals.systolic}/{vitals.diastolic}{" "}
                    <span className="text-xs font-medium text-slate-500">mmHg</span>
                  </p>
                </div>
                <div className="bg-teal-50/70 rounded-2xl p-4">
                  <p className="text-xs text-slate-500">Temperature</p>
                  <p className="text-2xl font-extrabold text-teal-900 mt-1">
                    {vitals.temperature} <span className="text-xs font-medium text-slate-500">°C</span>
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 mt-3">
                Last updated: {when(vitals.timestamp)}
              </p>
            </>
          )}
        </section>

        {/* Queue position + quick Book a visit */}
        <section className="bg-white rounded-3xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-extrabold text-lg text-slate-900">My place in the queue</h2>
              <Link to="/queue" className="text-xs font-semibold text-teal-700 hover:underline">
                View full queue →
              </Link>
            </div>

            {myQueue.length === 0 ? (
              <p className="text-sm text-slate-500 mt-3">
                You do not have an active visit booked right now. Current wait for a new booking is{" "}
                <strong>~{currentWait} min</strong>.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {myQueue.map((e) => (
                  <div
                    key={e.id}
                    className={`rounded-2xl border p-4 ${
                      e.priority === "critical"
                        ? "border-red-300 bg-red-50"
                        : "border-teal-200 bg-teal-50/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-slate-900">
                        {e.status === "in-consult"
                          ? "Currently in consultation"
                          : `Position #${e.position}`}
                      </p>
                      <span
                        className={`text-xs font-semibold uppercase px-2.5 py-0.5 rounded-full ${
                          PRIORITY_BADGE[e.priority] || PRIORITY_BADGE.normal
                        }`}
                      >
                        {e.priority}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 mt-1">{e.reason}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      {e.status === "in-consult"
                        ? "The doctor is seeing you now."
                        : `Estimated wait: ~${e.estimatedWaitMinutes} min`}
                      {e.doctorName ? ` · Assigned doctor: ${e.doctorName}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleQuickBook} className="border-t border-slate-100 pt-4 space-y-2.5">
            <label htmlFor="quick-book-reason" className="block text-sm font-semibold text-slate-800">
              Book a visit
            </label>
            <div className="flex gap-2 flex-col sm:flex-row">
              <input
                id="quick-book-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason (e.g. Fever, Follow-up)"
                className="flex-1 border border-slate-300 rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button
                type="submit"
                disabled={booking}
                className="bg-teal-700 text-white text-sm font-semibold px-5 py-2 rounded-full hover:bg-teal-800 transition disabled:opacity-60 shrink-0"
              >
                {booking ? "Booking..." : "Book now"}
              </button>
            </div>
            {bookError && <p className="text-xs text-red-700">{bookError}</p>}
            {bookMsg && <p className="text-xs font-medium text-teal-800">{bookMsg}</p>}
          </form>
        </section>
      </div>

      {/* Bottom grid: Reports + Alerts */}
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        {/* My reports */}
        <section className="bg-white rounded-3xl p-6 shadow-sm h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-extrabold text-lg text-slate-900">My lab reports</h2>
            <Link to="/reports" className="text-xs font-semibold text-teal-700 hover:underline">
              + Upload new
            </Link>
          </div>

          {reports.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No lab reports yet"
                description="Upload a text-based PDF or paste report text to get plain-language explanations for up to 55 tests."
                action={
                  <Link
                    to="/reports"
                    className="inline-block bg-teal-700 text-white text-xs font-semibold px-4 py-2 rounded-full hover:bg-teal-800 transition"
                  >
                    Analyze your first report
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {reports.map((r) => (
                <details key={r.id} className="border border-slate-200 rounded-2xl p-4">
                  <summary className="cursor-pointer">
                    <span className="font-semibold text-slate-900">{r.summary}</span>
                    <span className="block text-xs text-slate-500 mt-0.5">{when(r.createdAt)}</span>
                  </summary>
                  <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
                    <a
                      href={`/api/reports/${r.id}/pdf`}
                      download={`medicare-report-${r.id}.pdf`}
                      className="inline-block text-xs font-semibold text-teal-800 border border-teal-200 bg-teal-50 px-3 py-1 rounded-full hover:bg-teal-100 transition"
                    >
                      Download PDF summary
                    </a>
                    {r.results.map((x) => (
                      <div key={x.name} className="text-sm">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-semibold text-slate-900">
                            {x.name}: {x.value} {x.unit}
                            <span className="font-normal text-slate-400"> (normal {x.normalRange})</span>
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                              TEST_STATUS[x.status] || TEST_STATUS.normal
                            }`}
                          >
                            {x.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">{x.explanation}</p>
                      </div>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          )}
        </section>

        {/* My alerts */}
        <section className="bg-white rounded-3xl p-6 shadow-sm h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-extrabold text-lg text-slate-900">My alerts</h2>
            {openAlerts.length > 0 && (
              <span className="text-xs font-semibold bg-red-100 text-red-800 px-2.5 py-0.5 rounded-full">
                {openAlerts.length} active
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">Triggered from simulated vitals monitoring.</p>

          {alerts.length === 0 ? (
            <p className="text-sm text-slate-500 mt-4">No alerts recorded for your account.</p>
          ) : (
            <div className="mt-4 space-y-3" aria-live="polite">
              {alerts.slice(0, 12).map((a) => (
                <div
                  key={a.id}
                  className={`rounded-2xl p-3 border ${
                    a.severity === "critical"
                      ? "bg-red-50 border-red-200"
                      : "bg-amber-50 border-amber-200"
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900">
                    {METRIC_LABEL[a.metric] || a.metric}: {a.value} (limit {a.threshold})
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    <span className="uppercase font-semibold">{a.severity}</span> · {when(a.createdAt)} ·{" "}
                    {a.acknowledged ? "Reviewed by staff" : "Active"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
