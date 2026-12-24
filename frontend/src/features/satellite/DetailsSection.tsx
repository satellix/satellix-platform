/*
 * Podrobnosti satelita iz GET /satellites/{noradId}.
 * Katalog lahko za posamezno polje vrne null; to pokazemo kot "Unknown", ne kot prazno celico.
 */
import type { ReactNode } from "react";
import { Info } from "lucide-react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { SatelliteDetail } from "@/api/queries";
import type { ApiError, ApiResult } from "@/api/problem";
import { orUnknown } from "@/lib/format";
import { ProblemCard } from "@/features/status/ProblemCard";
import { PanelSection } from "./PanelSection";
import { QueryBadge } from "./QueryBadge";

interface DetailsSectionProps {
  query: UseQueryResult<ApiResult<SatelliteDetail>, ApiError>;
}

export function DetailsSection({ query }: DetailsSectionProps) {
  return (
    <PanelSection
      id="sat-details"
      title="Catalog details"
      icon={Info}
      badge={<QueryBadge data={query.data} error={query.error} isFetching={query.isFetching} />}
    >
      <DetailsBody query={query} />
    </PanelSection>
  );
}

function DetailsBody({ query }: DetailsSectionProps) {
  // Napako preverimo pred podatki, ker neuspesen ponovni klic obdrzi stare podatke.
  if (query.error !== null) {
    return (
      <ProblemCard
        error={query.error}
        heading={headingFor(query.error)}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }
  if (query.data === undefined) {
    return <DetailsSkeleton />;
  }

  const detail = query.data.data;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
      <Item label="NORAD ID" mono>
        {detail.noradId}
      </Item>
      <Item label="Intl. designator" mono>
        {orUnknown(detail.internationalDesignator)}
      </Item>
      <Item label="Catalog owner" hint="Owner as listed in the satellite catalog (SATCAT); not necessarily the operator.">
        {orUnknown(detail.owner)}
      </Item>
      <Item label="Launch date">{detail.launchDate === null ? "Unknown" : formatLaunchDate(detail.launchDate)}</Item>
      <Item label="Orbital period">
        {detail.orbitalPeriodMinutes === null ? (
          "Unknown"
        ) : (
          <>
            <span className="num">{detail.orbitalPeriodMinutes.toFixed(1)}</span> min
          </>
        )}
      </Item>
      <Item label="Orbits per day">
        {detail.orbitalPeriodMinutes === null || detail.orbitalPeriodMinutes <= 0 ? (
          "Unknown"
        ) : (
          <span className="num">{(1440 / detail.orbitalPeriodMinutes).toFixed(1)}</span>
        )}
      </Item>
    </dl>
  );
}

/*
 * Datum izstrelitve je samo datum (npr. "1998-11-20"). JavaScript ga razbere kot polnoc v UTC,
 * zato ga izpisemo v UTC; v lokalnem casu bi zahodno od Greenwicha pokazal prejsnji dan.
 */
const launchDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatLaunchDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : launchDateFormat.format(date);
}

/** Naslov napake pove, kaj se je zgodilo s tem satelitom, ne samo kodo. */
function headingFor(error: ApiError): string {
  if (error.status === 404) {
    return "This satellite is not in the catalog";
  }
  if (error.status === 400) {
    return "That is not a valid NORAD ID";
  }
  return "Could not load satellite details";
}

function Item({ label, hint, mono = false, children }: { label: string; hint?: string; mono?: boolean; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-[11px] text-ink-faint">
        {label}
        {hint !== undefined && (
          <span title={hint} aria-label={hint} className="cursor-help text-ink-faint">
            <Info size={11} aria-hidden />
          </span>
        )}
      </dt>
      <dd className={`mt-0.5 truncate text-[13px] text-ink ${mono ? "num" : ""}`}>{children}</dd>
    </div>
  );
}

function DetailsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-3" aria-busy="true" aria-label="Loading satellite details">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index}>
          <div className="skeleton h-3 w-16" />
          <div className="skeleton mt-1.5 h-4 w-24" />
        </div>
      ))}
    </div>
  );
}
