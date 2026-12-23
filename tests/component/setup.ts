import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// jsdom has no canvas, image decoding, font loading or modal dialogs.
HTMLCanvasElement.prototype.getContext = () => null;
vi.stubGlobal("createImageBitmap", async () => ({ width: 4, height: 3, close: () => undefined }));
Object.defineProperty(document, "fonts", { value: { load: async () => [] } });
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

afterEach(cleanup);
