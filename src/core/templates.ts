import { FORMAT, FORMAT_VERSION, newId, type Brand, type Project, type Scene, type SceneOf, type SceneType } from "./model.ts";

export const DEFAULT_BRAND: Brand = {
  background: "#101418",
  surface: "#1d242b",
  text: "#f4f6f8",
  accent: "#ffb454",
};

export const BRAND_PRESETS: { name: string; brand: Brand }[] = [
  { name: "Night amber", brand: DEFAULT_BRAND },
  { name: "Paper", brand: { background: "#f6f4ee", surface: "#ffffff", text: "#1e2a26", accent: "#0b7a5b" } },
  { name: "Harbour", brand: { background: "#0d2438", surface: "#17354f", text: "#eef6fb", accent: "#5cd0e6" } },
  { name: "Plum", brand: { background: "#2a1230", surface: "#3d1f45", text: "#fbf1fa", accent: "#ff8fa3" } },
];

type Fields<T extends SceneType> = Partial<Omit<SceneOf<T>, "id" | "type">>;

export function createScene<T extends SceneType>(type: T, fields: Fields<T> = {}): SceneOf<T> {
  const defaults: { [K in SceneType]: Omit<SceneOf<K>, "id"> } = {
    title: {
      type: "title",
      duration: 3,
      transition: { type: "fade", duration: 0.6 },
      eyebrow: "",
      heading: "Your headline",
      text: "",
    },
    screenshot: {
      type: "screenshot",
      duration: 4,
      transition: { type: "slide", duration: 0.6 },
      assetId: null,
      caption: "",
      captionPosition: "bottom",
      frame: "window",
      motion: "zoom-in",
    },
    features: {
      type: "features",
      duration: 5,
      transition: { type: "fade", duration: 0.6 },
      heading: "What's new",
      cards: [{ id: newId(), title: "First feature", text: "Say what it does in one line." }],
    },
    outro: {
      type: "outro",
      duration: 3,
      transition: { type: "fade", duration: 0.6 },
      heading: "Try it today",
      command: "",
      link: "",
    },
  };
  const scene: unknown = { ...defaults[type], ...fields, id: newId() };
  return scene as SceneOf<T>;
}

const card = (title: string, text: string) => ({ id: newId(), title, text });

export interface Template {
  id: string;
  name: string;
  description: string;
  scenes: () => Scene[];
}

export const TEMPLATES: Template[] = [
  {
    id: "project-launch",
    name: "Project launch",
    description: "Introduce a new project: what it is, three screenshots, key features, where to get it.",
    scenes: () => [
      createScene("title", { eyebrow: "Introducing", heading: "Project name", text: "One sentence on what it does and for whom." }),
      createScene("screenshot", { caption: "Show the first thing people see." }),
      createScene("screenshot", { caption: "Show the main task being done.", motion: "pan" }),
      createScene("screenshot", { caption: "Show the result.", motion: "zoom-out" }),
      createScene("features", {
        heading: "Why use it",
        cards: [
          card("First benefit", "Say it in one line."),
          card("Second benefit", "Say it in one line."),
          card("Third benefit", "Say it in one line."),
        ],
      }),
      createScene("outro", { heading: "Get started", command: "npm install your-project", link: "github.com/you/your-project" }),
    ],
  },
  {
    id: "release-update",
    name: "Release update",
    description: "Announce a new version: version number, what changed, one or two screenshots.",
    scenes: () => [
      createScene("title", { eyebrow: "Version 1.1", heading: "Project name", text: "The headline change of this release." }),
      createScene("features", {
        heading: "What's new",
        cards: [card("Added", "The new feature."), card("Improved", "What got better."), card("Fixed", "The bug that is gone.")],
      }),
      createScene("screenshot", { caption: "The new feature in use." }),
      createScene("screenshot", { caption: "Another change worth seeing.", transition: { type: "wipe", duration: 0.6 } }),
      createScene("outro", { heading: "Upgrade now", link: "github.com/you/your-project/releases" }),
    ],
  },
  {
    id: "quick-teaser",
    name: "Quick teaser",
    description: "About eight seconds for a README or a social post.",
    scenes: () => [
      createScene("title", { heading: "Project name", text: "What it does.", duration: 2 }),
      createScene("screenshot", { caption: "The one screen that explains it.", transition: { type: "zoom", duration: 0.5 } }),
      createScene("outro", { heading: "Try it", link: "github.com/you/your-project", duration: 2 }),
    ],
  },
];

export function createProject(templateId = "project-launch"): Project {
  const template = TEMPLATES.find((t) => t.id === templateId) ?? TEMPLATES[0];
  return {
    format: FORMAT,
    version: FORMAT_VERSION,
    name: "Untitled reel",
    aspect: "16:9",
    brand: { ...DEFAULT_BRAND },
    assets: [],
    scenes: template ? template.scenes() : [createScene("title")],
  };
}
