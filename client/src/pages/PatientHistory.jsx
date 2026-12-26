import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import axios from "axios";

// SQLite timestamps are UTC without a "Z"
const when = (s) => (s ? new Date(s.replace(" ", "T") + "Z").toLocaleString() : "");

const RISK = {
  normal: "bg-green-100 text-green-800",
  watch: "bg-amber-100 text-amber-800",
  critical: "bg-red-100 text-red-800",
};

const STATUS = {
  normal: "bg-green-100 text-green-800",
  low: "bg-yellow-100 text-yellow-800",
  high: "bg-orange-100 text-orange-800",
  critical: "bg-red-100 text-red-800",
};

const METRIC_LABEL = {
  heartRate: "Heart rate",
  spo2: "SpO2",
  systolic: "Systolic BP",
  temperature: "Temperature",
};

export default function PatientHistory() {
  const { id } = useParams();
  const [patient, setPatient] = useState(null);
  const [reports, setReports] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      axios.get(`/api/patients/${id}`),
      axios.get(`/api/reports?patientId=${id}`),
      axios.get(`/api/alerts/patient/${id}`),
    ])
      .then(([p, r, a]) => {
        setPatient(p.data);
        setReports(r.data);
        setAlerts(a.data);
      })
      .catch(() => setError("Could not load this patient. Is the server running?"));
  }, [id]);

  if (error) return <p className="text-red-700">{error}</p>;
  if (!patient) return <p className="text-slate-600">Loading...</p>;

  return (
    <div>
      <Link to="/dashboard" className="text-sm font-semibold text-teal-700 hover:underline">
        ← Back to Monitoring
      </Link>

      <div className="bg-white rounded-3xl p-6 shadow-sm mt-4 flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-extrabold text-teal-800">{patient.name}</h1>
          <p className="text-slate-600 text-sm mt-1">Age {patient.age} · Patient ID {patient.id}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <span className={`text-xs font-semibold px-3 py-1 rounded-full uppercase ${RISK[patient.riskLevel] || RISK.normal}`}>
            Risk: {patient.riskLevel}
          </span>
          {patient.reportFlag && (
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-orange-100 text-orange-800">
              Report flagged
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-5 mt-5 lg:grid-cols-2">
        {/* Reports */}
        <div className="bg-white rounded-3xl p-6 shadow-sm h-fit">
          <h2 className="font-extrabold text-lg text-slate-900">Past reports</h2>
          {reports.length === 0 && (
            <p className="text-sm text-slate-500 mt-3">No reports analyzed for this patient yet.</p>
          )}
          <div className="mt-3 space-y-3">
            {reports.map((r) => (
              <details key={r.id} className="border border-slate-200 rounded-2xl p-4">
                <summary className="cursor-pointer">
                  <span className="font-semibold text-slate-900">{r.summary}</span>
                  <span className="block text-xs text-slate-500 mt-0.5">{when(r.createdAt)}</span>
                </summary>
                <div className="mt-3 space-y-2">
                  {r.results.map((x) => (
                    <div key={x.name} className="text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">
                          {x.name}: {x.value} {x.unit}
                        </span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full uppercase ${STATUS[x.status]}`}>
                          {x.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{x.explanation}</p>
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>

        {/* Alerts */}
        <div className="bg-white rounded-3xl p-6 shadow-sm h-fit">
          <h2 className="font-extrabold text-lg text-slate-900">Alert history</h2>
          {alerts.length === 0 && (
            <p className="text-sm text-slate-500 mt-3">No alerts for this patient yet.</p>
          )}
          <div className="mt-3 space-y-3">
            {alerts.map((a) => (
              <div
                key={a.id}
                className={`rounded-2xl p-3 border ${
                  a.severity === "critical" ? "bg-red-50 border-red-200" : "bg-amber-50 border-amber-200"
                }`}
              >
                <p className="text-sm font-semibold text-slate-900">
                  {METRIC_LABEL[a.metric] || a.metric}: {a.value} (limit {a.threshold})
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  <span className="uppercase font-semibold">{a.severity}</span> · {when(a.createdAt)} ·{" "}
                  {a.acknowledged ? "Acknowledged" : "Open"}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}