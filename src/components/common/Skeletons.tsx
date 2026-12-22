export function HeroSkeleton() {
  return (
    <div className="relative w-full h-[68vh] min-h-[460px] max-h-[720px] bg-[#11111A] animate-pulse overflow-hidden">
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-10 flex flex-col justify-end pb-14">
        <div className="h-4 w-32 rounded bg-white/10 mb-4" />
        <div className="h-12 w-[min(420px,80%)] rounded bg-white/10 mb-4" />
        <div className="h-4 w-[min(520px,90%)] rounded bg-white/10 mb-2" />
        <div className="h-4 w-[min(360px,65%)] rounded bg-white/10 mb-6" />
        <div className="flex gap-3">
          <div className="h-11 w-36 rounded-lg bg-white/10" />
          <div className="h-11 w-36 rounded-lg bg-white/10" />
        </div>
      </div>
    </div>
  );
}

export function CardRowSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-5">
      <div className="h-6 w-48 rounded bg-white/10 mb-4 animate-pulse" />
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="animate-pulse">
            <div className="aspect-[2/3] w-full rounded-xl bg-[#141422]" />
            <div className="h-3.5 w-3/4 rounded bg-white/10 mt-2.5" />
            <div className="h-3 w-1/2 rounded bg-white/[0.06] mt-1.5" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="animate-pulse">
          <div className="aspect-[2/3] w-full rounded-xl bg-[#141422]" />
          <div className="h-3.5 w-3/4 rounded bg-white/10 mt-2.5" />
          <div className="h-3 w-1/2 rounded bg-white/[0.06] mt-1.5" />
        </div>
      ))}
    </div>
  );
}
