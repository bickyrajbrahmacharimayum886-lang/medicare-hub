import { createContext, useContext, useState } from "react";

const RoleContext = createContext({ role: "patient", setRole: () => {} });

export function RoleProvider({ children }) {
  const [role, setRoleState] = useState(() => {
    try {
      return localStorage.getItem("role") || "patient";
    } catch {
      return "patient";
    }
  });

  const setRole = (r) => {
    setRoleState(r);
    try {
      localStorage.setItem("role", r);
    } catch {
      /* ignore */
    }
  };

  return <RoleContext.Provider value={{ role, setRole }}>{children}</RoleContext.Provider>;
}

export const useRole = () => useContext(RoleContext);