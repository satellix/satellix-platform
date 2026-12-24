/*
 * Predal "My reminders" (docs/notification-service.md, poglavje 2.2): Upcoming (scope=active)
 * in History (scope=history), stevec "n / 5 active" in preklic opomnika v stanju SCHEDULED.
 *
 * Seznam se nalozi samo, ko je predal odprt. Opomniki pripadajo prijavljenemu uporabniku:
 * brez prijave ob vklopljenem preverjanju pokazemo poziv k prijavi in zahtevka ne posljemo,
 * ob izklopljenem pa zahtevek odide in storitev vrne 401, ki ga pokazemo s kodo.
 */
import { useId, useState } from "react";
import { BellOff, History, X } from "lucide-react";
import { useCancelReminder, useReminders, type Reminder, type ReminderScope } from "@/api/queries";
import { missingForReading, useIdentity } from "@/auth/identity";
import { AuthErrorActions, SignInPrompt } from "@/features/account/AuthPrompts";
import { Segmented } from "@/components/controls";
import { Pagination } from "@/components/Pagination";
import { formatShortDate } from "@/lib/format";
import { LIMITS } from "@/lib/validation";
import { useSettings } from "@/state/settings";
import { useUi } from "@/state/ui";
import { ProblemCard } from "@/features/status/ProblemCard";
import { ResponseBadge, StatusBadge } from "@/features/status/StatusBadge";
import { toastError, toastSuccess } from "@/features/status/toasts";
import { Modal } from "./Modal";
import { ReminderRow } from "./ReminderRow";

const TITLE_ID = "my-reminders-title";

const PAGE_SIZE_OPTIONS = [
  { value: "5", label: "5" },
  { value: "10", label: "10" },
] as const;
type PageSize = (typeof PAGE_SIZE_OPTIONS)[number]["value"];

const TABS: readonly { scope: ReminderScope; label: string }[] = [
  { scope: "active", label: "Upcoming" },
  { scope: "history", label: "History" },
];

export function MyReminders() {
  const open = useUi((state) => state.remindersOpen);
  const setOpen = useUi((state) => state.setRemindersOpen);
  if (!open) {
    return null;
  }
  return <RemindersDrawer onClose={() => setOpen(false)} />;
}

function RemindersDrawer({ onClose }: { onClose: () => void }) {
  const [scope, setScope] = useState<ReminderScope>("active");
  const [pageSize, setPageSize] = useState<PageSize>("5");
  const limit = Number(pageSize);
  const tabsId = useId();
  const clientChecks = useSettings((state) => state.clientChecks);
  const identity = useIdentity();
  const signInFirst = clientChecks && missingForReading(identity) !== null;

  return (
    <Modal variant="drawer" labelledBy={TITLE_ID} onClose={onClose}>
      <header className="flex items-start gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id={TITLE_ID} className="font-display text-[18px] font-semibold tracking-tight">
              My reminders
            </h2>
            {!signInFirst && <ActiveCount limit={limit} />}
          </div>
          <p className="mt-0.5 text-[12px] text-ink-dim">Email reminders before visible passes.</p>
        </div>
        <button type="button" className="btn btn-ghost btn-icon -mr-2 -mt-1" onClick={onClose} aria-label="Close my reminders">
          <X size={17} aria-hidden />
        </button>
      </header>

      {signInFirst ? (
        <div className="px-5 py-4">
          <SignInPrompt purpose="list" />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 px-5 pt-3">
            <div role="tablist" aria-label="Reminder lists" className="inline-flex rounded-[10px] border border-line bg-space-950/60 p-[3px]">
              {TABS.map((tab) => {
                const selected = tab.scope === scope;
                return (
                  <button
                    key={tab.scope}
                    type="button"
                    role="tab"
                    id={`${tabsId}-${tab.scope}`}
                    aria-selected={selected}
                    aria-controls={`${tabsId}-panel`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setScope(tab.scope)}
                    onKeyDown={(event) => {
                      // Puscici premikata med zavihkoma, kot predvideva vzorec WAI-ARIA za zavihke.
                      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                        const next = scope === "active" ? "history" : "active";
                        setScope(next);
                        document.getElementById(`${tabsId}-${next}`)?.focus();
                      }
                    }}
                    className={`h-7 cursor-pointer rounded-[7px] px-3.5 text-[12px] font-medium transition-colors ${
                      selected ? "bg-space-600 text-ink shadow-sm" : "text-ink-dim hover:text-ink"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-ink-faint">
              <span aria-hidden>Per page</span>
              <Segmented value={pageSize} onChange={setPageSize} options={PAGE_SIZE_OPTIONS} label="Reminders per page" size="sm" />
            </div>
          </div>

          <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${scope}`} className="flex min-h-0 flex-1 flex-col">
            {/* key: nov seznam ob menjavi zavihka ali velikosti strani, da se ne pokaze stran drugega
                zavihka (keepPreviousData) in da se odmik (offset) vrne na zacetek. */}
            <ReminderList key={`${scope}-${limit}`} scope={scope} limit={limit} onClose={onClose} />
          </div>
        </>
      )}
    </Modal>
  );
}

/**
 * "n / 5 active" iz totalItems aktivnega seznama. Klic ima isti kljuc kot prva stran zavihka
 * Upcoming, zato React Query na tem zavihku ne poslje drugega zahtevka.
 */
function ActiveCount({ limit }: { limit: number }) {
  const query = useReminders("active", 0, limit, true);
  if (query.data === undefined || query.error !== null || query.isPlaceholderData) {
    return null;
  }
  const count = query.data.data.totalItems;
  const full = count >= LIMITS.maxActiveReminders;
  return (
    <span
      className={`num text-[12px] font-medium ${full ? "text-warn" : "text-ink-dim"}`}
      title={full ? "You have reached the limit. Cancel one to add another." : "Scheduled and processing reminders"}
    >
      {count} / {LIMITS.maxActiveReminders} active
    </span>
  );
}

interface ReminderListProps {
  scope: ReminderScope;
  limit: number;
  onClose: () => void;
}

function ReminderList({ scope, limit, onClose }: ReminderListProps) {
  const [offset, setOffset] = useState(0);
  const query = useReminders(scope, offset, limit, true);
  const cancel = useCancelReminder();
  const select = useUi((state) => state.select);

  const onSelectSatellite = (reminder: Reminder) => {
    select(String(reminder.noradId), reminder.satelliteName);
    onClose();
  };

  const onCancel = (reminder: Reminder) => {
    cancel.mutate(reminder.id, {
      onSuccess: (result) =>
        toastSuccess(
          "Reminder cancelled",
          result.meta,
          `${reminder.satelliteName} · ${formatShortDate(reminder.passStartTime)}. It is now in History.`,
        ),
      onError: (error) => toastError("Could not cancel the reminder", error),
    });
  };

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-3">
        <p className="section-title">{scope === "active" ? "Scheduled and processing" : "Finished reminders"}</p>
        {query.isFetching ? (
          <span className="chip h-[22px]">Loading</span>
        ) : query.error !== null ? (
          <StatusBadge status={query.error.status} durationMs={query.error.meta.durationMs} source={query.error.meta.source} compact />
        ) : query.data !== undefined ? (
          <ResponseBadge meta={query.data.meta} compact />
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4" aria-busy={query.isFetching}>
        <ListBody
          query={query}
          scope={scope}
          onSelectSatellite={onSelectSatellite}
          onCancel={onCancel}
          cancellingId={cancel.isPending ? (cancel.variables ?? null) : null}
          onFirstPage={() => setOffset(0)}
        />
      </div>

      {query.error === null && query.data !== undefined && (
        <div className="border-t border-line px-5 py-3">
          <Pagination
            offset={query.data.data.offset}
            limit={query.data.data.limit}
            totalItems={query.data.data.totalItems}
            itemsOnPage={query.data.data.items.length}
            hasNext={query.data.data.hasNext}
            nextOffset={query.data.data.nextOffset}
            onOffsetChange={setOffset}
            disabled={query.isFetching}
            noun="reminders"
          />
        </div>
      )}
    </>
  );
}

interface ListBodyProps {
  query: ReturnType<typeof useReminders>;
  scope: ReminderScope;
  onSelectSatellite: (reminder: Reminder) => void;
  onCancel: (reminder: Reminder) => void;
  cancellingId: string | null;
  onFirstPage: () => void;
}

function ListBody({ query, scope, onSelectSatellite, onCancel, cancellingId, onFirstPage }: ListBodyProps) {
  // Napaka pred podatki: po neuspesnem ponovnem klicu React Query obdrzi stare podatke.
  if (query.error !== null) {
    return (
      <ProblemCard
        error={query.error}
        heading={scope === "active" ? "Could not load your reminders" : "Could not load your reminder history"}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
        actions={<AuthErrorActions error={query.error} />}
      />
    );
  }
  if (query.data === undefined) {
    return (
      <div className="space-y-2" aria-label="Loading reminders">
        {[0, 1, 2].map((index) => (
          <div key={index} className="skeleton h-[104px] w-full rounded-xl" />
        ))}
      </div>
    );
  }

  const page = query.data.data;
  if (page.items.length === 0) {
    if (page.offset > 0) {
      return (
        <div className="py-6 text-center text-[13px] text-ink-dim">
          This page is empty now.{" "}
          <button type="button" className="text-accent underline" onClick={onFirstPage}>
            Go to the first page
          </button>
        </div>
      );
    }
    return <EmptyState scope={scope} />;
  }

  return (
    <ul className={`space-y-2 transition-opacity ${query.isPlaceholderData ? "opacity-60" : ""}`} aria-label={scope === "active" ? "Upcoming reminders" : "Reminder history"}>
      {page.items.map((reminder) => (
        <ReminderRow
          key={reminder.id}
          reminder={reminder}
          onSelectSatellite={onSelectSatellite}
          onCancel={onCancel}
          cancelling={cancellingId === reminder.id}
        />
      ))}
    </ul>
  );
}

function EmptyState({ scope }: { scope: ReminderScope }) {
  const Icon = scope === "active" ? BellOff : History;
  return (
    <div className="flex flex-col items-center px-4 py-8 text-center">
      <Icon size={24} className="text-ink-faint" aria-hidden />
      <p className="mt-2 text-[13px] font-medium text-ink">
        {scope === "active" ? "No upcoming reminders" : "No past reminders yet"}
      </p>
      <p className="mt-1 max-w-[300px] text-[12px] text-ink-dim">
        {scope === "active"
          ? "Open a satellite, find its visible passes and press Remind me on the one you want to see."
          : "Sent, cancelled, expired and failed reminders appear here."}
      </p>
    </div>
  );
}
