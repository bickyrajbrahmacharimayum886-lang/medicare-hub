import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";
import { useToast } from "../ToastContext.jsx";

export default function AuthPage({ initialMode = "login" }) {
  const { user, login, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState(initialMode);
  const [role, setRole] = useState("patient");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [age, setAge] = useState("");
  const [sex, setSex] = useState("unspecified");
  const [doctorCode, setDoctorCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={user.role === "doctor" ? "/dashboard" : "/my-health"} replace />;
  }

  const from = location.state?.from;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (mode === "register") {
      if (name.trim().length < 2) {
        setError("Please enter your full name (at least 2 characters).");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }
      if (role === "doctor" && !doctorCode.trim()) {
        setError("Please enter the doctor signup code.");
        return;
      }
    }

    setSubmitting(true);
    try {
      let signedInUser;
      if (mode === "login") {
        signedInUser = await login(email.trim(), password);
        toast.success(`Welcome back, ${signedInUser.name}!`);
      } else {
        signedInUser = await register({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
          age: role === "patient" && age !== "" ? Number(age) : undefined,
          sex: role === "patient" ? sex : undefined,
          doctorCode: role === "doctor" ? doctorCode.trim() : undefined,
        });
        toast.success(`Account created! Welcome, ${signedInUser.name}.`);
      }

      const fallback = signedInUser.role === "doctor" ? "/dashboard" : "/my-health";
      navigate(from || fallback, { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || "Could not complete request. Is the server running?");
    } finally {
      setSubmitting(false);
    }
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
  }

  return (
    <div className="max-w-4xl mx-auto grid gap-5 md:grid-cols-[0.9fr_1.1fr] items-start">
      {/* Side info panel */}
      <div className="bg-teal-800 text-white rounded-3xl p-7 shadow-sm space-y-5">
        <span className="inline-block text-xs font-semibold uppercase tracking-wide bg-white/10 px-3 py-1 rounded-full">
          Secure Portal
        </span>
        <h2 className="text-2xl font-extrabold leading-tight">
          Private access for patients &amp; doctors.
        </h2>
        <ul className="space-y-3 text-sm text-teal-50">
          <li className="flex gap-2.5 items-start">
            <span className="mt-0.5 grid place-items-center size-5 rounded-full bg-teal-600 text-xs font-bold shrink-0">
              ✓
            </span>
            <span>
              <strong>Patients</strong> see only their own reports, vitals, alerts, and queue entries.
            </span>
          </li>
          <li className="flex gap-2.5 items-start">
            <span className="mt-0.5 grid place-items-center size-5 rounded-full bg-teal-600 text-xs font-bold shrink-0">
              ✓
            </span>
            <span>
              <strong>Doctors</strong> monitor all patients, adjust alert thresholds, manage the queue, and add private clinical notes.
            </span>
          </li>
          <li className="flex gap-2.5 items-start">
            <span className="mt-0.5 grid place-items-center size-5 rounded-full bg-teal-600 text-xs font-bold shrink-0">
              ✓
            </span>
            <span>
              Sessions use signed <strong>httpOnly</strong> cookies and <strong>bcrypt</strong> password hashes.
            </span>
          </li>
        </ul>
        <p className="text-[11px] text-teal-200 pt-2 border-t border-white/10">
          Demo project only. Vital signs shown after login are simulated.
        </p>
      </div>

      {/* Auth form card */}
      <div className="bg-white rounded-3xl p-7 shadow-sm border border-black/5">
        <div className="flex bg-teal-50 rounded-full p-1 mb-6" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            onClick={() => switchMode("login")}
            className={`flex-1 py-2 rounded-full text-sm font-semibold transition ${
              mode === "login" ? "bg-teal-700 text-white shadow-sm" : "text-teal-900"
            }`}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            onClick={() => switchMode("register")}
            className={`flex-1 py-2 rounded-full text-sm font-semibold transition ${
              mode === "register" ? "bg-teal-700 text-white shadow-sm" : "text-teal-900"
            }`}
          >
            Create account
          </button>
        </div>

        <h1 className="text-2xl font-extrabold text-teal-800">
          {mode === "login" ? "Welcome back" : "Join MediCare Hub"}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          {mode === "login"
            ? "Sign in with your email and password."
            : "Patients sign up freely. Doctors need the staff signup code."}
        </p>

        {mode === "register" && (
          <div className="mt-5">
            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
              Register as
            </span>
            <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Account role">
              {[
                ["patient", "Patient"],
                ["doctor", "Doctor / Staff"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={role === value}
                  onClick={() => {
                    setRole(value);
                    setError("");
                  }}
                  className={`py-2.5 rounded-2xl text-sm font-semibold border transition ${
                    role === value
                      ? "bg-teal-50 border-teal-600 text-teal-900"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === "register" && (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium mb-1">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={role === "doctor" ? "Dr. Meera Patel" : "Your full name"}
                className="border border-slate-300 rounded-xl px-3.5 py-2.5 w-full focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium mb-1">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="border border-slate-300 rounded-xl px-3.5 py-2.5 w-full focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-sm font-medium mb-1">
              Password
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={mode === "register" ? 8 : undefined}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "register" ? "At least 8 characters" : "Enter password"}
                className="border border-slate-300 rounded-xl px-3.5 py-2.5 pr-16 w-full focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-teal-700 hover:underline"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {mode === "register" && role === "patient" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="auth-age" className="block text-sm font-medium mb-1">
                  Age <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  id="auth-age"
                  type="number"
                  min={0}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="e.g. 24"
                  className="border border-slate-300 rounded-xl px-3.5 py-2.5 w-full focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label htmlFor="auth-sex" className="block text-sm font-medium mb-1">
                  Sex <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <select
                  id="auth-sex"
                  value={sex}
                  onChange={(e) => setSex(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-2.5 w-full focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="unspecified">Prefer not to say</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
          )}

          {mode === "register" && role === "doctor" && (
            <div>
              <label htmlFor="auth-doctor-code" className="block text-sm font-medium mb-1">
                Doctor signup code
              </label>
              <input
                id="auth-doctor-code"
                type="password"
                required
                value={doctorCode}
                onChange={(e) => setDoctorCode(e.target.value)}
                placeholder="Enter secret staff code"
                className="border border-slate-300 rounded-xl px-3.5 py-2.5 w-full focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <p className="text-xs text-slate-500 mt-1">
                Verified on the server against <code>DOCTOR_SIGNUP_CODE</code> in <code>server/.env</code>.
              </p>
            </div>
          )}

          {error && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-2xl px-4 py-2.5">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-teal-700 text-white font-semibold py-3 rounded-full hover:bg-teal-800 transition shadow-sm disabled:opacity-60"
          >
            {submitting
              ? "Please wait..."
              : mode === "login"
              ? "Log in"
              : `Create ${role === "doctor" ? "doctor" : "patient"} account`}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500 mt-5">
          {mode === "login" ? (
            <>
              New here?{" "}
              <Link to="/register" onClick={() => switchMode("register")} className="text-teal-700 font-semibold hover:underline">
                Create an account
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link to="/login" onClick={() => switchMode("login")} className="text-teal-700 font-semibold hover:underline">
                Log in
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
