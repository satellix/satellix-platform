/*
 * Gumb racuna v zgornji vrstici: prijava oziroma kdo je prijavljen, stanje e-naslova in odjava.
 *
 * Vedno kaze identiteto, s katero bodo klici opomnikov dejansko poslani: v nacinu "live" racun
 * iz Keycloaka, v nacinu "demo" izbrano demo identiteto (z oznako, da ni prava prijava).
 */
import { useCallback, useId, useRef, useState } from "react";
import { BadgeCheck, CircleAlert, ExternalLink, FlaskConical, LogIn, LogOut, MailCheck, RefreshCw } from "lucide-react";
import { accountConsoleUrl } from "@/auth/config";
import { useIdentity, type Identity } from "@/auth/identity";
import { useDismiss } from "@/components/useDismiss";
import { useSettings } from "@/state/settings";
import { recheckEmail, startSignIn, startSignOut } from "./actions";

export function AccountButton() {
  const identity = useIdentity();

  // Neprijavljen uporabnik v nacinu "live": en klik vodi naravnost na Keycloakovo prijavno stran
  // (na njej je tudi povezava za registracijo).
  if (identity.mode === "live" && !identity.signedIn) {
    return (
      <button type="button" className="btn btn-primary h-10" onClick={() => void startSignIn("login")}>
        <LogIn size={15} aria-hidden />
        Sign in
      </button>
    );
  }
  return <AccountMenu identity={identity} />;
}

function AccountMenu({ identity }: { identity: Identity }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, rootRef, triggerRef);

  const demo = identity.mode === "demo";
  const label = identity.signedIn ? identity.displayName : "Signed out";
  const needsAttention = identity.signedIn && !identity.emailVerified;

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        className={`btn relative h-10 bg-space-800/80 backdrop-blur ${open ? "border-line-strong bg-space-700" : ""}`}
        aria-label={`Account: ${label}${demo ? " (demo identity)" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <Avatar identity={identity} />
        <span className="max-w-[120px] truncate max-[1100px]:sr-only">{label}</span>
        {needsAttention && (
          <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-space-900 bg-warn" aria-hidden />
        )}
      </button>

      {open && (
        <div
          id={menuId}
          role="dialog"
          aria-label="Account"
          className="glass absolute right-0 top-full z-40 mt-2 w-[300px] max-w-[calc(100vw-2rem)] animate-slide-up p-4"
        >
          {identity.signedIn ? <SignedIn identity={identity} /> : <p className="text-[13px] text-ink">Signed out</p>}
          {demo ? <DemoFooter signedIn={identity.signedIn} verified={identity.signedIn && identity.emailVerified} /> : <LiveFooter />}
        </div>
      )}
    </div>
  );
}

function Avatar({ identity }: { identity: Identity }) {
  if (identity.mode === "demo") {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-mock/15 text-mock">
        <FlaskConical size={13} aria-hidden />
      </span>
    );
  }
  const initial = identity.signedIn ? identity.displayName.trim().charAt(0).toUpperCase() : "?";
  return (
    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/20 text-[12px] font-semibold text-accent" aria-hidden>
      {initial}
    </span>
  );
}

function SignedIn({ identity }: { identity: Extract<Identity, { signedIn: true }> }) {
  return (
    <div>
      <p className="truncate text-[14px] font-semibold text-ink">{identity.displayName}</p>
      {identity.email !== null && <p className="num mt-0.5 break-all text-[12px] text-ink-dim">{identity.email}</p>}
      <p className="mt-2">
        {identity.emailVerified ? (
          <span className="chip border-ok/40 text-ok">
            <BadgeCheck size={11} aria-hidden />
            Email verified
          </span>
        ) : (
          <span className="chip border-warn/40 text-warn">
            <CircleAlert size={11} aria-hidden />
            Email not verified
          </span>
        )}
      </p>
      {!identity.emailVerified && (
        <div className="mt-2.5">
          <p className="text-[12px] text-ink-dim">Creating reminders needs a verified email address.</p>
          {identity.mode === "live" && (
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void startSignIn("verify-email")}>
                <MailCheck size={13} aria-hidden />
                Verify email
              </button>
              <button type="button" className="btn btn-sm" onClick={() => void recheckEmail()}>
                <RefreshCw size={13} aria-hidden />
                I have verified it
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LiveFooter() {
  return (
    <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-line pt-3">
      {/* Ime, e-naslov in geslo ureja Keycloak; aplikacija teh podatkov ne hrani. */}
      <a className="btn btn-ghost btn-sm" href={accountConsoleUrl()} target="_blank" rel="noreferrer">
        Manage account
        <ExternalLink size={12} aria-hidden />
      </a>
      <button type="button" className="btn btn-sm" onClick={() => void startSignOut()}>
        <LogOut size={13} aria-hidden />
        Sign out
      </button>
    </div>
  );
}

function DemoFooter({ signedIn, verified }: { signedIn: boolean; verified: boolean }) {
  const setDemoIdentity = useSettings((state) => state.setDemoIdentity);
  return (
    <div className="mt-3.5 border-t border-line pt-3">
      <p className="text-[11px] text-ink-faint">
        The reminder API is in Demo, so this identity is simulated. Change it here or in Demo controls; switch the
        reminder API to Live to sign in with Keycloak.
      </p>
      {(!signedIn || !verified) && (
        <button type="button" className="btn btn-sm mt-2" onClick={() => setDemoIdentity("verified")}>
          Use the verified demo identity
        </button>
      )}
    </div>
  );
}
