import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("merges class names and resolves Tailwind conflicts", () => {
    // Arrange & Act
    const result = cn("px-2 py-1", false && "hidden", "px-4");

    // Assert
    expect(result).toBe("py-1 px-4");
  });
});