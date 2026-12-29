import type { ComponentPropsWithoutRef } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UserMenu from "@/components/auth/UserMenu";

const push = vi.fn();
const refresh = vi.fn();
const mockUsePathname = vi.fn<() => string | null>();
const mockUseSession = vi.fn();
const mockSignOut = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ push, refresh }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    prefetch,
    onClick,
    children,
    ...props
  }: ComponentPropsWithoutRef<"a"> & {
    href: string;
    prefetch?: boolean;
  }) => {
    void prefetch;
    return (
      <a
        href={href}
        onClick={(event) => {
          event.preventDefault();
          onClick?.(event);
        }}
        {...props}
      >
        {children}
      </a>
    );
  },
}));

vi.mock("@/lib/auth-client", () => ({
  useSession: () => mockUseSession(),
  signOut: () => mockSignOut(),
}));

type SessionUser = {
  name?: string | null;
  email: string;
  image?: string | null;
  role?: string | null;
};

function mockSignedIn(overrides: Partial<SessionUser> = {}) {
  mockUseSession.mockReturnValue({
    data: {
      user: {
        name: "Ada Lovelace",
        email: "ada@example.com",
        image: null,
        role: "user",
        ...overrides,
      },
    },
    isPending: false,
    error: null,
  });
}

describe("UserMenu", () => {
  beforeEach(() => {
    mockUsePathname.mockReturnValue("/");
    mockUseSession.mockReturnValue({
      data: null,
      isPending: false,
      error: null,
    });
    mockSignOut.mockResolvedValue(undefined);
  });

  it("renders a hidden loading placeholder while session is pending without error", () => {
    mockUseSession.mockReturnValue({
      data: null,
      isPending: true,
      error: null,
    });

    const { container } = render(<UserMenu />);

    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("link", { name: "Sign In" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("falls back to the Sign In link when session check has an error even while pending", () => {
    mockUseSession.mockReturnValue({
      data: null,
      isPending: true,
      error: new Error("Session check failed"),
    });

    render(<UserMenu />);

    expect(screen.getByRole("link", { name: "Sign In" })).toHaveAttribute("href", "/auth");
  });

  it.each([
    ["/", "/auth"],
    ["/auth", "/auth"],
    [null, "/auth"],
    ["/rooms/team-room", "/auth?callbackURL=%2Frooms%2Fteam-room"],
  ])("links Sign In to %s -> %s when signed out", (pathname, expectedHref) => {
    mockUsePathname.mockReturnValue(pathname);

    render(<UserMenu />);

    expect(screen.getByRole("link", { name: "Sign In" })).toHaveAttribute("href", expectedHref);
  });

  it("renders the user avatar and first name when image and name are provided", () => {
    mockSignedIn({
      name: "Ada Lovelace",
      image: "https://example.com/ada.png",
    });

    render(<UserMenu />);

    const avatar = screen.getByRole("img", { name: "Ada Lovelace" });
    expect(avatar).toHaveAttribute("src", "https://example.com/ada.png");
    expect(avatar).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(screen.getByRole("button", { name: /Ada/ })).toBeInTheDocument();
  });

  it("falls back to email initial, email label, and generic menu name when name and image are missing", async () => {
    const user = userEvent.setup();
    mockSignedIn({
      name: "",
      email: "grace@example.com",
      image: null,
    });

    render(<UserMenu />);

    const trigger = screen.getByRole("button", { name: /grace@example.com/ });
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent("G");

    await user.click(trigger);

    const menu = screen.getByRole("menu");
    expect(menu).toHaveTextContent("User");
    expect(menu).toHaveTextContent("grace@example.com");
  });

  it("toggles the dropdown menu and updates aria-expanded", async () => {
    const user = userEvent.setup();
    mockSignedIn();

    render(<UserMenu />);

    const trigger = screen.getByRole("button", { name: /Ada/ });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const menu = screen.getByRole("menu");
    expect(menu).toHaveTextContent("Ada Lovelace");
    expect(menu).toHaveTextContent("ada@example.com");

    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("closes on outside click and keeps the menu open on inside click", async () => {
    const user = userEvent.setup();
    mockSignedIn();

    render(
      <div>
        <UserMenu />
        <button type="button">Outside</button>
      </div>,
    );

    const trigger = screen.getByRole("button", { name: /Ada/ });
    await user.click(trigger);

    await user.click(screen.getByText("ada@example.com"));
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the menu when pressing Escape", async () => {
    const user = userEvent.setup();
    mockSignedIn();

    render(<UserMenu />);

    const trigger = screen.getByRole("button", { name: /Ada/ });
    await user.click(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
  });

  it("hides Admin Dashboard for non-admin users", async () => {
    const user = userEvent.setup();
    mockSignedIn({ role: "user" });

    render(<UserMenu />);
    await user.click(screen.getByRole("button", { name: /Ada/ }));

    expect(screen.queryByRole("menuitem", { name: "Admin Dashboard" })).not.toBeInTheDocument();
  });

  it("shows Admin Dashboard for admin users and closes the menu when clicked", async () => {
    const user = userEvent.setup();
    mockSignedIn({ role: "admin" });

    render(<UserMenu />);
    await user.click(screen.getByRole("button", { name: /Ada/ }));

    const adminLink = screen.getByRole("menuitem", { name: "Admin Dashboard" });
    expect(adminLink).toHaveAttribute("href", "/admin");

    await user.click(adminLink);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("disables Sign out while pending, then closes the menu and redirects home", async () => {
    const user = userEvent.setup();
    mockSignedIn();

    let resolveSignOut!: () => void;
    mockSignOut.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveSignOut = resolve;
      }),
    );

    render(<UserMenu />);
    await user.click(screen.getByRole("button", { name: /Ada/ }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    const pendingButton = screen.getByRole("menuitem", { name: "Signing out…" });
    expect(pendingButton).toBeDisabled();
    expect(push).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();

    await act(async () => {
      resolveSignOut();
    });

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(push).toHaveBeenCalledWith("/");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("logs errors and does not redirect when signOut returns an error or rejects", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    mockSignedIn();
    mockSignOut.mockResolvedValueOnce({ error: { message: "Failed" } });

    render(<UserMenu />);
    await user.click(screen.getByRole("button", { name: /Ada/ }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));

    expect(errorSpy).toHaveBeenCalledWith("Sign out failed:", { message: "Failed" });
    expect(push).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeEnabled();

    mockSignOut.mockRejectedValueOnce(new Error("Offline"));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));

    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(push).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeEnabled();
    errorSpy.mockRestore();
  });
});
