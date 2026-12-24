/*
 * Pozivi k prijavi in potrditvi e-naslova, ki jih uporabljata dialog "Create reminder" in
 * predal "My reminders".
 *
 * Kdaj se pokazejo, doloca stikalo "client-side checks":
 *  - vklopljeno: aplikacija ve, da bi storitev zahtevek zavrnila (401 brez prijave, 403 brez
 *    potrjenega e-naslova), zato ga ne poslje in uporabnika usmeri k prijavi (SignInPrompt,
 *    VerifyEmailNotice);
 *  - izklopljeno: zahtevek odide nespremenjen, da je prava statusna koda vidna. Ob njej
 *    ponudimo isti dejanji (AuthErrorActions).
 */
import type { ReactNode } from "react";
import { LogIn, MailCheck, RefreshCw, ShieldCheck, UserPlus } from "lucide-react";
import type { ApiError } from "@/api/problem";
import { useIdentity, type Identity } from "@/auth/identity";
import { useSettings } from "@/state/settings";
import { recheckEmail, startSignIn } from "./actions";

/** V demo nacinu prijave ni; "prijava" pomeni preklop demo identitete na potrjenega uporabnika. */
function UseVerifiedDemoIdentity() {
  const setDemoIdentity = useSettings((state) => state.setDemoIdentity);
  return (
    <button type="button" className="btn btn-primary btn-sm" onClick={() => setDemoIdentity("verified")}>
      <ShieldCheck size={13} aria-hidden />
      Use the verified demo identity
    </button>
  );
}

function SignInButtons({ identity, again = false }: { identity: Identity; again?: boolean }) {
  if (identity.mode === "demo") {
    return <UseVerifiedDemoIdentity />;
  }
  return (
    <>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => void startSignIn("login")}>
        <LogIn size={13} aria-hidden />
        {again ? "Sign in again" : "Sign in"}
      </button>
      {!again && (
        <button type="button" className="btn btn-sm" onClick={() => void startSignIn("register")}>
          <UserPlus size={13} aria-hidden />
          Create account
        </button>
      )}
    </>
  );
}

function VerifyButtons({ identity }: { identity: Identity }) {
  if (identity.mode === "demo") {
    return <UseVerifiedDemoIdentity />;
  }
  return (
    <>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => void startSignIn("verify-email")}>
        <MailCheck size={13} aria-hidden />
        Verify email
      </button>
      {/* Potrditev v drugem zavihku zetona v tem zavihku ne spremeni; ta gumb zahteva novega. */}
      <button type="button" className="btn btn-sm" onClick={() => void recheckEmail()}>
        <RefreshCw size={13} aria-hidden />
        I have verified it
      </button>
    </>
  );
}

function PromptBox({ title, children, actions, note }: { title: string; children: ReactNode; actions: ReactNode; note: string }) {
  return (
    <div className="rounded-xl border border-accent/30 bg-accent/[0.06] p-3.5">
      <p className="text-[13px] font-semibold text-ink">{title}</p>
      <p className="mt-1 text-[12px] text-ink-dim">{children}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>
      <p className="mt-3 text-[11px] text-ink-faint">{note}</p>
    </div>
  );
}

/** Poziv k prijavi namesto zahtevka, ki bi koncal s 401. */
export function SignInPrompt({ purpose }: { purpose: "create" | "list" }) {
  const identity = useIdentity();
  const demo = identity.mode === "demo";
  return (
    <PromptBox
      title={purpose === "create" ? "Sign in to create this reminder" : "Sign in to see your reminders"}
      actions={<SignInButtons identity={identity} />}
      note="Client-side checks are on, so no request was sent. Turn them off in Demo controls to send it anyway and see the 401."
    >
      {demo
        ? "The demo identity is signed out."
        : purpose === "create"
          ? "Reminders are emailed to the verified address of your Satellix account. This pass will be waiting for you when you come back."
          : "Reminders belong to your Satellix account."}
    </PromptBox>
  );
}

/** Opozorilo v dialogu, kadar je uporabnik prijavljen, a e-naslova se ni potrdil (sicer 403). */
export function VerifyEmailNotice() {
  const identity = useIdentity();
  const email = identity.signedIn ? identity.email : null;
  return (
    <PromptBox
      title="Verify your email address first"
      actions={<VerifyButtons identity={identity} />}
      note="Client-side checks are on, so the reminder cannot be created yet. Turn them off in Demo controls to send it anyway and see the 403."
    >
      {identity.mode === "demo"
        ? "The demo identity has an unverified email address."
        : `Reminders are only sent to a verified address. Keycloak will email a confirmation link${email !== null ? ` to ${email}` : ""}.`}
    </PromptBox>
  );
}

/**
 * Dejanja ob napaki 401 ali 403 iz Notification API: kaj lahko uporabnik naredi, da klic uspe.
 * Za druge napake ne izrise nicesar.
 */
export function AuthErrorActions({ error }: { error: ApiError }) {
  const identity = useIdentity();
  if (error.meta.api !== "notification" || error.kind === "proxy" || error.kind === "network") {
    return null;
  }

  if (error.status === 401) {
    if (!identity.signedIn) {
      return (
        <Actions text="You are not signed in.">
          <SignInButtons identity={identity} />
        </Actions>
      );
    }
    // Prijavljen uporabnik in vseeno 401: storitev zetona ni sprejela (potekel, preklican ali
    // izdajatelj/obcinstvo se ne ujemata z nastavitvijo quarkus.oidc).
    return (
      <Actions text="You are signed in, but the service did not accept your access token. If signing in again does not help, its issuer or audience does not match the service's OIDC settings (restart the service if they changed).">
        <SignInButtons identity={identity} again />
      </Actions>
    );
  }

  if (error.status === 403 && identity.signedIn && !identity.emailVerified) {
    return (
      <Actions text="Your email address is not verified.">
        <VerifyButtons identity={identity} />
      </Actions>
    );
  }
  return null;
}

function Actions({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="mt-2.5">
      <p className="text-[12px] text-ink-dim">{text}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
