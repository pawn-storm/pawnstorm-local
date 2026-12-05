import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import packageJson from "../package.json";
import App from "./App";

describe("App", () => {
  it("shows the title and a board in the starting position", () => {
    const { container } = render(<App />);
    expect(
      screen.getByRole("heading", { name: "Pawnstorm" }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll("[data-square]")).toHaveLength(64);
    expect(container.querySelectorAll("[data-piece]")).toHaveLength(32);
  });

  it("shows the app version in the footer", () => {
    render(<App />);
    expect(screen.getByTestId("app-version")).toHaveTextContent(
      `v${packageJson.version}`,
    );
  });

  it("exposes the board as a region for screen readers", () => {
    const { container } = render(<App />);
    const board = container.querySelector('[data-testid="board"]');
    expect(board).toHaveAttribute("aria-label", "Chess board");
    expect(board).toHaveAttribute("role", "region");
  });
});
