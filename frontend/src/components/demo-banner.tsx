import { AlertTriangle } from "lucide-react";

import { DEMO_BANNER } from "@/lib/demo";

/** Site-wide demonstration notice. Rendered only when NEXT_PUBLIC_DEMO_MODE=true. */
export function DemoBanner() {
  return (
    <div className="border-b border-warning/40 bg-warning/10">
      <div className="mx-auto flex max-w-6xl items-start gap-2 px-4 py-2 sm:px-6">
        <AlertTriangle size={15} className="mt-0.5 shrink-0 text-warning" aria-hidden />
        <p className="text-[12px] font-medium leading-snug text-ink">{DEMO_BANNER}</p>
      </div>
    </div>
  );
}
