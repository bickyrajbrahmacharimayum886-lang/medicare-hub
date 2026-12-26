import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../AuthContext.jsx";

const MODULES = [
  {
    n: "01",
    to: "/reports",
    title: "Report Analyzer",
    text: "Upload a lab report PDF or paste text and get up to 55 common tests explained in plain English, with abnormal values flagged.",
    cta: "Analyze a report",
    style: "bg-teal-800 text-white",
  },
  {
    n: "02",
    to: "/dashboard",
    title: "Vitals Monitoring",
    text: "Doctors monitor live simulated vitals for every patient, edit alert thresholds, acknowledge alerts, and record clinical notes.",
    cta: "Open monitoring",
    style: "bg-teal-600 text-white",
  },
  {
    n: "03",
    to: "/queue",
    title: "Smart Queue",
    text: "Book a visit with transparent wait estimates. Urgent keywords and critical vital alerts automatically move patients up the line.",
    cta: "Open queue",
    style: "bg-teal-200 text-teal-900",
  },
];

const STEPS = [
  {
    step: "1",
    title: "Create your account",
    text: "Patients sign up freely and get a private record. Doctors verify with the staff signup code.",
  },
  {
    step: "2",
    title: "Upload reports or book a visit",
    text: "Analyze blood tests with our 55-test rule engine, or join the queue with automatic urgency triage.",
  },
  {
    step: "3",
    title: "Connected care in real time",
    text: "Flagged reports and critical simulated alerts surface instantly on the doctor dashboard and queue.",
  },
];

export default function Home() {
  const { user, isDoctor } = useAuth();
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
    <div className="space-y-14">
      {/* Hero bento */}
      <section className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <div className="flex flex-col gap-4">
          <div className="bg-white rounded-3xl p-7 md:p-10 shadow-sm border border-black/5">
            <span className="inline-flex items-center gap-2 text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-100 rounded-full px-3.5 py-1">
              <span className="size-2 rounded-full bg-teal-500" /> Connected Clinic Portal
            </span>
            <h1 className="mt-5 text-4xl sm:text-5xl font-extrabold leading-[1.06] text-slate-900">
              Care that <span className="text-teal-600">understands</span> your reports.
            </h1>
            <p className="mt-4 text-slate-600 max-w-lg leading-relaxed">
              One connected platform for patients and doctors: explain lab reports in plain
              language, monitor live <em>simulated</em> vitals, and keep the waiting room prioritized safely.
            </p>

            <div className="mt-7 flex gap-3 flex-wrap">
              {user ? (
                <>
                  <Link
                    to={isDoctor ? "/dashboard" : "/my-health"}
                    className="bg-teal-700 text-white font-semibold px-6 py-3 rounded-full hover:bg-teal-800 transition shadow-sm"
                  >
                    {isDoctor ? "Open Doctor Dashboard" : "Open My Health"}
                  </Link>
                  <Link
                    to="/reports"
                    className="border border-slate-300 bg-white font-semibold px-6 py-3 rounded-full hover:bg-teal-50 transition"
                  >
                    Analyze a report
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="bg-teal-700 text-white font-semibold px-6 py-3 rounded-full hover:bg-teal-800 transition shadow-sm"
                  >
                    Create free account
                  </Link>
                  <Link
                    to="/login"
                    className="border border-slate-300 bg-white font-semibold px-6 py-3 rounded-full hover:bg-teal-50 transition"
                  >
                    Log in
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {[
              [patientCount, "patients on record"],
              ["55", "lab tests supported"],
              ["3", "connected modules"],
            ].map(([big, small]) => (
              <div key={small} className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-black/5">
                <p className="text-2xl sm:text-3xl font-extrabold text-teal-800">{big}</p>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-1">{small}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Visual preview card (decorative simulated data) */}
        <div className="relative overflow-hidden rounded-3xl bg-teal-800 text-white p-7 min-h-[320px] flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold bg-white/10 rounded-full px-3 py-1">
              <span className="size-2 rounded-full bg-emerald-300 animate-pulse" /> Preview
            </span>
            <span className="text-xs text-teal-200">simulated vitals</span>
          </div>

          <div>
            <p className="text-sm text-teal-200">Heart rate</p>
            <p className="text-5xl sm:text-6xl font-extrabold mt-1">
              72 <span className="text-xl font-semibold text-teal-200">bpm</span>
            </p>
            <svg viewBox="0 0 300 80" className="w-full mt-4" aria-hidden="true">
              <path
                className="ecg"
                pathLength="1"
                d="M0 40 H60 L72 40 L82 10 L94 70 L106 40 H150 L162 40 L172 22 L182 52 L192 40 H300"
                fill="none"
                stroke="#86b7a0"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <div className="flex gap-2.5 flex-wrap">
            <span className="bg-white/10 backdrop-blur rounded-2xl px-4 py-2 text-sm">SpO2 98%</span>
            <span className="bg-amber-300/20 text-amber-100 rounded-2xl px-4 py-2 text-sm">
              Private role-based access
            </span>
          </div>
        </div>
      </section>

      {/* How it works strip */}
      <section aria-labelledby="how-it-works-heading">
        <h2 id="how-it-works-heading" className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          How it works
        </h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {STEPS.map((item) => (
            <div
              key={item.step}
              className="bg-white rounded-3xl p-6 shadow-sm border border-black/5 flex flex-col gap-2"
            >
              <span className="grid place-items-center size-9 rounded-full bg-teal-700 text-white text-sm font-extrabold">
                {item.step}
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 mt-1">{item.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Expanding module panels */}
      <section aria-labelledby="modules-heading">
        <h2 id="modules-heading" className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          Our three modules
        </h2>
        <p className="text-slate-600 mt-1 text-sm">
          Shared patient record across reports, monitoring, and the waiting room.
        </p>

        <div className="mt-6 flex flex-col md:flex-row gap-4">
          {MODULES.map((m, i) => (
            <Link
              key={m.to}
              to={m.to}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              className={`${m.style} relative overflow-hidden rounded-3xl p-6 md:min-h-[300px] shadow-sm transition-all duration-500 ${
                active === i ? "md:flex-[3]" : "md:flex-1"
              }`}
            >
              <div
                className={`md:min-w-[260px] transition-opacity duration-300 ${
                  active === i ? "md:opacity-100" : "md:opacity-0"
                }`}
              >
                <span className="text-xs font-semibold opacity-75">{m.n}</span>
                <h3 className="mt-2 text-2xl font-extrabold">{m.title}</h3>
                <p className="mt-3 text-sm opacity-90 max-w-sm leading-relaxed">{m.text}</p>
                {liveText[i] && (
                  <p className="mt-4 inline-block text-xs font-semibold bg-black/15 rounded-full px-3 py-1">
                    {liveText[i]}
                  </p>
                )}
                <span className="inline-block mt-5 bg-white text-teal-900 text-sm font-semibold px-4 py-2 rounded-full">
                  {m.cta}
                </span>
              </div>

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
