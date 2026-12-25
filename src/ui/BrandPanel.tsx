import type { Brand } from "../core/model.ts";
import { BRAND_PRESETS } from "../core/templates.ts";

const FIELDS: { key: keyof Brand; label: string }[] = [
  { key: "background", label: "Background" },
  { key: "surface", label: "Cards" },
  { key: "text", label: "Text" },
  { key: "accent", label: "Accent" },
];

/** WCAG contrast ratio of two #rrggbb colors. */
export function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r = 0, g = 0, blue = 0] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
  };
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

interface Props {
  brand: Brand;
  onChange: (brand: Brand, key?: string) => void;
}

export function BrandPanel({ brand, onChange }: Props) {
  const weak = Math.min(contrast(brand.text, brand.background), contrast(brand.text, brand.surface)) < 4.5;
  return (
    <section>
      <h2>Brand colors</h2>
      <div className="grid2">
        {FIELDS.map(({ key, label }) => (
          <label key={key} className="color">
            <input
              type="color"
              value={brand[key]}
              onChange={(e) => onChange({ ...brand, [key]: e.target.value }, `brand.${key}`)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {weak && <p className="hint warn">The text is hard to read on these colors.</p>}
      <div className="grid2">
        {BRAND_PRESETS.map((p) => (
          <button key={p.name} onClick={() => onChange({ ...p.brand })}>
            {p.name}
          </button>
        ))}
      </div>
    </section>
  );
}
