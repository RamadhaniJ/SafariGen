import BrandMark from "./BrandMark";

export default function GlobalLoader() {
  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-between bg-[#25291E] text-[#F4F6EC] p-8 select-none transition-all duration-500 overflow-hidden">
      <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] bg-[#50583A]/20 rounded-full blur-[130px] animate-pulse" />
      <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[280px] h-[280px] bg-[#C9D49A]/15 rounded-full blur-[100px] animate-pulse [animation-delay:300ms]" />

      <div className="w-full max-w-xs h-8" />

      <div className="relative z-10 flex flex-col items-center text-center space-y-8">

        <div className="relative flex items-center justify-center">
          <div className="absolute w-24 h-24 rounded-3xl bg-gradient-to-tr from-[#50583A] via-[#C9D49A] to-[#50583A] animate-spin blur-[6px] opacity-70" />


          <div className="absolute w-20 h-20 rounded-3xl bg-[#50583A]/25 blur-xl" />

          <div className="relative w-20 h-20 rounded-3xl bg-[#343A2A] border border-[#DDE2CC]/15 flex items-center justify-center shadow-2xl shadow-[#50583A]/30 backdrop-blur-sm">
            <BrandMark className="w-14 h-14" />
          </div>
        </div>
      </div>

      <div className="relative z-10 flex items-center gap-2 text-[11px] text-[#F4F6EC]/50 font-medium tracking-wider uppercase">
      </div>
    </div>
  );
}