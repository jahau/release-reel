import { ImportError, fromBase64, inspectImage } from "./image.ts";
import { LIMITS } from "./limits.ts";
import { FORMAT, FORMAT_VERSION, projectSchema, type Project } from "./model.ts";
import { totalDuration } from "./timeline.ts";

/** Upgrades from version N to N + 1, keyed by N. Version 1 is the first format. */
const MIGRATIONS: Record<number, (doc: Record<string, unknown>) => Record<string, unknown>> = {};

export function serializeProject(project: Project): string {
  return JSON.stringify(project, null, 2) + "\n";
}

/** Parse and validate a saved project. Throws ImportError with a message for the user. */
export function parseProject(text: string): Project {
  if (text.length > LIMITS.projectBytes) {
    throw new ImportError(`is larger than ${LIMITS.projectBytes / 1024 / 1024} MB`);
  }
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new ImportError("is not valid JSON");
  }
  if (typeof doc !== "object" || doc === null || !("format" in doc) || doc.format !== FORMAT) {
    throw new ImportError("is not a Release Reel project");
  }
  let current = doc as Record<string, unknown>;
  const version = current.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    throw new ImportError("has no valid format version");
  }
  if (version > FORMAT_VERSION) {
    throw new ImportError(
      `was saved by a newer Release Reel (format ${version}; this one reads up to ${FORMAT_VERSION})`,
    );
  }
  for (let v = version; v < FORMAT_VERSION; v++) {
    const migrate = MIGRATIONS[v];
    if (!migrate) throw new ImportError(`uses format ${version}, which cannot be upgraded`);
    current = migrate(current);
  }
  const result = projectSchema.safeParse(current);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.map(String).join(".") || "the file";
    throw new ImportError(`has an invalid value in ${where}`);
  }
  const project = result.data;
  unique(project.scenes, "scene");
  unique(project.assets, "asset");
  const assets = new Set(project.assets.map((a) => a.id));
  for (const scene of project.scenes) {
    if (scene.type === "features") unique(scene.cards, "card");
    if (scene.type === "screenshot" && scene.assetId && !assets.has(scene.assetId)) {
      throw new ImportError("refers to a screenshot that is not in the file");
    }
  }
  if (totalDuration(project) > LIMITS.totalSeconds) {
    throw new ImportError(`is longer than ${LIMITS.totalSeconds} seconds`);
  }
  for (const asset of project.assets) checkAsset(asset);
  return project;
}

function unique(items: { id: string }[], what: string): void {
  if (new Set(items.map((i) => i.id)).size !== items.length) {
    throw new ImportError(`has duplicate ${what} IDs`);
  }
}

/** The stored type and size must match the actual image bytes. */
function checkAsset(asset: Project["assets"][number]): void {
  let bytes: Uint8Array;
  try {
    bytes = fromBase64(asset.data);
  } catch {
    throw new ImportError(`contains a damaged screenshot (${asset.name})`);
  }
  const info = inspectImage(bytes);
  if (info.type !== asset.type || info.width !== asset.width || info.height !== asset.height) {
    throw new ImportError(`contains a screenshot that does not match its description (${asset.name})`);
  }
}
