import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../AuthContext.jsx";
import { useToast } from "../ToastContext.jsx";
import { CardSkeleton, EmptyState } from "../components/Skeleton.jsx";

// SQLite timestamps are UTC without a "Z"
const when = (s) => {
  if (!s) return "";
  const iso = s.includes("T") ? s : s.replace(" ", "T") + "Z";
  return new Date(iso).toLocaleString();
};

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
  const { user } = useAuth();
  const toast = useToast();
  const [patient, setPatient] = useState(null);
  const [reports, setReports] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [notes, setNotes] = useState([]);
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [noteError, setNoteError] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    Promise.all([
      axios.get(`/api/patients/${id}`),
      axios.get(`/api/reports?patientId=${id}`),
      axios.get(`/api/alerts/patient/${id}`),
      axios.get(`/api/notes?patientId=${id}`),
    ])
      .then(([p, r, a, n]) => {
        setPatient(p.data);
        setReports(r.data);
        setAlerts(a.data);
        setNotes(n.data);
        setError("");
      })
      .catch(() => setError("Could not load this patient. Is the server running?"));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function addNote(e) {
    e.preventDefault();
    setNoteError("");
    if (noteText.trim().length < 2) {
      setNoteError("Please write a note first.");
      return;
    }
    setSavingNote(true);
    try {
      const { data } = await axios.post("/api/notes", {
        patientId: Number(id),
        text: noteText.trim(),
      });
      setNotes((prev) => [data, ...prev]);
      setNoteText("");
      toast.success("Doctor note saved.");
    } catch (err) {
      const msg = err.response?.data?.error || "Could not save note.";
      setNoteError(msg);
      toast.error(msg);
    } finally {
      setSavingNote(false);
    }
  }

  async function deleteNote(noteId) {
    try {
      await axios.delete(`/api/notes/${noteId}`);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      toast.info("Note deleted.");
    } catch (err) {
      const msg = err.response?.data?.error || "Could not delete note.";
      setNoteError(msg);
      toast.error(msg);
    }
  }

  if (error) return <p className="text-red-700">{error}</p>;
  if (!patient) {
    return (
      <div className="space-y-5">
        <CardSkeleton lines={2} />
        <CardSkeleton lines={3} />
        <div className="grid gap-5 lg:grid-cols-2">
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Link to="/dashboard" className="text-sm font-semibold text-teal-700 hover:underline">
        ← Back to Monitoring
      </Link>

      <div className="bg-white rounded-3xl p-6 shadow-sm flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-extrabold text-teal-800">{patient.name}</h1>
          <p className="text-slate-600 text-sm mt-1">
            {patient.age != null ? `Age ${patient.age}` : "Age not set"}
            {patient.sex && patient.sex !== "unspecified" ? ` · ${patient.sex}` : ""}
            {` · Patient ID ${patient.id}`}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          <span className={`text-xs font-semibold px-3 py-1 rounded-full uppercase ${RISK[patient.riskLevel] || RISK.normal}`}>
            Risk: {patient.riskLevel}
          </span>
          {patient.reportFlag && (
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-orange-100 text-orange-800">
              Report flagged
            </span>
          )}
          <Link
            to={`/reports?patientId=${patient.id}`}
            className="text-xs font-semibold bg-teal-700 text-white px-4 py-1.5 rounded-full hover:bg-teal-800 transition"
          >
            + Upload report
          </Link>
        </div>
      </div>

      {/* Doctor notes (private to doctors) */}
      <section className="bg-white rounded-3xl p-6 shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-extrabold text-lg text-slate-900">Doctor notes</h2>
          <span className="text-[11px] font-semibold bg-teal-50 text-teal-800 px-3 py-1 rounded-full">
            Private to doctors
          </span>
        </div>

        <form onSubmit={addNote} className="mt-4 space-y-2.5">
          <label htmlFor="doctor-note-input" className="sr-only">
            Add a clinical note
          </label>
          <textarea
            id="doctor-note-input"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            rows={3}
            placeholder={`Write a clinical note about ${patient.name}...`}
            className="border border-slate-300 rounded-2xl px-4 py-2.5 w-full text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="submit"
              disabled={savingNote}
              className="bg-teal-700 text-white text-sm font-semibold px-5 py-2 rounded-full hover:bg-teal-800 transition disabled:opacity-60"
            >
              {savingNote ? "Saving..." : "Add note"}
            </button>
            {noteError && <p className="text-xs text-red-700">{noteError}</p>}
          </div>
        </form>

        <div className="mt-5 space-y-3">
          {notes.length === 0 ? (
            <EmptyState title="No doctor notes yet" description="Add private clinical notes for follow-ups or observations above." />
          ) : (
            notes.map((n) => (
              <div key={n.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-teal-900">
                    {n.doctorName}{" "}
                    <span className="font-normal text-slate-500">· {when(n.createdAt)}</span>
                  </p>
                  {n.doctorId === user?.id && (
                    <button
                      onClick={() => deleteNote(n.id)}
                      className="text-xs font-semibold text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  )}
                </div>
                <p className="text-sm text-slate-800 mt-1.5 whitespace-pre-wrap">{n.text}</p>
              </div>
            ))
          )}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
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
                  <a
                    href={`/api/reports/${r.id}/pdf`}
                    download={`medicare-report-${r.id}.pdf`}
                    className="inline-block text-xs font-semibold text-teal-800 border border-teal-200 bg-teal-50 px-3 py-1 rounded-full hover:bg-teal-100 transition"
                  >
                    Download PDF summary
                  </a>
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
