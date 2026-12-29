import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import JSZip from "jszip";
import { afterEach, describe, expect, it, vi } from "vitest";
import Sidebar from "@/components/Sidebar";

type SidebarFileMap = Record<
  string,
  { name: string; language: string; content: string }
>;

type SidebarUser = {
  id?: string;
  name?: string;
  color?: string;
};

const sampleFiles: SidebarFileMap = {
  "zebra.js": { name: "zebra.js", language: "javascript", content: "const z = 1;" },
  "main.js": { name: "main.js", language: "javascript", content: "console.log('hi');" },
  "src/b.ts": { name: "b.ts", language: "typescript", content: "export const b = 2;" },
  "src/a.ts": { name: "a.ts", language: "typescript", content: "export const a = 1;" },
  "src/utils/helper.py": { name: "helper.py", language: "python", content: "def f(): pass" },
  "empty/.keep": { name: ".keep", language: "plaintext", content: "" },
};

function renderSidebar(overrides: Partial<React.ComponentProps<typeof Sidebar>> = {}) {
  const onFileSelect = vi.fn();
  const onCreateFile = vi.fn();
  const onDeleteFile = vi.fn();
  const onTabChange = vi.fn();

  const props: React.ComponentProps<typeof Sidebar> = {
    activeCount: 1,
    files: sampleFiles,
    activeFile: "main.js",
    onFileSelect,
    onCreateFile,
    onDeleteFile,
    activeTab: "files",
    onTabChange,
    ...overrides,
  };

  return {
    ...render(<Sidebar {...props} />),
    onFileSelect,
    onCreateFile,
    onDeleteFile,
    onTabChange,
  };
}

function expectBefore(first: HTMLElement, second: HTMLElement) {
  expect(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
}

describe("Sidebar", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders folders before files in alphabetical order", () => {
    renderSidebar();

    const emptyFolder = screen.getByText("empty");
    const srcFolder = screen.getByText("src");
    const mainFile = screen.getByText("main.js");
    const zebraFile = screen.getByText("zebra.js");
    const utilsFolder = screen.getByText("utils");
    const fileA = screen.getByText("a.ts");
    const fileB = screen.getByText("b.ts");

    expectBefore(emptyFolder, srcFolder);
    expectBefore(srcFolder, mainFile);
    expectBefore(mainFile, zebraFile);
    expectBefore(utilsFolder, fileA);
    expectBefore(fileA, fileB);
  });

  it("renders an empty workspace without files or folders", () => {
    renderSidebar({ files: {}, activeCount: 0, users: [] });

    expect(screen.getByText("Workspace")).toBeInTheDocument();
    expect(screen.getByText("Participants (0)")).toBeInTheDocument();
    expect(screen.getByText("Syncing users…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Delete / })).not.toBeInTheDocument();
  });

  it("selects files with their full path and hides delete for main.js", async () => {
    const user = userEvent.setup();
    const { onFileSelect } = renderSidebar();

    await user.click(screen.getByText("main.js"));
    await user.click(screen.getByText("a.ts"));

    expect(onFileSelect).toHaveBeenNthCalledWith(1, "main.js");
    expect(onFileSelect).toHaveBeenNthCalledWith(2, "src/a.ts");
    expect(screen.queryByRole("button", { name: "Delete main.js" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete a.ts" })).toBeInTheDocument();
  });

  it("deletes non-main files without triggering file selection", async () => {
    const user = userEvent.setup();
    const { onDeleteFile, onFileSelect } = renderSidebar();

    await user.click(screen.getByRole("button", { name: "Delete a.ts" }));

    expect(onDeleteFile).toHaveBeenCalledWith("src/a.ts");
    expect(onFileSelect).not.toHaveBeenCalled();
  });

  it("collapses and expands folders when clicked", async () => {
    const user = userEvent.setup();
    renderSidebar();

    expect(screen.getByText("a.ts")).toBeInTheDocument();

    await user.click(screen.getByText("src"));
    await waitFor(() => {
      expect(screen.queryByText("a.ts")).not.toBeInTheDocument();
    });

    await user.click(screen.getByText("src"));
    expect(await screen.findByText("a.ts")).toBeInTheDocument();
  });

  it("creates a trimmed root file and closes the input on submit", async () => {
    const user = userEvent.setup();
    const { onCreateFile } = renderSidebar();

    await user.click(screen.getByRole("button", { name: "New File" }));
    const input = screen.getByPlaceholderText("filename.js");

    await user.type(input, "  notes.md  {Enter}");

    expect(onCreateFile).toHaveBeenCalledWith("notes.md");
    await waitFor(() => {
      expect(screen.queryByPlaceholderText("filename.js")).not.toBeInTheDocument();
    });
  });

  it("creates items inside the selected folder and resets to root via Workspace", async () => {
    const user = userEvent.setup();
    const { onCreateFile } = renderSidebar();

    await user.click(screen.getByText("src"));
    await user.click(screen.getByRole("button", { name: "New Folder" }));

    const folderInput = screen.getByPlaceholderText("src/folder");
    await user.type(folderInput, "hooks{Enter}");

    expect(onCreateFile).toHaveBeenNthCalledWith(1, "src/hooks/.keep");

    await user.click(screen.getByText("Workspace"));
    await user.click(screen.getByRole("button", { name: "New File" }));

    const rootInput = screen.getByPlaceholderText("filename.js");
    await user.type(rootInput, "index.ts{Enter}");

    expect(onCreateFile).toHaveBeenNthCalledWith(2, "index.ts");
  });

  it("ignores empty or whitespace names and closes only an empty input on blur", async () => {
    const user = userEvent.setup();
    const { onCreateFile } = renderSidebar();

    await user.click(screen.getByRole("button", { name: "New File" }));
    const input = screen.getByPlaceholderText("filename.js");

    await user.keyboard("{Enter}");
    expect(onCreateFile).not.toHaveBeenCalled();
    expect(input).toBeInTheDocument();

    await user.type(input, "   {Enter}");
    expect(onCreateFile).not.toHaveBeenCalled();
    expect(input).toBeInTheDocument();

    await user.tab();
    expect(input).toBeInTheDocument();

    await user.clear(input);
    await user.tab();
    await waitFor(() => {
      expect(screen.queryByPlaceholderText("filename.js")).not.toBeInTheDocument();
    });
  });

  it("switches between Explorer and Chat tabs", async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();

    const { rerender } = render(
      <Sidebar
        activeCount={1}
        files={sampleFiles}
        activeFile="main.js"
        onFileSelect={vi.fn()}
        onCreateFile={vi.fn()}
        onDeleteFile={vi.fn()}
        activeTab="files"
        onTabChange={onTabChange}
      >
        <div>Chat panel content</div>
      </Sidebar>,
    );

    expect(screen.getByText("Workspace")).toBeInTheDocument();
    expect(screen.queryByText("Chat panel content")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Chat" }));
    expect(onTabChange).toHaveBeenCalledWith("chat");

    rerender(
      <Sidebar
        activeCount={1}
        files={sampleFiles}
        activeFile="main.js"
        onFileSelect={vi.fn()}
        onCreateFile={vi.fn()}
        onDeleteFile={vi.fn()}
        activeTab="chat"
        onTabChange={onTabChange}
      >
        <div>Chat panel content</div>
      </Sidebar>,
    );

    expect(screen.getByText("Chat panel content")).toBeInTheDocument();
    expect(screen.queryByText("Workspace")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Explorer" }));
    expect(onTabChange).toHaveBeenCalledWith("files");
  });

  it("downloads a zip excluding .keep placeholders without resetting active folder", async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn<(obj: Blob | MediaSource) => string>(() => "blob:livecollab-zip");
    const revokeObjectURL = vi.fn();
    const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
    const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: revokeObjectURL,
    });

    let downloaded: { download: string; href: string } | null = null;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloaded = { download: this.download, href: this.href };
      });

    try {
      renderSidebar();

      await user.click(screen.getByText("src"));
      await user.click(screen.getByRole("button", { name: "Download Project" }));

      await waitFor(() => {
        expect(createObjectURL).toHaveBeenCalledTimes(1);
      });

      const blob = createObjectURL.mock.calls[0][0] as Blob;
      expect(blob).toBeInstanceOf(Blob);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(downloaded).toEqual({
        download: "LiveCollab-project.zip",
        href: "blob:livecollab-zip",
      });
      await waitFor(() => {
        expect(revokeObjectURL).toHaveBeenCalledWith("blob:livecollab-zip");
      });

      const zip = await JSZip.loadAsync(blob);
      expect(Object.keys(zip.files)).toContain("main.js");
      expect(Object.keys(zip.files)).toContain("src/a.ts");
      expect(Object.keys(zip.files)).not.toContain("empty/.keep");
      expect(await zip.file("main.js")?.async("string")).toBe("console.log('hi');");

      await user.click(screen.getByRole("button", { name: "New File" }));
      expect(screen.getByPlaceholderText("src/file.js")).toBeInTheDocument();
    } finally {
      if (originalCreateObjectURL) {
        Object.defineProperty(URL, "createObjectURL", originalCreateObjectURL);
      } else {
        delete (URL as { createObjectURL?: unknown }).createObjectURL;
      }
      if (originalRevokeObjectURL) {
        Object.defineProperty(URL, "revokeObjectURL", originalRevokeObjectURL);
      } else {
        delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL;
      }
    }
  });

  it("shows activeCount and syncing fallback when users are absent", () => {
    renderSidebar({ activeCount: 3 });

    expect(screen.getByText("Participants (3)")).toBeInTheDocument();
    expect(screen.getByText("Syncing users…")).toBeInTheDocument();
  });

  it("renders participant count from users with name and truncated ID fallbacks", () => {
    const users: SidebarUser[] = [
      { id: "abcdef123", name: "Alice", color: "#ff0000" },
      {},
    ];

    renderSidebar({ activeCount: 9, users });

    expect(screen.getByText("Participants (2)")).toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("ID: abcd")).toBeInTheDocument();
    expect(screen.getByText("Anonymous")).toBeInTheDocument();
    expect(screen.getByText("ID: ????")).toBeInTheDocument();
    expect(screen.queryByText("Syncing users…")).not.toBeInTheDocument();
  });
});
