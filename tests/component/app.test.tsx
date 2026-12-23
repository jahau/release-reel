import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/ui/App.tsx";
import { parseProject, serializeProject } from "../../src/core/project-file.ts";
import { createProject } from "../../src/core/templates.ts";
import { contrast } from "../../src/ui/BrandPanel.tsx";
import { png } from "../helpers.ts";

const shot = (name: string) => new File([new Uint8Array(png(4, 3))], name, { type: "image/png" });
const clips = () => within(screen.getByRole("navigation", { name: "Timeline" })).getAllByRole("button");
const health = (body: object) =>
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify(body), { status: 200 }));

beforeEach(() => health({ ffmpeg: "6.1", mp4: true, gif: true }));
afterEach(() => vi.restoreAllMocks());

describe("editor", () => {
  it("imports three screenshots into the waiting scenes", async () => {
    render(<App />);
    expect(screen.getAllByText("No image yet")).toHaveLength(3);
    const files = [shot("a.png"), shot("b.png"), shot("c.png")];
    await userEvent.upload(screen.getByTestId("image-input"), files);
    await screen.findByText("Imported 3 screenshots.");
    expect(screen.queryByText("No image yet")).toBeNull();
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
  });

  it("explains why a file was refused and keeps the good ones", async () => {
    render(<App />);
    const fake = new File(["<svg onload='x'/>"], "logo.png", { type: "image/png" });
    await userEvent.upload(screen.getByTestId("image-input"), [shot("a.png"), fake]);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("logo.png is not a readable PNG, JPEG or WebP image.");
    expect(screen.getAllByText("No image yet")).toHaveLength(2);
  });

  it("edits text, and undo restores it in one step", async () => {
    render(<App />);
    const headline = screen.getByLabelText("Headline");
    await userEvent.clear(headline);
    await userEvent.type(headline, "Hello");
    expect(clips()[0]?.textContent).toContain("Hello");
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(clips()[0]?.textContent).toContain("Project name");
  });

  it("adds, moves, duplicates and deletes scenes", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Closing" }));
    expect(clips()).toHaveLength(7);
    expect(clips()[1]?.getAttribute("aria-current")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "Move earlier" }));
    expect(clips()[0]?.textContent).toContain("Closing");
    await userEvent.click(screen.getByRole("button", { name: "Duplicate" }));
    expect(clips()).toHaveLength(8);
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(clips()).toHaveLength(7);
  });

  it("edits feature cards", async () => {
    render(<App />);
    const features = clips().find((c) => c.textContent?.includes("Feature cards"));
    if (features) await userEvent.click(features);
    await userEvent.click(screen.getByRole("button", { name: "Add card" }));
    expect(screen.getAllByRole("group")).toHaveLength(4);
    await userEvent.click(screen.getByRole("button", { name: "Remove card 1" }));
    expect(screen.getAllByRole("group")).toHaveLength(3);
  });

  it("saves a project that opens again", async () => {
    let saved: Blob | undefined;
    URL.createObjectURL = (blob: Blob) => ((saved = blob), "blob:x");
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const { unmount } = render(<App />);
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Saved reel" } });
    await userEvent.click(screen.getByRole("button", { name: "Save project" }));
    expect(screen.queryByText("Unsaved changes")).toBeNull();
    const text = (await saved?.text()) ?? "";
    expect(parseProject(text).name).toBe("Saved reel");
    unmount();
    render(<App />);
    await userEvent.upload(screen.getByTestId("project-input"), new File([text], "x.reel.json"));
    await waitFor(() => expect(screen.getByDisplayValue("Saved reel")).toBeTruthy());
  });

  it("keeps the current project when a file is refused or the user declines", async () => {
    render(<App />);
    const input = screen.getByTestId("project-input");
    await userEvent.upload(input, new File(["{}"], "x.json"));
    expect((await screen.findByRole("alert")).textContent).toContain("x.json is not a Release Reel project.");
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "Mine" } });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const other = serializeProject({ ...createProject(), name: "Other" });
    await userEvent.upload(input, new File([other], "y.json"));
    expect(confirm).toHaveBeenCalled();
    expect(screen.getByDisplayValue("Mine")).toBeTruthy();
  });
});

describe("export dialog", () => {
  const open = async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Export" }));
  };

  it("does not export while a screenshot is missing", async () => {
    await open();
    expect((await screen.findByRole("alert")).textContent).toContain("no image yet");
    expect(screen.getByRole("button", { name: "Start export" })).toHaveProperty("disabled", true);
  });

  it("says when FFmpeg is missing", async () => {
    health({ ffmpeg: null, mp4: false, gif: false });
    await open();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("FFmpeg was not found"));
  });
});

it("measures contrast", () => {
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
  expect(contrast("#777777", "#777777")).toBe(1);
});
