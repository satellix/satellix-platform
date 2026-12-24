/*
 * Modalno okno, ki ga uporabljata dialog "Create reminder" in predal "My reminders".
 *
 * Zakaj ne <dialog>: jsdom, v katerem tecejo testi, metode HTMLDialogElement.showModal nima
 * (preverjeno z jsdom 31), zato je okno navaden element z role="dialog" in aria-modal ter
 * majhno pastjo za fokus (focus trap).
 *
 * Zakaj portal: stranska plosca ima backdrop-filter, ta pa postane izhodisce za "fixed"
 * elemente v njej. Brez portala bi bilo okno ujeto v plosco namesto cez cel zaslon.
 */
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface ModalProps {
  /** id naslova okna; bralnik zaslona ga prebere kot ime okna. */
  labelledBy: string;
  onClose: () => void;
  /** "center" = dialog na sredini, "drawer" = predal ob desnem robu. */
  variant?: "center" | "drawer";
  /** Element, ki dobi fokus ob odprtju; privzeto prvi gumb ali polje. */
  initialFocus?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
}

export function Modal({ labelledBy, onClose, variant = "center", initialFocus, className = "", children }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  // onClose shranimo v ref, da se poslusalec ne registrira znova ob vsakem izrisu starsa.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Fokus ob odprtju in vrnitev fokusa na sprozilni gumb ob zaprtju.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const target = initialFocus?.current ?? panelRef.current?.querySelector<HTMLElement>(FOCUSABLE) ?? panelRef.current;
    target?.focus();
    return () => {
      if (previous !== null && previous.isConnected) {
        previous.focus();
      }
    };
    // Samo ob odprtju; initialFocus je ref in se ne spreminja.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Faza zajemanja (capture) na window: Escape obdelamo prej kot ostali poslusalci
    // (zapiranje stranske plosce, izhod iz izbire na globusu) in ga tam ustavimo, da ena
    // tipka zapre samo zgornje okno.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key === "Tab") {
        trapFocus(event, panelRef.current);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  const placement =
    variant === "drawer"
      ? "fixed inset-y-4 right-4 w-[min(460px,calc(100vw-2rem))] animate-slide-in-right"
      : "fixed left-1/2 top-1/2 w-[min(440px,calc(100vw-2rem))] max-h-[calc(100vh-2rem)] -translate-x-1/2 -translate-y-1/2 animate-slide-up";

  return createPortal(
    <div className="fixed inset-0 z-40">
      {/* Klik na zatemnjeno ozadje zapre okno, kot je navada pri modalnih oknih. */}
      <div className="absolute inset-0 animate-fade-in bg-space-950/60 backdrop-blur-[2px]" onClick={() => onCloseRef.current()} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`glass flex flex-col overflow-hidden outline-none ${placement} ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Tab in Shift+Tab krozita znotraj okna, da fokus ne pobegne v vsebino pod njim. */
function trapFocus(event: KeyboardEvent, container: HTMLElement | null): void {
  if (container === null) {
    return;
  }
  const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (first === undefined || last === undefined) {
    event.preventDefault();
    container.focus();
    return;
  }
  const active = document.activeElement;
  if (event.shiftKey && (active === first || !container.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !container.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}
