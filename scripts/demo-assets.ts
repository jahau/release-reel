/**
 * Creates the demo: three screenshots of Fernway, a fictional trail conditions board, and the
 * project file that uses them. Everything shown is invented.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { inspectImage } from "../src/core/image.ts";
import { FORMAT, FORMAT_VERSION, type Project } from "../src/core/model.ts";
import { parseProject, serializeProject } from "../src/core/project-file.ts";
import { launch } from "./browser.ts";

const OUT = new URL("../examples/fernway/", import.meta.url);

const CSS = `
  * { box-sizing: border-box; margin: 0 }
  body { width: 1440px; height: 900px; font: 18px/1.45 "Inter Variable", Inter, "Segoe UI", sans-serif;
    color: #22302a; background: #f3f1ea; display: grid; grid-template: 76px 1fr / 250px 1fr }
  header { grid-column: 1 / -1; background: #1f4d3a; color: #fff; display: flex; align-items: center;
    padding: 0 32px; gap: 40px; font-weight: 600 }
  header b { font-size: 25px } header i { margin-left: auto; font-style: normal; opacity: .8; font-weight: 400 }
  nav { background: #e7e4d9; padding: 28px 20px; display: grid; gap: 6px; align-content: start }
  nav span { padding: 11px 14px; border-radius: 8px } nav .on { background: #fff; font-weight: 650 }
  main { padding: 34px 40px; overflow: hidden } h1 { font-size: 32px; margin-bottom: 22px }
  table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 12px; overflow: hidden }
  th, td { text-align: left; padding: 18px 22px; border-bottom: 1px solid #e9e6dc } th { color: #66756d; font-weight: 500 }
  .s { padding: 5px 13px; border-radius: 7px; font-weight: 600; font-size: 16px }
  .open { background: #d9efdc; color: #1c5b34 } .care { background: #fdebc4; color: #7a4d00 } .shut { background: #f8d7d0; color: #8c2718 }
  .cols { display: grid; grid-template-columns: 1.5fr 1fr; gap: 26px } .box { background: #fff; border-radius: 12px; padding: 24px }
  .box h2 { font-size: 20px; margin-bottom: 14px } .box p { margin-bottom: 14px }
  label { display: block; color: #66756d; margin: 18px 0 6px } .in { border: 1px solid #cfd4cd; border-radius: 8px; padding: 13px 16px }
  .btn { display: inline-block; margin-top: 24px; background: #1f4d3a; color: #fff; padding: 13px 26px; border-radius: 8px; font-weight: 600 }`;

const page = (active: string, body: string) => `<!doctype html><meta charset="utf-8"><style>${CSS}</style>
  <header><b>Fernway</b><i>Mossby Valley trails</i></header>
  <nav>${["All trails", "Reports", "New report", "Volunteers", "Settings"]
    .map((n) => `<span class="${n === active ? "on" : ""}">${n}</span>`)
    .join("")}</nav><main>${body}</main>`;

const trails = [
  ["Heron Loop", "4.2 km", "open", "Open", "Dry, one muddy corner", "Today 8:40"],
  ["Old Mill Path", "7.8 km", "care", "Take care", "Loose planks on the bridge", "Today 7:15"],
  ["Granite Ridge", "11.5 km", "shut", "Closed", "Fallen spruce at 6 km", "Yesterday"],
  ["Lantern Woods", "3.1 km", "open", "Open", "Freshly gravelled", "Yesterday"],
  ["Two Lakes Trail", "9.0 km", "open", "Open", "Water high but passable", "Monday"],
  ["Shepherd's Stair", "5.6 km", "care", "Take care", "Ice in the shade before noon", "Monday"],
];

const SCREENS: Record<string, string> = {
  "trail-list": page(
    "All trails",
    `<h1>All trails</h1><table><tr><th>Trail</th><th>Length</th><th>Status</th><th>Latest note</th><th>Updated</th></tr>
    ${trails.map(([n, l, c, s, t, u]) => `<tr><td><b>${n}</b></td><td>${l}</td><td><span class="s ${c}">${s}</span></td><td>${t}</td><td>${u}</td></tr>`).join("")}</table>`,
  ),
  "trail-detail": page(
    "All trails",
    `<h1>Old Mill Path</h1><div class="cols"><div class="box"><h2>Elevation</h2>
    <svg viewBox="0 0 640 300" width="100%"><path d="M0 240 C80 220 110 150 180 160 S280 80 350 90 S470 200 520 170 S600 120 640 140 V300 H0Z" fill="#cfe3d3"/>
    <path d="M0 240 C80 220 110 150 180 160 S280 80 350 90 S470 200 520 170 S600 120 640 140" fill="none" stroke="#1f4d3a" stroke-width="5"/>
    <circle cx="350" cy="90" r="11" fill="#d9822b"/><text x="368" y="74" font-size="20" fill="#22302a">Bridge, 4.1 km</text></svg>
    <h2 style="margin-top:22px">Surface</h2><p>Gravel for the first 3 km, then forest path. Boots recommended after rain.</p></div>
    <div class="box"><h2>Reports</h2><p><span class="s care">Take care</span></p><p><b>Loose planks on the bridge.</b> Two planks move when stepped on. Keep to the left side.</p>
    <p style="color:#66756d">Reported today 7:15 by a volunteer</p><hr style="border:0;border-top:1px solid #e9e6dc;margin:20px 0"><p><b>Path cleared.</b> Branches removed after the storm.</p>
    <p style="color:#66756d">Reported last week</p></div></div>`,
  ),
  "new-report": page(
    "New report",
    `<h1>New report</h1><div class="cols"><div class="box"><label style="margin-top:0">Trail</label><div class="in">Granite Ridge</div>
    <label>Status</label><div class="in"><span class="s shut">Closed</span></div><label>What did you see?</label>
    <div class="in" style="height:150px">Large fallen spruce across the path at 6 km. No safe way around it.</div><span class="btn">Send report</span></div>
    <div class="box"><h2>Works offline</h2><p>Reports written without a signal are kept on the phone and sent when you are back in range.</p>
    <p><b>2 reports</b> are waiting to be sent.</p></div></div>`,
  ),
};

await mkdir(OUT, { recursive: true });
const font = await readFile(
  new URL("../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2", import.meta.url),
);
const browser = await launch();
const assets: Project["assets"] = [];
try {
  const tab = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const [name, html] of Object.entries(SCREENS)) {
    await tab.setContent(html);
    await tab.addStyleTag({
      content: `@font-face { font-family: "Inter Variable"; font-weight: 100 900; src: url(data:font/woff2;base64,${font.toString("base64")}) }`,
    });
    await tab.evaluate(() => document.fonts.ready);
    const png = await tab.screenshot({ path: new URL(`${name}.png`, OUT).pathname });
    assets.push({ id: name, name: `${name}.png`, ...inspectImage(png), data: png.toString("base64") });
  }
} finally {
  await browser.close();
}

const project: Project = {
  format: FORMAT,
  version: FORMAT_VERSION,
  name: "Fernway 1.0",
  aspect: "16:9",
  brand: { background: "#163528", surface: "#21493a", text: "#f6f3e8", accent: "#f2a950" },
  assets,
  scenes: [
    {
      id: "intro",
      type: "title",
      duration: 3,
      transition: { type: "cut", duration: 0.6 },
      eyebrow: "Introducing",
      heading: "Fernway 1.0",
      text: "A trail conditions board that a local club can run itself.",
    },
    {
      id: "list",
      type: "screenshot",
      duration: 4,
      transition: { type: "slide", duration: 0.7 },
      assetId: "trail-list",
      caption: "See which trails are open before you leave home.",
      captionPosition: "bottom",
      frame: "window",
      motion: "zoom-in",
    },
    {
      id: "detail",
      type: "screenshot",
      duration: 4,
      transition: { type: "wipe", duration: 0.7 },
      assetId: "trail-detail",
      caption: "Every trail has its profile, surface and latest reports.",
      captionPosition: "top",
      frame: "window",
      motion: "pan",
    },
    {
      id: "report",
      type: "screenshot",
      duration: 4,
      transition: { type: "fade", duration: 0.6 },
      assetId: "new-report",
      caption: "Volunteers can write reports without a signal.",
      captionPosition: "bottom",
      frame: "window",
      motion: "zoom-out",
    },
    {
      id: "features",
      type: "features",
      duration: 4.5,
      transition: { type: "zoom", duration: 0.6 },
      heading: "Made for small clubs",
      cards: [
        { id: "host", title: "Runs anywhere", text: "One program and one database file." },
        { id: "offline", title: "Works offline", text: "Reports wait on the phone until there is a signal." },
        { id: "open", title: "Open source", text: "Change it to fit your own trails." },
      ],
    },
    {
      id: "outro",
      type: "outro",
      duration: 3,
      transition: { type: "fade", duration: 0.6 },
      heading: "Put your trails online",
      command: "fernway serve --data ./trails.db",
      link: "fernway.example",
    },
  ],
};
const text = serializeProject(project);
parseProject(text);
await mkdir(new URL("../public/demo/", import.meta.url), { recursive: true });
await writeFile(new URL("../public/demo/fernway.reel.json", import.meta.url), text);
console.log(`Demo project written, ${(text.length / 1024).toFixed(0)} kB.`);
