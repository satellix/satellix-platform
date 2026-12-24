/*
 * Znacka s statusno kodo zadnjega odgovora za eno sekcijo plosce.
 *
 * Vsaka sekcija (podrobnosti, sled, preleti) ima svojo znacko, ker so klici neodvisni:
 * podrobnosti lahko vrnejo 200, preleti pa hkrati 503 (npr. brez kljuca za N2YO).
 */
import { Loader2 } from "lucide-react";
import type { ApiError, ApiResult } from "@/api/problem";
import { ResponseBadge, StatusBadge } from "@/features/status/StatusBadge";

interface QueryBadgeProps {
  data: ApiResult<unknown> | undefined;
  error: ApiError | null;
  isFetching: boolean;
}

export function QueryBadge({ data, error, isFetching }: QueryBadgeProps) {
  if (isFetching) {
    return (
      <span className="chip h-[22px]" aria-label="Request in progress">
        <Loader2 size={11} className="animate-spin" aria-hidden />
        <span>Loading</span>
      </span>
    );
  }
  // Napaka ima prednost: po neuspesnem ponovnem klicu React Query obdrzi stare podatke,
  // prikazati pa moramo zadnjo kodo, ki jo je vrnil streznik.
  if (error !== null) {
    return <StatusBadge status={error.status} durationMs={error.meta.durationMs} source={error.meta.source} compact />;
  }
  if (data !== undefined) {
    return <ResponseBadge meta={data.meta} compact />;
  }
  return null;
}
