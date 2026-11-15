export default function LiveBackground() {
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
      <div className="blob bg-teal-300 size-[420px] -top-24 -left-24" />
      <div className="blob bg-emerald-200 size-[380px] top-1/3 -right-20 [animation-delay:-6s]" />
      <div className="blob bg-teal-200 size-[460px] -bottom-32 left-1/3 [animation-delay:-12s]" />

      {/* Faint heartbeat line across the bottom */}
      <svg
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        className="absolute bottom-10 left-0 w-full h-24 opacity-[0.15]"
      >
        <path
          className="ecg"
          pathLength="1"
          d="M0 60 H300 L320 60 L335 15 L355 105 L375 60 H700 L720 60 L735 30 L755 85 L775 60 H1200"
          fill="none"
          stroke="#17584a"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}