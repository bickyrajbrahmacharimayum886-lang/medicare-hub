import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";

const modules = [
  {
    n: "01", to: "/reports", title: "Report Analyzer",
    text: "Upload a lab report PDF and get every value explained in plain language, with abnormal results flagged.",
    cta: "Analyze a report", style: "bg-teal-800 text-white",
  },
  {
    n: "02", to: "/dashboard", title: "Monitoring",
    text: "Live vitals for every patient, with alerts for staff the moment a reading crosses its limit.",
    cta: "Open dashboard", style: "bg-teal-600 text-white",
  },
  {
    n: "03", to: "/queue", title: "Queue",
    text: "Book a visit and see an honest estimate of the waiting time. Critical patients move up automatically.",
    cta: "Book a visit", style: "bg-teal-200 text-teal-900",
  },
];

export default function Home() {
  const [patientCount, setPatientCount] = useState("-");
  const [active, setActive] = useState(0);
  const [summary, setSummary] = useState(null);

useEffect(() => {
  const load = () => {
    axios
      .get("/api/summary")
      .then((r) => {
        setSummary(r.data);
        setPatientCount(r.data.patientCount ?? "-");
      })
      .catch(() => {});
  };
  load();
  const timer = setInterval(load, 5000);
  return () => clearInterval(timer);
}, []);

const liveText = summary
  ? [
      `${summary.reportsAnalyzed} reports analyzed`,
      `${summary.activeAlerts} active alerts`,
      `Current wait: ${summary.currentWaitMinutes} min`,
    ]
  : ["", "", ""];

  return (
    <div className="space-y-12">
      {/* Hero bento */}
      <section className="grid gap-4 md:grid-cols-[1.25fr_1fr]">
        <div className="flex flex-col gap-4">
          <div className="bg-white rounded-3xl p-7 md:p-9 shadow-sm">
            <span className="inline-flex items-center gap-2 text-xs font-semibold bg-teal-50 text-teal-800 rounded-full px-3 py-1">
              <span className="size-2 rounded-full bg-teal-500" /> Hackathon demo
            </span>
            <h1 className="mt-5 text-4xl md:text-5xl font-extrabold leading-[1.05] text-slate-900">
              Care that <span className="text-teal-600">understands</span> your reports.
            </h1>
            <p className="mt-4 text-slate-600 max-w-md">
              One connected platform: explain lab reports in plain language, monitor patients live,
              and keep the waiting room moving.
            </p>
            <div className="mt-6 flex gap-3 flex-wrap">
              <Link to="/reports" className="bg-teal-700 text-white font-semibold px-6 py-3 rounded-full hover:bg-teal-800 transition">
                Analyze a report
              </Link>
              <Link to="/dashboard" className="border border-slate-300 font-semibold px-6 py-3 rounded-full hover:bg-teal-50 transition">
                See live monitoring
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            {[
              [patientCount, "patients on record"],
              ["3", "connected modules"],
              ["24/7", "live vitals"],
            ].map(([big, small]) => (
              <div key={small} className="bg-white rounded-3xl p-5 shadow-sm">
                <p className="text-3xl font-extrabold text-teal-800">{big}</p>
                <p className="text-xs text-slate-500 mt-1">{small}</p>
              </div>
            ))}
          </div>

          <div className="bg-teal-50 rounded-3xl p-5 border border-teal-100">
            <p className="text-sm font-semibold text-teal-900">One patient record, three modules</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {["Reports", "Vitals", "Alerts", "Queue priority", "Plain language"].map((t) => (
                <span key={t} className="text-xs font-medium bg-white border border-teal-100 rounded-full px-3 py-1">
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Visual card (decorative sample data) */}
        <div className="relative overflow-hidden rounded-3xl bg-teal-800 text-white p-7 min-h-[340px] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-semibold bg-white/10 rounded-full px-3 py-1">
              <span className="size-2 rounded-full bg-emerald-300 animate-pulse" /> Live
            </span>
            <span className="text-xs text-teal-200">sample data</span>
          </div>

          <div>
            <p className="text-sm text-teal-200">Heart rate</p>
            <p className="text-6xl font-extrabold">72 <span className="text-xl font-semibold text-teal-200">bpm</span></p>
            <svg viewBox="0 0 300 80" className="w-full mt-4">
              <path
                className="ecg" pathLength="1"
                d="M0 40 H60 L72 40 L82 10 L94 70 L106 40 H150 L162 40 L172 22 L182 52 L192 40 H300"
                fill="none" stroke="#86b7a0" strokeWidth="3"
                strokeLinecap="round" strokeLinejoin="round"
              />
            </svg>
          </div>

          <div className="flex gap-3 flex-wrap">
            <span className="bg-white/10 backdrop-blur rounded-2xl px-4 py-2 text-sm">SpO2 98%</span>
            <span className="bg-amber-300/20 text-amber-100 rounded-2xl px-4 py-2 text-sm">Alert: BP 150/95</span>
          </div>
        </div>
      </section>

      {/* Expanding module panels */}
      <section>
        <h2 className="text-3xl font-extrabold text-slate-900">Our modules</h2>
        <p className="text-slate-600 mt-1 text-sm">Three tools, one shared patient record. Hover to explore, click to open.</p>

        <div className="mt-6 flex flex-col md:flex-row gap-4">
          {modules.map((m, i) => (
            <Link
              key={m.to}
              to={m.to}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              className={`${m.style} relative overflow-hidden rounded-3xl p-6 md:min-h-[320px] transition-all duration-500 ${
                active === i ? "md:flex-[3]" : "md:flex-1"
              }`}
            >
              <div className={`md:min-w-[260px] transition-opacity duration-300 ${active === i ? "md:opacity-100" : "md:opacity-0"}`}>
                <span className="text-xs font-semibold opacity-70">{m.n}</span>
                <h3 className="mt-2 text-2xl font-extrabold">{m.title}</h3>
                <p className="mt-3 text-sm opacity-90 max-w-sm">{m.text}</p>
                {liveText[i] && (
  <p className="mt-4 inline-block text-xs font-semibold bg-black/10 rounded-full px-3 py-1">
    {liveText[i]}
  </p>
)}
                <span className="inline-block mt-5 bg-white text-teal-900 text-sm font-semibold px-4 py-2 rounded-full">
                  {m.cta}
                </span>
              </div>

              {/* Vertical label shown while collapsed (desktop only) */}
              <span
                className={`hidden md:block absolute bottom-6 left-1/2 -translate-x-1/2 rotate-180 [writing-mode:vertical-rl] font-bold transition-opacity duration-300 ${
                  active === i ? "opacity-0" : "opacity-100"
                }`}
              >
                {m.title}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}