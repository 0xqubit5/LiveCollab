import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ResetPasswordCard from "./ResetPasswordCard";

const mockResetPassword = vi.fn();

vi.mock("@/lib/auth-client", () => ({
  resetPassword: (...args: unknown[]) => mockResetPassword(...args),
}));

vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  },
}));

vi.mock("../ThemeToggle", () => ({
  default: () => null,
}));

async function fillAndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  newPassword: string,
  confirmPassword = newPassword
) {
  await user.type(screen.getByLabelText("New password"), newPassword);
  await user.type(
    screen.getByLabelText("Confirm new password"),
    confirmPassword
  );
  await user.click(screen.getByRole("button", { name: "Update Password" }));
}

describe("ResetPasswordCard", () => {
  it("shows invalid token state and navigation links when tokenError is INVALID_TOKEN", () => {
    render(
      <ResetPasswordCard token="expired-token" tokenError="INVALID_TOKEN" />
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This password reset link is invalid or has expired."
    );
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Request a new reset link" })
    ).toHaveAttribute("href", "/auth");
    expect(
      screen.getByRole("link", { name: "Back to sign in" })
    ).toHaveAttribute("href", "/auth");
    expect(
      screen.getByRole("link", { name: "LiveCollab Home" })
    ).toHaveAttribute("href", "/");
  });

  it("shows missing token state when token is null", () => {
    render(<ResetPasswordCard token={null} tokenError={null} />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Missing password reset token. Please request a new link."
    );
    expect(
      screen.queryByRole("button", { name: "Update Password" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Request a new reset link" })
    ).toHaveAttribute("href", "/auth");
  });

  it("toggles visibility for both password inputs", async () => {
    const user = userEvent.setup();
    render(<ResetPasswordCard token="valid-token" tokenError={null} />);

    const newPasswordInput = screen.getByLabelText("New password");
    const confirmPasswordInput = screen.getByLabelText("Confirm new password");

    expect(newPasswordInput).toHaveAttribute("type", "password");
    expect(confirmPasswordInput).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(newPasswordInput).toHaveAttribute("type", "text");
    expect(confirmPasswordInput).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(newPasswordInput).toHaveAttribute("type", "password");
    expect(confirmPasswordInput).toHaveAttribute("type", "password");
  });

  it("validates minimum password length before submitting", async () => {
    const user = userEvent.setup();
    render(<ResetPasswordCard token="valid-token" tokenError={null} />);

    await fillAndSubmit(user, "short");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "New password must be at least 8 characters long."
    );
    expect(mockResetPassword).not.toHaveBeenCalled();
  });

  it("validates that passwords match before submitting", async () => {
    const user = userEvent.setup();
    render(<ResetPasswordCard token="valid-token" tokenError={null} />);

    await fillAndSubmit(user, "password123", "different123");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Passwords do not match."
    );
    expect(mockResetPassword).not.toHaveBeenCalled();
  });

  it("disables controls while submitting and shows success state on completion", async () => {
    const user = userEvent.setup();
    let resolveRequest!: (value: { error: null }) => void;
    mockResetPassword.mockReturnValueOnce(
      new Promise<{ error: null }>((resolve) => {
        resolveRequest = resolve;
      })
    );

    render(<ResetPasswordCard token="valid-token" tokenError={null} />);
    await fillAndSubmit(user, "strong-password");

    expect(mockResetPassword).toHaveBeenCalledWith({
      newPassword: "strong-password",
      token: "valid-token",
    });
    expect(screen.getByLabelText("New password")).toBeDisabled();
    expect(screen.getByLabelText("Confirm new password")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Updating password…" })
    ).toBeDisabled();

    resolveRequest({ error: null });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Your password has been updated. You can now sign in with your new password."
    );
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Continue to Sign In" })
    ).toHaveAttribute("href", "/auth");
  });

  it("shows API error message and re-enables the form on failure", async () => {
    const user = userEvent.setup();
    mockResetPassword.mockResolvedValueOnce({
      error: { message: "Token expired" },
    });

    render(<ResetPasswordCard token="valid-token" tokenError={null} />);
    await fillAndSubmit(user, "strong-password");

    expect(await screen.findByRole("alert")).toHaveTextContent("Token expired");
    expect(screen.getByLabelText("New password")).toBeEnabled();
    expect(screen.getByLabelText("Confirm new password")).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Update Password" })
    ).toBeEnabled();
  });

  it("falls back to a generic error when API error has no message", async () => {
    const user = userEvent.setup();
    mockResetPassword.mockResolvedValueOnce({ error: {} });

    render(<ResetPasswordCard token="valid-token" tokenError={null} />);
    await fillAndSubmit(user, "strong-password");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not reset your password."
    );
  });

  it("shows network error when request rejects and clears it on successful retry", async () => {
    const user = userEvent.setup();
    mockResetPassword
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce({ error: null });

    render(<ResetPasswordCard token="valid-token" tokenError={null} />);
    await fillAndSubmit(user, "strong-password");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Network error while resetting your password."
    );
    const submitButton = screen.getByRole("button", {
      name: "Update Password",
    });
    expect(submitButton).toBeEnabled();

    await user.click(submitButton);

    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
