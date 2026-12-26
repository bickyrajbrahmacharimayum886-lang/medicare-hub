import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../AuthContext.jsx";
import { useToast } from "../ToastContext.jsx";

const STATUS_STYLES = {
  normal: "bg-green-100 text-green-800",
  low: "bg-yellow-100 text-yellow-800",
  high: "bg-orange-100 text-orange-800",
  critical: "bg-red-100 text-red-800",
};

export default function ReportAnalyzer() {
  const { user, isDoctor } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState(() => searchParams.get("patientId") || "");
  const [file, setFile] = useState(null);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState(null);

  useEffect(() => {
    if (!isDoctor) return;
    axios.get("/api/patients").then((r) => setPatients(r.data)).catch(() => {});
  }, [isDoctor]);

  async function handleAnalyze() {
    setError("");
    setReport(null);
    if (!file && !text.trim()) {
      setError("Upload a PDF or paste the report text first.");
      return;
    }
    const form = new FormData();
    if (file) form.append("file", file);
    else form.append("text", text);
    if (isDoctor && patientId) form.append("patientId", patientId);

    setLoading(true);
    try {
      const { data } = await axios.post("/api/reports/analyze", form);
      setReport(data);
      toast.success(`Analyzed ${data.totalTests} lab test${data.totalTests === 1 ? "" : "s"}.`);
    } catch (err) {
      const msg = err.response?.data?.error || "Something went wrong. Is the server running?";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-extrabold text-teal-800">Report Analyzer</h1>
      <p className="text-slate-600 mt-1 text-sm">
        Upload a text-based lab report PDF, or paste the report text.
      </p>

      <div className="bg-white rounded-3xl border border-black/5 shadow-sm p-6 mt-6 space-y-4">
        {isDoctor ? (
          <div>
            <label htmlFor="report-patient" className="block text-sm font-medium mb-1">
              Assign to patient (optional)
            </label>
            <select
              id="report-patient"
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="border border-slate-300 rounded-xl px-3 py-2 w-full md:w-72"
            >
              <option value="">No patient selected</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        ) : (
          <p className="text-xs font-medium bg-teal-50 text-teal-900 border border-teal-100 rounded-2xl px-4 py-2.5">
            This report will be saved privately to your account (<strong>{user?.name}</strong>).
          </p>
        )}

        <div>
          <label htmlFor="report-file" className="block text-sm font-medium mb-1">PDF report</label>
          <input
            id="report-file"
            type="file"
            accept="application/pdf"
            onChange={(e) => setFile(e.target.files[0] || null)}
            className="block text-sm"
          />
        </div>

        <div>
          <label htmlFor="report-text" className="block text-sm font-medium mb-1">Or paste report text</label>
          <textarea
            id="report-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder="Hemoglobin 10.2 g/dL, WBC 12500, Fasting Glucose 182 mg/dL ..."
            className="border border-slate-300 rounded-xl px-3 py-2 w-full text-sm"
          />
        </div>

        <button
          onClick={handleAnalyze}
          disabled={loading}
          className="bg-teal-700 text-white font-semibold px-6 py-2.5 rounded-full hover:bg-teal-800 transition disabled:opacity-60"
        >
          {loading ? "Analyzing..." : "Analyze report"}
        </button>

        {error && <p className="text-red-700 text-sm">{error}</p>}
      </div>

      {report && (
        <div className="mt-6">
          <div className="bg-teal-50 border border-teal-200 rounded-3xl p-5 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="font-semibold text-teal-900">{report.summary}</p>
              <div className="flex gap-2 flex-wrap items-center">
                {report.sexUsedForRanges && report.sexUsedForRanges !== "unspecified" && (
                  <span className="text-xs font-semibold bg-white border border-teal-200 text-teal-800 px-3 py-1 rounded-full capitalize">
                    Ranges: {report.sexUsedForRanges}
                  </span>
                )}
                <span className="text-xs font-semibold bg-white border border-teal-200 text-teal-800 px-3 py-1 rounded-full">
                  Mode: {report.mode}
                </span>
                <a
                  href={`/api/reports/${report.reportId}/pdf`}
                  download={`medicare-report-${report.reportId}.pdf`}
                  className="text-xs font-semibold bg-teal-700 text-white px-3.5 py-1.5 rounded-full hover:bg-teal-800 transition"
                >
                  Download PDF
                </a>
              </div>
            </div>
            {report.friendlyOverview && (
              <p className="text-sm text-teal-900/90 border-t border-teal-200/70 pt-2">
                {report.friendlyOverview}
              </p>
            )}
          </div>

          <div className="grid gap-3 mt-4">
            {report.results.map((r) => (
              <div key={r.name} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold">{r.name}</h3>
                    {r.category && (
                      <span className="text-[11px] font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                        {r.category}
                      </span>
                    )}
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full uppercase ${STATUS_STYLES[r.status]}`}>
                    {r.status}
                  </span>
                </div>
                <p className="text-sm mt-1">
                  <span className="font-medium">{r.value} {r.unit}</span>
                  <span className="text-slate-500">
                    {" "}
                    (normal: {r.normalRange}
                    {r.rangeBasis && r.rangeBasis !== "general adult" ? `, ${r.rangeBasis}` : ""})
                  </span>
                  {r.convertedFrom && (
                    <span className="ml-2 text-xs text-teal-700">
                      converted from {r.convertedFrom}
                    </span>
                  )}
                </p>
                <p className="text-sm text-slate-600 mt-2">{r.explanation}</p>
              </div>
            ))}
          </div>

          <p className="text-xs text-slate-500 mt-4 bg-white/70 border border-slate-200 rounded-2xl px-4 py-3">
            {report.disclaimer}
          </p>
        </div>
      )}
    </div>
  );
}
