import { Link } from "react-router-dom";
import { useEffect, useState, useCallback } from "react";
import axios from "axios";
import { useToast } from "../ToastContext.jsx";
import { CardSkeleton, EmptyState } from "../components/Skeleton.jsx";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";

const STATUS = {
  normal:   { label: "Stable",   card: "border-slate-200",                   badge: "bg-green-100 text-green-800" },
  warning:  { label: "Warning",  card: "border-amber-300",                   badge: "bg-amber-100 text-amber-800" },
  critical: { label: "Critical", card: "border-red-400 ring-2 ring-red-200", badge: "bg-red-100 text-red-800" },
};

const METRIC_META = [
  { key: "heartRate", label: "Heart rate", unit: "bpm", hasMin: true, hasMax: true },
  { key: "spo2", label: "SpO2", unit: "%", hasMin: true, hasMax: false },
  { key: "systolic", label: "Systolic BP", unit: "mmHg", hasMin: false, hasMax: true },
  { key: "temperature", label: "Temperature", unit: "°C", hasMin: false, hasMax: true },
];

const METRIC_LABEL = Object.fromEntries(METRIC_META.map((m) => [m.key, m.label]));

function Tile({ label, value, unit }) {
  return (
    <div className="bg-slate-50 rounded-2xl px-3 py-2">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className="font-bold text-slate-900">
        {value} <span className="text-xs font-medium text-slate-500">{unit}</span>
      </p>
    </div>
  );
}

export default function Dashboard() {
  const toast = useToast();
  const [vitals, setVitals] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [history, setHistory] = useState([]);
  const [selected, setSelected] = useState(1);
  const [error, setError] = useState("");
  const [initialLoading, setInitialLoading] = useState(true);

  // Threshold settings panel state
  const [showSettings, setShowSettings] = useState(false);
  const [thresholds, setThresholds] = useState({
    heartRate: { min: 50, max: 110 },
    spo2: { min: 94, max: null },
    systolic: { min: null, max: 140 },
    temperature: { min: null, max: 38.0 },
  });
  const [savingTh, setSavingTh] = useState(false);
  const [thMsg, setThMsg] = useState("");
  const [thError, setThError] = useState("");

  const load = useCallback(async () => {
    try {
      const [v, a, h] = await Promise.all([
        axios.get("/api/vitals/latest"),
        axios.get("/api/alerts"),
        axios.get(`/api/vitals/${selected}/history?limit=20`),
      ]);
      setVitals(v.data);
      setAlerts(a.data);
      setHistory(
        h.data.map((r) => ({
          ...r,
          time: new Date(r.timestamp).toLocaleTimeString([], { minute: "2-digit", second: "2-digit" }),
        }))
      );
      setError("");
    } catch (err) {
      setError(err.response?.data?.error || "Cannot reach the server. Is it running?");
    } finally {
      setInitialLoading(false);
    }
  }, [selected]);

  useEffect(() => {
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
  }, [load]);

  useEffect(() => {
    if (!showSettings) return;
    axios
      .get("/api/thresholds")
      .then((r) => {
        setThresholds(r.data);
        setThError("");
      })
      .catch(() => setThError("Could not load thresholds."));
  }, [showSettings]);

  async function acknowledge(id) {
    try {
      await axios.post(`/api/alerts/${id}/acknowledge`);
      toast.success("Alert acknowledged.");
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || "Could not acknowledge alert.");
    }
  }

  async function simulateEmergency() {
    try {
      await axios.post(`/api/vitals/spike/${selected}`);
      toast.info(`Emergency spike triggered for ${selectedName} (~12s).`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || "Could not trigger emergency spike.");
    }
  }

  function updateThresholdField(metric, field, value) {
    setThresholds((prev) => ({
      ...prev,
      [metric]: {
        ...prev[metric],
        [field]: value === "" ? null : Number(value),
      },
    }));
  }

  async function saveThresholds(e) {
    e.preventDefault();
    setSavingTh(true);
    setThMsg("");
    setThError("");
    try {
      const { data } = await axios.put("/api/thresholds", thresholds);
      setThresholds(data);
      setThMsg("Thresholds saved! New readings will be checked against these limits.");
      toast.success("Alert thresholds saved.");
    } catch (err) {
      const msg = err.response?.data?.error || "Could not save thresholds.";
      setThError(msg);
      toast.error(msg);
    } finally {
      setSavingTh(false);
    }
  }

  const selectedName = vitals.find((v) => v.patientId === selected)?.name || "patient";
  const criticalCount = alerts.filter((a) => a.severity === "critical").length;

  if (initialLoading) {
    return (
      <div className="space-y-5">
        <CardSkeleton lines={2} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-extrabold text-teal-800">Monitoring Dashboard</h1>
          <p className="text-slate-600 mt-1 flex items-center gap-2 text-sm">
            <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
            Live vitals, updated every 3 seconds (simulated data)
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => {
              setShowSettings((s) => !s);
              setThMsg("");
              setThError("");
            }}
            className="border border-teal-300 text-teal-800 font-semibold text-sm px-4 py-2 rounded-full hover:bg-teal-50 transition"
          >
            {showSettings ? "Hide threshold settings" : "Alert thresholds"}
          </button>
          <button
            onClick={simulateEmergency}
            className="border border-red-300 text-red-700 font-semibold text-sm px-4 py-2 rounded-full hover:bg-red-50 transition"
          >
            Simulate emergency for {selectedName}
          </button>
        </div>
      </div>

      {/* Collapsible alert thresholds settings panel */}
      {showSettings && (
        <form onSubmit={saveThresholds} className="mt-5 bg-white rounded-3xl p-6 shadow-sm border border-teal-100">
          <h2 className="font-extrabold text-lg text-slate-900">Alert threshold settings</h2>
          <p className="text-xs text-slate-500 mt-1">
            When a simulated reading crosses these limits, the server creates a warning alert (extreme values escalate to critical).
          </p>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mt-4">
            {METRIC_META.map((m) => {
              const cur = thresholds[m.key] || {};
              return (
                <div key={m.key} className="bg-teal-50/50 border border-teal-100 rounded-2xl p-4 space-y-2.5">
                  <p className="font-semibold text-sm text-teal-900">
                    {m.label} <span className="text-xs font-normal text-slate-500">({m.unit})</span>
                  </p>
                  {m.hasMin && (
                    <div>
                      <label htmlFor={`th-${m.key}-min`} className="block text-xs text-slate-600 mb-1">
                        Minimum
                      </label>
                      <input
                        id={`th-${m.key}-min`}
                        type="number"
                        step="any"
                        value={cur.min ?? ""}
                        onChange={(e) => updateThresholdField(m.key, "min", e.target.value)}
                        className="border border-slate-300 bg-white rounded-xl px-3 py-1.5 w-full text-sm"
                      />
                    </div>
                  )}
                  {m.hasMax && (
                    <div>
                      <label htmlFor={`th-${m.key}-max`} className="block text-xs text-slate-600 mb-1">
                        Maximum
                      </label>
                      <input
                        id={`th-${m.key}-max`}
                        type="number"
                        step="any"
                        value={cur.max ?? ""}
                        onChange={(e) => updateThresholdField(m.key, "max", e.target.value)}
                        className="border border-slate-300 bg-white rounded-xl px-3 py-1.5 w-full text-sm"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center gap-3 flex-wrap">
            <button
              type="submit"
              disabled={savingTh}
              className="bg-teal-700 text-white text-sm font-semibold px-5 py-2 rounded-full hover:bg-teal-800 transition disabled:opacity-60"
            >
              {savingTh ? "Saving..." : "Save thresholds"}
            </button>
            {thMsg && <p className="text-xs font-semibold text-teal-800">{thMsg}</p>}
            {thError && <p className="text-xs font-semibold text-red-700">{thError}</p>}
          </div>
        </form>
      )}

      {error && <p className="mt-4 text-red-700 text-sm">{error}</p>}

      {criticalCount > 0 && (
        <div
          role="alert"
          aria-live="assertive"
          className="mt-5 bg-red-600 text-white rounded-2xl px-5 py-3 font-semibold animate-pulse"
        >
          {criticalCount} critical alert{criticalCount > 1 ? "s" : ""} need attention
        </div>
      )}

      <div className="grid gap-5 mt-6 lg:grid-cols-[2fr_1fr]">
        {/* Patient cards */}
        <div className="grid gap-4 sm:grid-cols-2">
          {vitals.map((v) => {
            const s = STATUS[v.status] || STATUS.normal;
            return (
              <button
                key={v.patientId}
                onClick={() => setSelected(v.patientId)}
                className={`text-left bg-white rounded-3xl p-5 border shadow-sm transition ${s.card} ${
                  selected === v.patientId ? "outline-2 outline-teal-600" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900">{v.name}</h3>
                    {v.reportFlag && (
                      <span className="inline-block mt-1 text-[11px] font-semibold bg-orange-100 text-orange-800 rounded-full px-2 py-0.5">
                        Report flagged
                      </span>
                    )}
                  </div>
                  <span className={`text-xs font-semibold px-2 py-1 rounded-full ${s.badge}`}>{s.label}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-3">
                  <Tile label="Heart rate" value={v.heartRate} unit="bpm" />
                  <Tile label="SpO2" value={v.spo2} unit="%" />
                  <Tile label="Blood pressure" value={`${v.systolic}/${v.diastolic}`} unit="mmHg" />
                  <Tile label="Temperature" value={v.temperature} unit="°C" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Alerts */}
        <div className="bg-white rounded-3xl p-5 shadow-sm h-fit" aria-live="polite">
          <h2 className="font-extrabold text-lg text-slate-900">Active alerts</h2>
          {alerts.length === 0 && (
            <div className="mt-3">
              <EmptyState title="All clear" description="No active vital-sign alerts right now." />
            </div>
          )}
          <div className="mt-3 space-y-3">
            {alerts.map((a) => (
              <div
                key={a.id}
                className={`rounded-2xl p-3 border ${
                  a.severity === "critical" ? "bg-red-50 border-red-200" : "bg-amber-50 border-amber-200"
                }`}
              >
                <p className="text-sm font-semibold text-slate-900">{a.patientName}</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {METRIC_LABEL[a.metric] || a.metric}: {a.value} (limit {a.threshold}) ·{" "}
                  <span className="uppercase font-semibold">{a.severity}</span>
                </p>
                <button
                  onClick={() => acknowledge(a.id)}
                  className="mt-2 text-xs font-semibold bg-white border border-slate-300 rounded-full px-3 py-1 hover:bg-slate-50"
                >
                  Acknowledge
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="bg-white rounded-3xl p-5 shadow-sm mt-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-extrabold text-lg text-slate-900">Trend: {selectedName}</h2>
          <Link
            to={`/patients/${selected}`}
            className="text-sm font-semibold text-teal-700 border border-teal-200 rounded-full px-4 py-1.5 hover:bg-teal-50 transition"
          >
            View full history
          </Link>
        </div>
        <p className="text-xs text-slate-500">Click a patient card to change the chart (simulated vitals).</p>
        <div className="h-60 mt-3">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="time" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} domain={["auto", "auto"]} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="heartRate" name="Heart rate" stroke="#17584a" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="spo2" name="SpO2" stroke="#d97706" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
