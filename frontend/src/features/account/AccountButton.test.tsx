import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { refreshSession, signIn, signOut } from "@/auth/session";
import { useAuth, type AuthUser } from "@/state/auth";
import { useSettings } from "@/state/settings";
import { useToasts } from "@/features/status/toasts";
import { AccountButton } from "./AccountButton";

// Prijava in odjava bi brskalnik preusmerili na Keycloak; preverimo samo, da sta bili zahtevani.
vi.mock("@/auth/session", () => ({
  signIn: vi.fn(() => Promise.resolve()),
  signOut: vi.fn(() => Promise.resolve()),
  refreshSession: vi.fn(() => Promise.resolve(true)),
  currentAccessToken: vi.fn(() => Promise.resolve(null)),
}));

const ana: AuthUser = { subject: "user-1", email: "ana@example.org", emailVerified: true, displayName: "Ana Novak" };

function live(user: AuthUser | null) {
  useSettings.setState({ notificationSource: "live" });
  useAuth.setState({ user });
}

describe("AccountButton", () => {
  it("offers Sign in when signed out and leaves for Keycloak with the current address saved", async () => {
    const user = userEvent.setup();
    live(null);
    window.history.replaceState(null, "", "/?name=iss&sat=25544");
    render(<AccountButton />);

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(signIn).toHaveBeenCalledWith("login", {
      search: "?name=iss&sat=25544",
      remindersOpen: false,
      reminderDraft: null,
    });
  });

  it("says so when Keycloak cannot be reached", async () => {
    const user = userEvent.setup();
    live(null);
    vi.mocked(signIn).mockRejectedValueOnce(new Error("Failed to fetch"));
    render(<AccountButton />);

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(useToasts.getState().toasts[0]?.title).toBe("Sign-in is not reachable");
  });

  it("shows who is signed in and signs out", async () => {
    const user = userEvent.setup();
    live(ana);
    render(<AccountButton />);

    await user.click(screen.getByRole("button", { name: "Account: Ana Novak" }));
    const menu = screen.getByRole("dialog", { name: "Account" });
    expect(within(menu).getByText("ana@example.org")).toBeInTheDocument();
    expect(within(menu).getByText("Email verified")).toBeInTheDocument();
    expect(within(menu).queryByRole("button", { name: "Verify email" })).not.toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: /Manage account/ })).toHaveAttribute(
      "href",
      "http://localhost:8082/realms/satellix/account/",
    );

    await user.click(within(menu).getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("lets a user with an unverified email start verification or re-check it", async () => {
    const user = userEvent.setup();
    live({ ...ana, emailVerified: false });
    render(<AccountButton />);

    await user.click(screen.getByRole("button", { name: "Account: Ana Novak" }));
    const menu = screen.getByRole("dialog", { name: "Account" });
    expect(within(menu).getByText("Email not verified")).toBeInTheDocument();

    await user.click(within(menu).getByRole("button", { name: "Verify email" }));
    expect(signIn).toHaveBeenLastCalledWith("verify-email", expect.anything());

    await user.click(within(menu).getByRole("button", { name: "I have verified it" }));
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(useToasts.getState().toasts.at(-1)?.title).toBe("Email is still not verified");
  });

  it("closes the menu with Escape and returns focus to the button", async () => {
    const user = userEvent.setup();
    live(ana);
    render(<AccountButton />);
    const trigger = screen.getByRole("button", { name: "Account: Ana Novak" });

    await user.click(trigger);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("in demo mode shows the simulated identity instead of the real account", async () => {
    const user = userEvent.setup();
    // Prava prijava obstaja, a klici opomnikov gredo v mock z demo identiteto.
    useAuth.setState({ user: ana });
    useSettings.setState({ notificationSource: "demo", demoIdentity: "signed-out" });
    render(<AccountButton />);

    await user.click(screen.getByRole("button", { name: "Account: Signed out (demo identity)" }));
    const menu = screen.getByRole("dialog", { name: "Account" });
    expect(within(menu).queryByText("ana@example.org")).not.toBeInTheDocument();
    expect(within(menu).queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();

    await user.click(within(menu).getByRole("button", { name: "Use the verified demo identity" }));
    expect(useSettings.getState().demoIdentity).toBe("verified");
    expect(within(menu).getByText("demo.user@satellix.example")).toBeInTheDocument();
  });
});
