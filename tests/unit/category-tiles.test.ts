import { describe, expect, it } from "vitest";
import { CATEGORY_ICONS } from "@/components/room/category-tiles";
import { CATEGORIES } from "@/data/questions";

// The icons of the new game's categories (category-tiles, charge 2 of the audit in context/changes/category-tiles/
// change.md): a category with no icon is a red test, never an empty place in its tile. The oracle is the question base's
// list of categories (CATEGORIES) and the colours that reach 3:1 as an icon on its circle over the tile (plan.md,
// measured 02.12.2026 with scripts/contrast.mjs), written out here by hand, not read from the module under test.
const PASSING_COLOURS = [1, 2, 4, 6, 7, 9, 10, 11, 12, 13, 14, 15, 17, 20];

const ids = CATEGORIES.map(({ id }) => id);
const entries = Object.entries(CATEGORY_ICONS);

// The players' colour of a tone, when it is the icon in text-chart-N on a circle of bg-chart-N/15 of the same N (the
// pair scripts/contrast.mjs measures), or null for any other tone.
function toneColour(tone: string): number | null {
  const match = /^text-chart-(\d+) bg-chart-(\d+)\/15$/.exec(tone);
  if (!match || match[1] !== match[2]) return null;
  return Number(match[1]);
}

describe("CATEGORY_ICONS, the icon and colour of each category's tile", () => {
  it.each(ids)("%s has an icon and a colour", (id) => {
    expect(Object.hasOwn(CATEGORY_ICONS, id)).toBe(true);
    const look = CATEGORY_ICONS[id];
    // A lucide icon is a React component (forwardRef: an object with a render function).
    expect(look.icon).toBeTruthy();
    expect(toneColour(look.tone), look.tone).not.toBeNull();
  });

  it("has no id outside the base's categories", () => {
    expect(entries.map(([id]) => id).filter((id) => !(ids as readonly string[]).includes(id))).toEqual([]);
  });

  it("gives each category a colour of its own, from those that pass on the circle", () => {
    const colours = entries.map(([, look]) => toneColour(look.tone));

    expect(colours.filter((colour) => colour === null || !PASSING_COLOURS.includes(colour))).toEqual([]);
    expect(new Set(colours).size).toBe(colours.length);
  });
});
