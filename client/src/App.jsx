import { Routes, Route, Link, NavLink, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import LiveBackground from "./LiveBackground.jsx";
import { useRole } from "./RoleContext.jsx";
import Home from "./pages/Home.jsx";
import ReportAnalyzer from "./pages/ReportAnalyzer.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Queue from "./pages/Queue.jsx";
import PatientHistory from "./pages/PatientHistory.jsx";
function StaffOnly() {
  const { setRole } = useRole();
  return (
    <div className="bg-white rounded-3xl p-8 shadow-sm max-w-md">
      <h1 className="text-2xl font-extrabold text-teal-800">Staff only</h1>
      <p className="text-slate-600 mt-2 text-sm">
        Live patient vitals are visible only to doctors and hospital staff.
      </p>
      <button
        onClick={() => setRole("staff")}
        className="mt-4 bg-teal-700 text-white font-semibold px-5 py-2 rounded-full hover:bg-teal-800 transition"
      >
        Switch to Doctor / Staff
      </button>
    </div>
  );
}

const navClass = ({ isActive }) =>
  `px-4 py-2 rounded-full text-sm font-semibold transition ${
    isActive ? "bg-teal-700 text-white" : "text-teal-900 hover:bg-teal-100"
  }`;

export default function App() {
  const location = useLocation();
  const { role, setRole } = useRole();

  return (
    <div className="min-h-screen text-slate-800">
      <LiveBackground />

      <header className="sticky top-3 z-10 px-4 pt-3">
        <nav className="max-w-6xl mx-auto bg-white/80 backdrop-blur border border-black/5 shadow-sm rounded-3xl md:rounded-full px-4 py-2 flex items-center gap-2 flex-wrap">
          <Link to="/" className="flex items-center gap-2 font-extrabold text-teal-800 text-lg mr-2">
            <span className="grid place-items-center size-8 rounded-full bg-teal-700 text-white text-base">+</span>
            MediCare Hub
          </Link>
          <NavLink to="/" end className={navClass}>Home</NavLink>
          <NavLink to="/reports" className={navClass}>Report Analyzer</NavLink>
          {role === "staff" && <NavLink to="/dashboard" className={navClass}>Monitoring</NavLink>}
          <NavLink to="/queue" className={navClass}>Queue</NavLink>

          <div className="ml-auto flex items-center gap-1 bg-teal-50 rounded-full p-1">
            {[
              ["patient", "Patient"],
              ["staff", "Doctor / Staff"],
            ].map(([value, label]) => (
              <button
                key={value}
                onClick={() => setRole(value)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                  role === value ? "bg-teal-700 text-white" : "text-teal-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            <Routes location={location}>
              <Route path="/" element={<Home />} />
              <Route path="/reports" element={<ReportAnalyzer />} />
              <Route path="/dashboard" element={role === "staff" ? <Dashboard /> : <StaffOnly />} />
              <Route path="/queue" element={<Queue />} />
<Route path="/patients/:id" element={role === "staff" ? <PatientHistory /> : <StaffOnly />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="text-center text-xs text-slate-500 py-8">
        Demo project. Not a substitute for professional medical advice.
      </footer>
    </div>
  );
}