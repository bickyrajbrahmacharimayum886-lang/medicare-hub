import { useState } from "react";
import { Routes, Route, Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import LiveBackground from "./LiveBackground.jsx";
import { useAuth } from "./AuthContext.jsx";
import { useToast } from "./ToastContext.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import Home from "./pages/Home.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import ReportAnalyzer from "./pages/ReportAnalyzer.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Queue from "./pages/Queue.jsx";
import PatientHistory from "./pages/PatientHistory.jsx";
import PatientDashboard from "./pages/PatientDashboard.jsx";

const navClass = ({ isActive }) =>
  `px-4 py-2 rounded-full text-sm font-semibold transition whitespace-nowrap ${
    isActive ? "bg-teal-700 text-white shadow-sm" : "text-teal-900 hover:bg-teal-100"
  }`;

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isDoctor, logout } = useAuth();
  const toast = useToast();
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    toast.info("You have been logged out.");
    navigate("/");
  }

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="min-h-screen text-slate-800 flex flex-col">
      <LiveBackground />

      <header className="sticky top-3 z-30 px-4 pt-3">
        <nav
          aria-label="Main navigation"
          className="max-w-6xl mx-auto bg-white/85 backdrop-blur-md border border-black/5 shadow-sm rounded-3xl px-4 py-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Link
                to="/"
                onClick={closeMenu}
                className="flex items-center gap-2 font-extrabold text-teal-800 text-lg mr-2 shrink-0"
              >
                <span className="grid place-items-center size-8 rounded-full bg-teal-700 text-white text-base shadow-sm">
                  +
                </span>
                MediCare Hub
              </Link>

              {/* Desktop links */}
              <div className="hidden md:flex items-center gap-1">
                <NavLink to="/" end className={navClass}>Home</NavLink>
                {user && !isDoctor && <NavLink to="/my-health" className={navClass}>My Health</NavLink>}
                {user && <NavLink to="/reports" className={navClass}>Report Analyzer</NavLink>}
                {isDoctor && <NavLink to="/dashboard" className={navClass}>Monitoring</NavLink>}
                {user && <NavLink to="/queue" className={navClass}>Queue</NavLink>}
              </div>
            </div>

            {/* Desktop auth controls */}
            <div className="hidden md:flex items-center gap-2">
              {user ? (
                <>
                  <span className="inline-flex items-center gap-2 bg-teal-50 border border-teal-100 rounded-full px-3 py-1.5 text-xs font-semibold text-teal-900">
                    <span className="max-w-[140px] truncate">{user.name}</span>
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
                    className="px-4 py-1.5 rounded-full text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800 transition shadow-sm"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>

            {/* Mobile hamburger button */}
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              className="md:hidden grid place-items-center size-10 rounded-full border border-slate-200 text-teal-900 hover:bg-teal-50 transition"
            >
              <span className="sr-only">Menu</span>
              <div className="space-y-1.5">
                <span className={`block h-0.5 w-5 bg-current transition ${menuOpen ? "translate-y-2 rotate-45" : ""}`} />
                <span className={`block h-0.5 w-5 bg-current transition ${menuOpen ? "opacity-0" : ""}`} />
                <span className={`block h-0.5 w-5 bg-current transition ${menuOpen ? "-translate-y-2 -rotate-45" : ""}`} />
              </div>
            </button>
          </div>

          {/* Mobile collapsible drawer */}
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                className="md:hidden overflow-hidden"
              >
                <div className="pt-3 mt-3 border-t border-slate-100 flex flex-col gap-1.5 pb-1">
                  <NavLink to="/" end className={navClass} onClick={closeMenu}>Home</NavLink>
                  {user && !isDoctor && (
                    <NavLink to="/my-health" className={navClass} onClick={closeMenu}>My Health</NavLink>
                  )}
                  {user && (
                    <NavLink to="/reports" className={navClass} onClick={closeMenu}>Report Analyzer</NavLink>
                  )}
                  {isDoctor && (
                    <NavLink to="/dashboard" className={navClass} onClick={closeMenu}>Monitoring</NavLink>
                  )}
                  {user && (
                    <NavLink to="/queue" className={navClass} onClick={closeMenu}>Queue</NavLink>
                  )}

                  <div className="pt-2 mt-1 border-t border-slate-100 flex flex-col gap-2">
                    {user ? (
                      <>
                        <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-teal-50 text-xs font-semibold text-teal-900">
                          <span>{user.name}</span>
                          <span className="uppercase text-[10px] bg-teal-700 text-white px-2 py-0.5 rounded-full">
                            {user.role}
                          </span>
                        </div>
                        <button
                          onClick={handleLogout}
                          className="w-full py-2.5 rounded-full text-sm font-semibold border border-slate-300 text-slate-700 hover:bg-slate-100 transition"
                        >
                          Log out
                        </button>
                      </>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <Link
                          to="/login"
                          onClick={closeMenu}
                          className="text-center py-2.5 rounded-full text-sm font-semibold border border-teal-200 text-teal-900 hover:bg-teal-50 transition"
                        >
                          Log in
                        </Link>
                        <Link
                          to="/register"
                          onClick={closeMenu}
                          className="text-center py-2.5 rounded-full text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800 transition"
                        >
                          Register
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </nav>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 py-8 flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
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

      <footer className="text-center text-xs text-slate-500 py-8 px-4">
        MediCare Hub — College mini-project demo. Vitals are simulated and lab explanations are general educational ranges, not medical advice.
      </footer>
    </div>
  );
}
