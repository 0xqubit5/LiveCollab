import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminDashboard from "./AdminDashboard";

const mocks = vi.hoisted(() => ({
  listUsers: vi.fn(),
  setRole: vi.fn(),
  banUser: vi.fn(),
  unbanUser: vi.fn(),
  revokeUserSessions: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    admin: mocks,
  },
}));

vi.mock("../ThemeToggle", () => ({
  default: () => null,
}));

const CURRENT_USER = {
  id: "admin-1",
  name: "Alice Admin",
  email: "alice@example.com",
};

const USERS = [
  {
    id: "admin-1",
    name: "Alice Admin",
    email: "alice@example.com",
    role: "admin",
    image: null,
    banned: false,
    createdAt: "2026-01-15T12:00:00.000Z",
  },
  {
    id: "user-2",
    name: "Bob Builder",
    email: "bob@example.com",
    role: "user",
    image: "https://example.com/bob.png",
    banned: false,
    createdAt: "2026-02-20T12:00:00.000Z",
  },
  {
    id: "user-3",
    name: "",
    email: "carol@example.com",
    role: "user",
    image: null,
    banned: true,
    banReason: "Spam",
    createdAt: "2026-03-10T12:00:00.000Z",
  },
];

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function getRowByEmail(email: string) {
  const row = within(screen.getByRole("table")).getByText(email).closest("tr");
  if (!row) {
    throw new Error(`Row not found for ${email}`);
  }
  return row;
}

describe("AdminDashboard", () => {
  beforeEach(() => {
    mocks.listUsers.mockResolvedValue({
      data: { users: USERS, total: USERS.length },
      error: null,
    });
    mocks.setRole.mockResolvedValue({ error: null });
    mocks.banUser.mockResolvedValue({ error: null });
    mocks.unbanUser.mockResolvedValue({ error: null });
    mocks.revokeUserSessions.mockResolvedValue({ error: null });
  });

  it("shows loading state while fetching, then renders header, metrics, and user rows", async () => {
    const deferred = createDeferred<{
      data: { users: typeof USERS; total: number };
      error: null;
    }>();
    mocks.listUsers.mockReturnValueOnce(deferred.promise);

    render(<AdminDashboard currentUser={CURRENT_USER} />);

    expect(screen.getByText("Loading users…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();

    deferred.resolve({ data: { users: USERS, total: USERS.length }, error: null });

    await screen.findByText("bob@example.com");

    expect(mocks.listUsers).toHaveBeenCalledWith({
      query: {
        limit: 10,
        offset: 0,
        sortBy: "createdAt",
        sortDirection: "desc",
      },
    });
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    const banner = screen.getByRole("banner");
    expect(within(banner).getByText("Alice Admin")).toBeInTheDocument();
    expect(within(banner).getByText("alice@example.com")).toBeInTheDocument();

    expect(screen.getByText("Total Accounts").closest("div")?.parentElement).toHaveTextContent("3");
    expect(screen.getByText("Admins (This Page)").closest("div")?.parentElement).toHaveTextContent("1");
    expect(screen.getByText("Banned (This Page)").closest("div")?.parentElement).toHaveTextContent("1");
    expect(screen.getByText("Showing 1–3 of 3")).toBeInTheDocument();

    const aliceRow = getRowByEmail("alice@example.com");
    expect(within(aliceRow).getByText("You")).toBeInTheDocument();
    expect(within(aliceRow).getByText("A")).toBeInTheDocument();
    expect(within(aliceRow).getByText("Admin")).toBeInTheDocument();
    expect(within(aliceRow).getByText("Active")).toBeInTheDocument();
    expect(within(aliceRow).getByRole("button", { name: "Set User" })).toBeDisabled();
    expect(within(aliceRow).getByRole("button", { name: "Ban" })).toBeDisabled();
    expect(within(aliceRow).getByRole("button", { name: "Revoke" })).toBeEnabled();

    const bobRow = getRowByEmail("bob@example.com");
    expect(within(bobRow).getByRole("img", { name: "Bob Builder" })).toHaveAttribute(
      "src",
      "https://example.com/bob.png"
    );
    expect(
      within(bobRow).getByText(new Intl.DateTimeFormat(undefined).format(new Date(USERS[1].createdAt)))
    ).toBeInTheDocument();

    const carolRow = getRowByEmail("carol@example.com");
    expect(within(carolRow).getByText("Unnamed")).toBeInTheDocument();
    expect(within(carolRow).getByText("C")).toBeInTheDocument();
    expect(within(carolRow).getByText("Banned")).toHaveAttribute("title", "Spam");
    expect(within(carolRow).getByRole("button", { name: "Unban" })).toBeEnabled();
  });

  it("renders an empty state when no users are returned", async () => {
    mocks.listUsers.mockResolvedValueOnce({
      data: { users: [], total: 0 },
      error: null,
    });

    render(<AdminDashboard currentUser={CURRENT_USER} />);

    expect(await screen.findByText("No users found.")).toBeInTheDocument();
    expect(screen.getByText("Showing 0–0 of 0")).toBeInTheDocument();
    expect(screen.getByText("Total Accounts").closest("div")?.parentElement).toHaveTextContent("0");
  });

  it.each([
    ["API message", { error: { message: "Forbidden" } }, "Forbidden"],
    ["default API message", { error: {} }, "Failed to load users."],
  ])("shows an alert when listUsers returns %s", async (_label, response, expected) => {
    mocks.listUsers.mockResolvedValueOnce(response);

    render(<AdminDashboard currentUser={CURRENT_USER} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(expected);
  });

  it("shows a network error when listUsers rejects", async () => {
    mocks.listUsers.mockRejectedValueOnce(new Error("offline"));

    render(<AdminDashboard currentUser={CURRENT_USER} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Network error while loading users."
    );
  });

  it("searches users by trimmed email, resets offset, and clears the filter", async () => {
    const user = userEvent.setup();
    mocks.listUsers.mockResolvedValue({
      data: { users: USERS, total: 25 },
      error: null,
    });

    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText("bob@example.com");

    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() =>
      expect(mocks.listUsers).toHaveBeenLastCalledWith({
        query: {
          limit: 10,
          offset: 10,
          sortBy: "createdAt",
          sortDirection: "desc",
        },
      })
    );

    const searchInput = screen.getByPlaceholderText("Search users by email…");
    await user.type(searchInput, "  bob@example.com  ");
    await user.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() =>
      expect(mocks.listUsers).toHaveBeenLastCalledWith({
        query: {
          limit: 10,
          offset: 0,
          searchField: "email",
          searchValue: "bob@example.com",
          searchOperator: "contains",
          sortBy: "createdAt",
          sortDirection: "desc",
        },
      })
    );

    await user.click(screen.getByRole("button", { name: "Clear" }));

    await waitFor(() =>
      expect(mocks.listUsers).toHaveBeenLastCalledWith({
        query: {
          limit: 10,
          offset: 0,
          sortBy: "createdAt",
          sortDirection: "desc",
        },
      })
    );
    expect(searchInput).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Clear" })).not.toBeInTheDocument();
  });

  it("ignores whitespace-only search queries", async () => {
    const user = userEvent.setup();
    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText("bob@example.com");

    await user.type(screen.getByPlaceholderText("Search users by email…"), "   ");
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(screen.queryByRole("button", { name: "Clear" })).not.toBeInTheDocument();
    expect(mocks.listUsers).toHaveBeenCalledTimes(1);
  });

  it("reloads users when clicking Refresh", async () => {
    const user = userEvent.setup();
    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText("bob@example.com");

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(mocks.listUsers).toHaveBeenCalledTimes(2));
  });

  it("paginates forward and backward with boundary buttons disabled", async () => {
    const user = userEvent.setup();
    mocks.listUsers.mockResolvedValue({
      data: { users: USERS, total: 25 },
      error: null,
    });

    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText("Showing 1–10 of 25");

    const prevButton = screen.getByRole("button", { name: "Previous page" });
    const nextButton = screen.getByRole("button", { name: "Next page" });
    expect(prevButton).toBeDisabled();
    expect(nextButton).toBeEnabled();

    await user.click(nextButton);
    await screen.findByText("Showing 11–20 of 25");
    expect(prevButton).toBeEnabled();
    expect(nextButton).toBeEnabled();

    await user.click(nextButton);
    await screen.findByText("Showing 21–25 of 25");
    expect(nextButton).toBeDisabled();
    expect(mocks.listUsers).toHaveBeenLastCalledWith({
      query: {
        limit: 10,
        offset: 20,
        sortBy: "createdAt",
        sortDirection: "desc",
      },
    });

    await user.click(prevButton);
    await screen.findByText("Showing 11–20 of 25");
    expect(mocks.listUsers).toHaveBeenLastCalledWith({
      query: {
        limit: 10,
        offset: 10,
        sortBy: "createdAt",
        sortDirection: "desc",
      },
    });
  });

  it("promotes a user to admin, disables only that row while pending, and refetches", async () => {
    const user = userEvent.setup();
    const deferred = createDeferred<{ error: null }>();
    mocks.setRole.mockReturnValueOnce(deferred.promise);

    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText("bob@example.com");

    const bobRow = getRowByEmail("bob@example.com");
    const carolRow = getRowByEmail("carol@example.com");

    await user.click(within(bobRow).getByRole("button", { name: "Set Admin" }));

    expect(within(bobRow).getByRole("button", { name: "Set Admin" })).toBeDisabled();
    expect(within(bobRow).getByRole("button", { name: "Revoke" })).toBeDisabled();
    expect(within(bobRow).getByRole("button", { name: "Ban" })).toBeDisabled();
    expect(within(carolRow).getByRole("button", { name: "Unban" })).toBeEnabled();

    deferred.resolve({ error: null });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Updated bob@example.com role to admin."
    );
    expect(mocks.setRole).toHaveBeenCalledWith({ userId: "user-2", role: "admin" });
    expect(mocks.listUsers).toHaveBeenCalledTimes(2);
  });

  it("demotes another admin to user and refetches", async () => {
    const user = userEvent.setup();
    mocks.listUsers.mockResolvedValue({
      data: {
        users: [USERS[0], { ...USERS[1], role: "admin" }],
        total: 2,
      },
      error: null,
    });

    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText("bob@example.com");

    await user.click(within(getRowByEmail("bob@example.com")).getByRole("button", { name: "Set User" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Updated bob@example.com role to user."
    );
    expect(mocks.setRole).toHaveBeenCalledWith({ userId: "user-2", role: "user" });
    expect(mocks.listUsers).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["API message", () => mocks.setRole.mockResolvedValueOnce({ error: { message: "Denied" } }), "Denied"],
    ["default API message", () => mocks.setRole.mockResolvedValueOnce({ error: {} }), "Failed to update user role."],
    ["network failure", () => mocks.setRole.mockRejectedValueOnce(new Error("boom")), "Network error while updating user role."],
  ])("shows an alert on role update %s without refetching", async (_label, setup, expected) => {
    const user = userEvent.setup();
    setup();

    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText("bob@example.com");

    await user.click(within(getRowByEmail("bob@example.com")).getByRole("button", { name: "Set Admin" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(expected);
    expect(mocks.listUsers).toHaveBeenCalledTimes(1);
    expect(within(getRowByEmail("bob@example.com")).getByRole("button", { name: "Set Admin" })).toBeEnabled();
  });

  it("bans an active user and refetches", async () => {
    const user = userEvent.setup();
    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText("bob@example.com");

    await user.click(within(getRowByEmail("bob@example.com")).getByRole("button", { name: "Ban" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Banned bob@example.com and revoked active sessions."
    );
    expect(mocks.banUser).toHaveBeenCalledWith({
      userId: "user-2",
      banReason: "Suspended by administrator",
    });
    expect(mocks.listUsers).toHaveBeenCalledTimes(2);
  });

  it("unbans a banned user and refetches", async () => {
    const user = userEvent.setup();
    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText("carol@example.com");

    await user.click(within(getRowByEmail("carol@example.com")).getByRole("button", { name: "Unban" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Unbanned carol@example.com.");
    expect(mocks.unbanUser).toHaveBeenCalledWith({ userId: "user-3" });
    expect(mocks.listUsers).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["ban API error", "bob@example.com", "Ban", () => mocks.banUser.mockResolvedValueOnce({ error: { message: "Cannot ban" } }), "Cannot ban"],
    ["ban default error", "bob@example.com", "Ban", () => mocks.banUser.mockResolvedValueOnce({ error: {} }), "Failed to ban user."],
    ["unban API error", "carol@example.com", "Unban", () => mocks.unbanUser.mockResolvedValueOnce({ error: { message: "Cannot unban" } }), "Cannot unban"],
    ["unban default error", "carol@example.com", "Unban", () => mocks.unbanUser.mockResolvedValueOnce({ error: {} }), "Failed to unban user."],
    ["ban network error", "bob@example.com", "Ban", () => mocks.banUser.mockRejectedValueOnce(new Error("boom")), "Network error while updating ban status."],
  ])("shows an alert on %s without refetching", async (_label, email, action, setup, expected) => {
    const user = userEvent.setup();
    setup();

    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText(email);

    await user.click(within(getRowByEmail(email)).getByRole("button", { name: action }));

    expect(await screen.findByRole("alert")).toHaveTextContent(expected);
    expect(mocks.listUsers).toHaveBeenCalledTimes(1);
  });

  it("revokes active sessions without refetching users", async () => {
    const user = userEvent.setup();
    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText("bob@example.com");

    await user.click(within(getRowByEmail("bob@example.com")).getByRole("button", { name: "Revoke" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Revoked all active sessions for bob@example.com."
    );
    expect(mocks.revokeUserSessions).toHaveBeenCalledWith({ userId: "user-2" });
    expect(mocks.listUsers).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["API message", () => mocks.revokeUserSessions.mockResolvedValueOnce({ error: { message: "Revoke failed" } }), "Revoke failed"],
    ["default API message", () => mocks.revokeUserSessions.mockResolvedValueOnce({ error: {} }), "Failed to revoke sessions."],
    ["network failure", () => mocks.revokeUserSessions.mockRejectedValueOnce(new Error("boom")), "Network error while revoking sessions."],
  ])("shows an alert on session revocation %s", async (_label, setup, expected) => {
    const user = userEvent.setup();
    setup();

    render(<AdminDashboard currentUser={CURRENT_USER} />);
    await screen.findByText("bob@example.com");

    await user.click(within(getRowByEmail("bob@example.com")).getByRole("button", { name: "Revoke" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(expected);
    expect(mocks.listUsers).toHaveBeenCalledTimes(1);
  });
});
