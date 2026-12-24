/*
 * Pomoc za teste plosce, preletov in opomnikov. setup.ts ne ponastavi stanja vmesnika (useUi),
 * zato to naredimo tukaj, sicer bi npr. sirina "123" iz enega testa ostala v naslednjem.
 */
import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/api/queryClient";
import { DEFAULT_OBSERVER, useUi } from "@/state/ui";

export function resetUi(selectedNoradId: string | null = null): void {
  useUi.setState({
    selectedNoradId,
    selectedName: null,
    observer: DEFAULT_OBSERVER,
    pickMode: false,
    remindersOpen: false,
    reminderDraft: null,
    flyRequest: null,
  });
}

export function renderWithQuery(ui: ReactElement) {
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}
