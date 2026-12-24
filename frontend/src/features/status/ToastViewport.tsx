import { useEffect } from "react";
import { X } from "lucide-react";
import { ResponseBadge } from "./StatusBadge";
import { useToasts, type Toast } from "./toasts";

/** Po koliko casu obvestilo izgine samo. Napake ostanejo dlje, da jih je mogoce prebrati. */
const SUCCESS_MS = 4500;
const ERROR_MS = 8000;

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = useToasts((state) => state.dismiss);
  const isError = toast.meta !== undefined && (toast.meta.status === null || toast.meta.status >= 400);

  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(toast.id), isError ? ERROR_MS : SUCCESS_MS);
    return () => window.clearTimeout(timer);
  }, [dismiss, isError, toast.id]);

  return (
    <div
      // Napake bralnik zaslona prebere takoj, uspehe pa, ko konca trenutno branje.
      role={isError ? "alert" : "status"}
      className="glass pointer-events-auto flex w-[340px] animate-slide-up items-start gap-3 p-3"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13px] font-semibold text-ink">{toast.title}</p>
          {toast.meta !== undefined && <ResponseBadge meta={toast.meta} compact />}
        </div>
        {toast.description !== undefined && (
          <p className="mt-1 break-words text-[12px] text-ink-dim">{toast.description}</p>
        )}
      </div>
      <button
        type="button"
        className="btn btn-ghost btn-sm btn-icon -mr-1 -mt-1 shrink-0"
        onClick={() => dismiss(toast.id)}
        aria-label="Dismiss notification"
      >
        <X size={14} aria-hidden />
      </button>
    </div>
  );
}

export function ToastViewport() {
  const toasts = useToasts((state) => state.toasts);
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
