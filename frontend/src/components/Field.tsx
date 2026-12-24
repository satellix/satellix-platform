/*
 * Vnosno polje z oznako in sporocilom ter pravilo, kako se prikazujejo napake.
 *
 * Preverjanje na odjemalcu je mogoce izklopiti (Demo controls). Od tega je odvisno, ali
 * neveljavna vrednost blokira dejanje ("error") ali se samo oznaci in vseeno poslje ("warn").
 */
import type { ReactNode } from "react";
import { AlertTriangle, CircleAlert } from "lucide-react";

export type FieldState = "error" | "warn" | undefined;

export interface FieldFeedback {
  state: FieldState;
  message: string | null;
  /** true, ce mora biti dejanje (gumb) zaradi tega polja onemogoceno. */
  blocks: boolean;
}

/**
 * Zdruzi napako odjemalca in napako streznika za eno polje.
 *  - napaka streznika (iz Problem.errors) ima prednost in je vedno rdeca,
 *  - napaka odjemalca blokira samo, ce je preverjanje vklopljeno; sicer je le opozorilo.
 */
export function fieldFeedback(
  clientChecks: boolean,
  clientError: string | null,
  serverError: string | null = null,
): FieldFeedback {
  if (serverError !== null) {
    return { state: "error", message: `Server: ${serverError}`, blocks: false };
  }
  if (clientError !== null) {
    return clientChecks
      ? { state: "error", message: clientError, blocks: true }
      : { state: "warn", message: `Sent as-is. ${clientError}`, blocks: false };
  }
  return { state: undefined, message: null, blocks: false };
}

interface FieldProps {
  label: string;
  /** id vnosnega polja, da klik na oznako postavi fokus vanj. */
  htmlFor: string;
  feedback?: FieldFeedback;
  /** Pomoc pod poljem, kadar ni napake (npr. dovoljeno obmocje). */
  hint?: string;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, feedback, hint, className = "", children }: FieldProps) {
  const message = feedback?.message ?? null;
  return (
    <div className={className}>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {message !== null ? (
        <p
          id={`${htmlFor}-message`}
          className={`mt-1 flex items-start gap-1 text-[11px] ${
            feedback?.state === "warn" ? "text-warn" : "text-err"
          }`}
        >
          {feedback?.state === "warn" ? (
            <AlertTriangle size={12} className="mt-px shrink-0" aria-hidden />
          ) : (
            <CircleAlert size={12} className="mt-px shrink-0" aria-hidden />
          )}
          <span>{message}</span>
        </p>
      ) : (
        hint !== undefined && <p className="mt-1 text-[11px] text-ink-faint">{hint}</p>
      )}
    </div>
  );
}
