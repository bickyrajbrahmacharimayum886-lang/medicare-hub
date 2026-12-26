import { createContext, useCallback, useContext, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const ToastContext = createContext({
  toast: { success: () => {}, error: () => {}, info: () => {} },
});

const STYLES = {
  success: "bg-teal-800 text-white border-teal-700",
  error: "bg-red-700 text-white border-red-600",
  info: "bg-white text-slate-900 border-slate-200",
};

const ICON = {
  success: "✓",
  error: "!",
  info: "i",
};

let nextId = 1;

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);

  const remove = useCallback((id) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (type, message) => {
      if (!message) return;
      const id = nextId++;
      setItems((prev) => [...prev.slice(-3), { id, type, message }]);
      setTimeout(() => remove(id), 4000);
    },
    [remove]
  );

  const toast = {
    success: (msg) => push("success", msg),
    error: (msg) => push("error", msg),
    info: (msg) => push("info", msg),
  };

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-5 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 items-end pointer-events-none"
      >
        <AnimatePresence>
          {items.map((item) => (
            <motion.div
              key={item.id}
              role={item.type === "error" ? "alert" : "status"}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className={`pointer-events-auto flex items-center gap-3 rounded-2xl border px-4 py-3 shadow-lg max-w-sm w-full sm:w-auto text-sm font-medium ${STYLES[item.type]}`}
            >
              <span className="grid place-items-center size-5 rounded-full bg-white/20 text-xs font-extrabold shrink-0">
                {ICON[item.type]}
              </span>
              <span className="flex-1">{item.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => remove(item.id)}
                className="opacity-75 hover:opacity-100 text-xs font-bold px-1"
              >
                ×
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext).toast;
