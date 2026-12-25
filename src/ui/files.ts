import { ImportError, fromBase64, inspectImage, toBase64 } from "../core/image.ts";
import { LIMITS } from "../core/limits.ts";
import { newId, type Asset, type Project } from "../core/model.ts";
import { parseProject, serializeProject } from "../core/project-file.ts";
import { FONT, type Picture } from "../core/render.ts";

/** Read an image file. The browser has to be able to decode it, or it is refused. */
export async function importImage(file: File): Promise<Asset> {
  try {
    if (file.size > LIMITS.imageBytes) {
      throw new ImportError(`is larger than ${LIMITS.imageBytes / 1024 / 1024} MB`);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = inspectImage(bytes);
    const asset: Asset = { id: newId(), name: file.name.slice(0, 200), ...info, data: toBase64(bytes) };
    (await decodeAsset(asset)).close();
    return asset;
  } catch (error) {
    throw new ImportError(`${file.name} ${reason(error, "could not be read as an image")}.`);
  }
}

export function decodeAsset(asset: Asset): Promise<ImageBitmap> {
  return createImageBitmap(new Blob([fromBase64(asset.data)], { type: asset.type }));
}

export async function openProject(file: File): Promise<Project> {
  try {
    if (file.size > LIMITS.projectBytes) {
      throw new ImportError(`is larger than ${LIMITS.projectBytes / 1024 / 1024} MB`);
    }
    return parseProject(await file.text());
  } catch (error) {
    throw new ImportError(`${file.name} ${reason(error, "could not be read")}.`);
  }
}

const reason = (error: unknown, fallback: string) =>
  error instanceof ImportError ? error.message : fallback;

export function fileName(project: Project, extension: string): string {
  const base = project.name.normalize("NFKD").replace(/[^\w-]+/g, "-").replace(/^[-_]+|[-_]+$/g, "");
  return `${base.toLowerCase().slice(0, 60) || "reel"}.${extension}`;
}

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function saveProject(project: Project): void {
  const blob = new Blob([serializeProject(project)], { type: "application/json" });
  download(blob, fileName(project, "reel.json"));
}

/** Decoded pictures for a project, reusing the ones that are already decoded. */
export async function decodeAssets(
  assets: Asset[],
  known: ReadonlyMap<string, Picture>,
): Promise<Map<string, Picture>> {
  const entries = await Promise.all(
    assets.map(async (a): Promise<[string, Picture] | null> => {
      const picture = known.get(a.id) ?? (await decodeAsset(a).catch(() => null));
      return picture ? [a.id, picture] : null;
    }),
  );
  return new Map(entries.filter((e) => e !== null));
}

/** Canvas text does not wait for fonts, so load what the project's characters need. */
export async function loadFonts(project: Project): Promise<void> {
  const text = JSON.stringify(project.scenes) + "Choose a screenshot for this scene";
  await document.fonts.load(`600 40px ${FONT}`, [...new Set(text)].join(""));
}
