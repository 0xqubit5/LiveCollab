import type { HTMLAttributes, ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import AuthCard, { type AuthCardProps } from "./AuthCard";

const {
  mockPush,
  mockRefresh,
  mockSignInEmail,
  mockSignInSocial,
  mockSignUpEmail,
  mockRequestPasswordReset,
} = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockRefresh: vi.fn(),
  mockSignInEmail: vi.fn(),
  mockSignInSocial: vi.fn(),
  mockSignUpEmail: vi.fn(),
  mockRequestPasswordReset: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

vi.mock("@/lib/auth-client", () => ({
  signIn: {
    email: mockSignInEmail,
    social: mockSignInSocial,
  },
  signUp: {
    email: mockSignUpEmail,
  },
  requestPasswordReset: mockRequestPasswordReset,
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  motion: {
    div: ({
      children,
      className,
      id,
      role,
    }: Pick<HTMLAttributes<HTMLDivElement>, "children" | "className" | "id" | "role">) => (
      <div id={id} role={role} className={className}>
        {children}
      </div>
    ),
  },
  useReducedMotion: () => true,
}));

function renderAuthCard(overrides: Partial<AuthCardProps> = {}) {
  const user = userEvent.setup();
  render(
    <AuthCard
      socialProviders={{ google: true, github: true }}
      callbackURL="/room/123"
      {...overrides}
    />
  );
  return { user };
}

describe("AuthCard", () => {
  it("renders initialError as an alert on mount", () => {
    renderAuthCard({ initialError: "Session expired. Please sign in again." });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Session expired. Please sign in again."
    );
  });

  it("toggles password visibility across password fields", async () => {
    const { user } = renderAuthCard();

    await user.click(screen.getByRole("button", { name: "Create an account" }));

    const passwordInput = screen.getByLabelText("Password");
    const confirmInput = screen.getByLabelText("Confirm password");
    expect(passwordInput).toHaveAttribute("type", "password");
    expect(confirmInput).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(passwordInput).toHaveAttribute("type", "text");
    expect(confirmInput).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(passwordInput).toHaveAttribute("type", "password");
    expect(confirmInput).toHaveAttribute("type", "password");
  });

  describe("sign-in", () => {
    it("toggles the email sign-in form open and closed", async () => {
      const { user } = renderAuthCard();
      const toggle = screen.getByRole("button", { name: "Sign in with Email" });

      expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByLabelText("Email address")).not.toBeInTheDocument();

      await user.click(toggle);
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByLabelText("Email address")).toBeInTheDocument();

      await user.click(toggle);
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByLabelText("Email address")).not.toBeInTheDocument();
    });

    it("validates empty email and passwords shorter than 6 characters", async () => {
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Sign in with Email" }));
      await user.click(screen.getByRole("button", { name: "Sign In" }));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Please enter your email address."
      );

      await user.type(screen.getByLabelText("Email address"), "ada@example.com");
      await user.type(screen.getByLabelText("Password"), "12345");
      await user.click(screen.getByRole("button", { name: "Sign In" }));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Password must be at least 6 characters long."
      );
      expect(mockSignInEmail).not.toHaveBeenCalled();
    });

    it("signs in, navigates to callbackURL, and keeps loading state", async () => {
      mockSignInEmail.mockResolvedValue({ error: null });
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Sign in with Email" }));
      await user.type(screen.getByLabelText("Email address"), "  ada@example.com  ");
      await user.type(screen.getByLabelText("Password"), "Str0ngPass!");
      await user.click(screen.getByRole("button", { name: "Sign In" }));

      expect(mockSignInEmail).toHaveBeenCalledWith({
        email: "ada@example.com",
        password: "Str0ngPass!",
        callbackURL: "/room/123",
      });
      expect(mockPush).toHaveBeenCalledWith("/room/123");
      expect(mockRefresh).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("button", { name: "Signing in…" })).toBeDisabled();
    });

    it("shows API error and re-enables form on sign-in failure", async () => {
      mockSignInEmail.mockResolvedValue({ error: { message: "Account locked" } });
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Sign in with Email" }));
      await user.type(screen.getByLabelText("Email address"), "ada@example.com");
      await user.type(screen.getByLabelText("Password"), "Str0ngPass!");
      await user.click(screen.getByRole("button", { name: "Sign In" }));

      expect(screen.getByRole("alert")).toHaveTextContent("Account locked");
      expect(screen.getByRole("button", { name: "Sign In" })).toBeEnabled();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it("shows network error and re-enables form when sign-in throws", async () => {
      mockSignInEmail.mockRejectedValue(new Error("Offline"));
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Sign in with Email" }));
      await user.type(screen.getByLabelText("Email address"), "ada@example.com");
      await user.type(screen.getByLabelText("Password"), "Str0ngPass!");
      await user.click(screen.getByRole("button", { name: "Sign In" }));

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Network error while signing in."
      );
      expect(screen.getByRole("button", { name: "Sign In" })).toBeEnabled();
    });
  });

  describe("sign-up", () => {
    it("hides OAuth options and shows the sign-up form immediately", async () => {
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Create an account" }));

      expect(screen.queryByRole("button", { name: "Google" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "GitHub" })).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Sign in with Email" })
      ).not.toBeInTheDocument();
      expect(screen.getByLabelText("Full name")).toBeInTheDocument();
      expect(screen.getByLabelText("Email address")).toBeInTheDocument();
      expect(screen.getByLabelText("Password")).toBeInTheDocument();
      expect(screen.getByLabelText("Confirm password")).toBeInTheDocument();
    });

    it.each([
      {
        caseName: "missing full name",
        name: "   ",
        password: "UniquePassword!1",
        confirm: "UniquePassword!1",
        expected: "Please enter your full name.",
      },
      {
        caseName: "mismatched passwords",
        name: "Ada Lovelace",
        password: "UniquePassword!1",
        confirm: "DifferentPassword!2",
        expected: "Passwords do not match.",
      },
      {
        caseName: "common password",
        name: "Ada Lovelace",
        password: "Password123",
        confirm: "Password123",
        expected: "This password is too common. Please choose a stronger one.",
      },
    ])("validates $caseName", async ({ name, password, confirm, expected }) => {
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Create an account" }));
      await user.type(screen.getByLabelText("Full name"), name);
      await user.type(screen.getByLabelText("Email address"), "ada@example.com");
      await user.type(screen.getByLabelText("Password"), password);
      await user.type(screen.getByLabelText("Confirm password"), confirm);
      await user.click(screen.getByRole("button", { name: "Create Account" }));

      expect(screen.getByRole("alert")).toHaveTextContent(expected);
      expect(mockSignUpEmail).not.toHaveBeenCalled();
    });

    it("creates an account, navigates to callbackURL, and keeps loading state", async () => {
      mockSignUpEmail.mockResolvedValue({ error: null });
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Create an account" }));
      await user.type(screen.getByLabelText("Full name"), "  Ada Lovelace  ");
      await user.type(screen.getByLabelText("Email address"), "  ada@example.com  ");
      await user.type(screen.getByLabelText("Password"), "UniquePassword!1");
      await user.type(screen.getByLabelText("Confirm password"), "UniquePassword!1");
      await user.click(screen.getByRole("button", { name: "Create Account" }));

      expect(mockSignUpEmail).toHaveBeenCalledWith({
        name: "Ada Lovelace",
        email: "ada@example.com",
        password: "UniquePassword!1",
        callbackURL: "/room/123",
      });
      expect(mockPush).toHaveBeenCalledWith("/room/123");
      expect(mockRefresh).toHaveBeenCalledTimes(1);
      expect(
        screen.getByRole("button", { name: "Creating account…" })
      ).toBeDisabled();
    });

    it("shows API error and re-enables form on sign-up failure", async () => {
      mockSignUpEmail.mockResolvedValue({
        error: { message: "Email already in use" },
      });
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Create an account" }));
      await user.type(screen.getByLabelText("Full name"), "Ada Lovelace");
      await user.type(screen.getByLabelText("Email address"), "ada@example.com");
      await user.type(screen.getByLabelText("Password"), "UniquePassword!1");
      await user.type(screen.getByLabelText("Confirm password"), "UniquePassword!1");
      await user.click(screen.getByRole("button", { name: "Create Account" }));

      expect(screen.getByRole("alert")).toHaveTextContent("Email already in use");
      expect(
        screen.getByRole("button", { name: "Create Account" })
      ).toBeEnabled();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it("shows network error and re-enables form when sign-up throws", async () => {
      mockSignUpEmail.mockRejectedValue(new Error("Offline"));
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Create an account" }));
      await user.type(screen.getByLabelText("Full name"), "Ada Lovelace");
      await user.type(screen.getByLabelText("Email address"), "ada@example.com");
      await user.type(screen.getByLabelText("Password"), "UniquePassword!1");
      await user.type(screen.getByLabelText("Confirm password"), "UniquePassword!1");
      await user.click(screen.getByRole("button", { name: "Create Account" }));

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Network error while creating your account."
      );
      expect(
        screen.getByRole("button", { name: "Create Account" })
      ).toBeEnabled();
    });
  });

  describe("forgot-password", () => {
    it("requests a password reset link and displays confirmation status", async () => {
      mockRequestPasswordReset.mockResolvedValue({ error: null });
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Sign in with Email" }));
      await user.click(screen.getByRole("button", { name: "Forgot password?" }));

      expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
      await user.type(screen.getByLabelText("Email address"), "  ada@example.com  ");
      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

      expect(mockRequestPasswordReset).toHaveBeenCalledWith({
        email: "ada@example.com",
        redirectTo: "/auth/reset-password",
      });
      expect(screen.getByRole("status")).toHaveTextContent(
        "If an account exists for that email, a reset link has been sent."
      );
      expect(
        screen.getByRole("button", { name: "Send Reset Link" })
      ).toBeEnabled();
    });

    it("shows API error when password reset fails", async () => {
      mockRequestPasswordReset.mockResolvedValue({
        error: { message: "Rate limit exceeded" },
      });
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Sign in with Email" }));
      await user.click(screen.getByRole("button", { name: "Forgot password?" }));
      await user.type(screen.getByLabelText("Email address"), "ada@example.com");
      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

      expect(screen.getByRole("alert")).toHaveTextContent("Rate limit exceeded");
      expect(
        screen.getByRole("button", { name: "Send Reset Link" })
      ).toBeEnabled();
    });

    it("shows network error when password reset throws", async () => {
      mockRequestPasswordReset.mockRejectedValue(new Error("Offline"));
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Sign in with Email" }));
      await user.click(screen.getByRole("button", { name: "Forgot password?" }));
      await user.type(screen.getByLabelText("Email address"), "ada@example.com");
      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Network error while requesting password reset."
      );
      expect(
        screen.getByRole("button", { name: "Send Reset Link" })
      ).toBeEnabled();
    });
  });

  describe("OAuth", () => {
    it.each([
      { provider: "google", label: "Google" },
      { provider: "github", label: "GitHub" },
    ] as const)(
      "starts $label OAuth when configured and disables buttons while redirecting",
      async ({ provider, label }) => {
        mockSignInSocial.mockResolvedValue({ error: null });
        const { user } = renderAuthCard();

        await user.click(screen.getByRole("button", { name: label }));

        expect(mockSignInSocial).toHaveBeenCalledWith({
          provider,
          callbackURL: "/room/123",
        });
        expect(screen.getByRole("button", { name: "Google" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "GitHub" })).toBeDisabled();
      }
    );

    it("shows configuration guidance without calling signIn.social for unconfigured providers", async () => {
      const { user } = renderAuthCard({
        socialProviders: { google: false, github: false },
      });

      expect(
        screen.getByText(/Google & GitHub OAuth awaiting keys/)
      ).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Google" }));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET"
      );

      await user.click(screen.getByRole("button", { name: "GitHub" }));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET"
      );
      expect(mockSignInSocial).not.toHaveBeenCalled();
    });

    it("shows API error and re-enables OAuth buttons on failure", async () => {
      mockSignInSocial.mockResolvedValue({ error: { message: "OAuth denied" } });
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "Google" }));

      expect(screen.getByRole("alert")).toHaveTextContent("OAuth denied");
      expect(screen.getByRole("button", { name: "Google" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "GitHub" })).toBeEnabled();
    });

    it("shows error and re-enables OAuth buttons when signIn.social throws", async () => {
      mockSignInSocial.mockRejectedValue(new Error("Offline"));
      const { user } = renderAuthCard();

      await user.click(screen.getByRole("button", { name: "GitHub" }));

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Unable to reach the authentication server. Please try again."
      );
      expect(screen.getByRole("button", { name: "Google" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "GitHub" })).toBeEnabled();
    });
  });
});
