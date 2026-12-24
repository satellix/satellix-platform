/*
 * Kratka obvestila o izidu dejanj (npr. "Reminder created · 201"). Vsako obvestilo lahko
 * nosi statusno kodo, da je vidna tudi takrat, ko se okno z obrazcem zapre.
 */
import { create } from "zustand";
import type { ApiError, ResponseMeta } from "@/api/problem";

export interface Toast {
  id: number;
  title: string;
  description?: string;
  /** Podatki o odgovoru, iz katerih se izrise znacka s statusno kodo. */
  meta?: ResponseMeta;
}

interface ToastState {
  toasts: Toast[];
  push: (toast: Omit<Toast, "id">) => number;
  dismiss: (id: number) => void;
}

let nextToastId = 1;
const MAX_VISIBLE = 4;

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (toast) => {
    const id = nextToastId++;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }].slice(-MAX_VISIBLE) }));
    return id;
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}));

/** Obvestilo o uspesnem klicu. */
export function toastSuccess(title: string, meta: ResponseMeta, description?: string): void {
  useToasts.getState().push({ title, description, meta });
}

/** Obvestilo o neuspesnem klicu; opis je sporocilo streznika, ce obstaja. */
export function toastError(title: string, error: ApiError): void {
  useToasts.getState().push({ title, description: error.detail ?? error.title, meta: error.meta });
}

/** Obvestilo brez klica API-ja (npr. brskalnik ni dovolil dostopa do lokacije). */
export function toastInfo(title: string, description?: string): void {
  useToasts.getState().push({ title, description });
}
