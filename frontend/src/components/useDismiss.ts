/*
 * Zapiranje pojavnega okna s tipko Escape ali s klikom izven njega.
 */
import { useEffect, type RefObject } from "react";

export function useDismiss(
  open: boolean,
  close: () => void,
  /** Element, ki vsebuje gumb in okno; klik znotraj njega okna ne zapre. */
  rootRef: RefObject<HTMLElement | null>,
  /** Gumb, ki okno odpira; po Escape dobi fokus nazaj. */
  triggerRef: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        close();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // preventDefault oznaci tipko kot porabljeno, da Escape zapre samo to okno in ne se
        // stranske plosce satelita (njen poslusalec preveri defaultPrevented).
        event.preventDefault();
        close();
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close, rootRef, triggerRef]);
}
