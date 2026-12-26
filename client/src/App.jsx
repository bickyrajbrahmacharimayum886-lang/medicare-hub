import { Routes, Route, Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import LiveBackground from "./LiveBackground.jsx";
import { useAuth } from "./AuthContext.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import Home from "./pages/Home.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import ReportAnalyzer from "./pages/ReportAnalyzer.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Queue from "./pages/Queue.jsx";
import PatientHistory from "./pages/PatientHistory.jsx";
import PatientDashboard from "./pages/PatientDashboard.jsx";

const navClass = ({ isActive }) =>
  `px-4 py-2 rounded-full text-sm font-semibold transition ${
    isActive ? "bg-teal-700 text-white" : "text-teal-900 hover:bg-teal-100"
  }`;

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isDoctor, logout } = useAuth();

  async function handleLogout() {
    await logout();
    navigate("/");
  }

  return (
    <div className="min-h-screen text-slate-800">
      <LiveBackground />

      <header className="sticky top-3 z-10 px-4 pt-3">
        <nav className="max-w-6xl mx-auto bg-white/85 backdrop-blur border border-black/5 shadow-sm rounded-3xl md:rounded-full px-4 py-2 flex items-center gap-2 flex-wrap">
          <Link to="/" className="flex items-center gap-2 font-extrabold text-teal-800 text-lg mr-2">
            <span className="grid place-items-center size-8 rounded-full bg-teal-700 text-white text-base">+</span>
            MediCare Hub
          </Link>

          <NavLink to="/" end className={navClass}>Home</NavLink>
          {user && !isDoctor && <NavLink to="/my-health" className={navClass}>My Health</NavLink>}
          {user && <NavLink to="/reports" className={navClass}>Report Analyzer</NavLink>}
          {isDoctor && <NavLink to="/dashboard" className={navClass}>Monitoring</NavLink>}
          {user && <NavLink to="/queue" className={navClass}>Queue</NavLink>}

          <div className="ml-auto flex items-center gap-2">
            {user ? (
              <>
                <span className="hidden sm:inline-flex items-center gap-2 bg-teal-50 border border-teal-100 rounded-full px-3 py-1 text-xs font-semibold text-teal-900">
                  <span>{user.name}</span>
                  <span className="uppercase text-[10px] bg-teal-700 text-white px-2 py-0.5 rounded-full">
                    {user.role}
                  </span>
                </span>
                <button
                  onClick={handleLogout}
                  className="px-4 py-1.5 rounded-full text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-100 transition"
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-1.5 rounded-full text-sm font-semibold text-teal-900 hover:bg-teal-100 transition"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-1.5 rounded-full text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800 transition"
                >
                  Register
                </Link>
              </>
            )}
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
              <Route path="/login" element={<AuthPage key="login" initialMode="login" />} />
              <Route path="/register" element={<AuthPage key="register" initialMode="register" />} />
              <Route
                path="/my-health"
                element={
                  <ProtectedRoute roles={["patient"]}>
                    <PatientDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute>
                    <ReportAnalyzer />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/queue"
                element={
                  <ProtectedRoute>
                    <Queue />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute roles={["doctor"]}>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patients/:id"
                element={
                  <ProtectedRoute roles={["doctor"]}>
                    <PatientHistory />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="text-center text-xs text-slate-500 py-8">
        College mini project demo. Vitals are simulated. Not a substitute for professional medical advice.
      </footer>
    </div>
  );
}
