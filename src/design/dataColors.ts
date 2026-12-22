/**
 * Stable categorical colour slots for charts, legends and category / sector markers.
 *
 * Rules (design_system.md, "Data colours"):
 * - Slots are handed out in the fixed order `--cp-data-1..8`, one per entity, never cycled.
 * - The 9th entity onwards folds into "other" (neutral grey).
 * - Colour follows the entity, not its rank: build the scale ONCE from the full,
 *   unfiltered list and keep using it after filtering, so survivors are not repainted.
 */
export const DATA_SLOT_COUNT = 8;

export type DataSlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 'other';

/** Entity keys compare case- and whitespace-insensitively ("Technology " === "technology"). */
export function normalizeDataKey(key: string | null | undefined): string {
  return String(key ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** CSS colour for a slot; follows the theme because it is a `--cp-*` variable. */
export function dataColorVar(slot: DataSlot): string {
  return slot === 'other' ? 'var(--cp-data-other)' : `var(--cp-data-${slot})`;
}

/** Soft tint of a slot colour for icon wells and tile fills. */
export function dataTintVar(slot: DataSlot, percent = 16): string {
  return `color-mix(in srgb, ${dataColorVar(slot)} ${percent}%, transparent)`;
}

export interface DataColorScale {
  /** Slot of an entity; "other" for anything that was not in the list or came 9th or later. */
  slot(key: string | null | undefined): DataSlot;
  /** `var(--cp-data-n)` for an entity. */
  color(key: string | null | undefined): string;
  /** Tinted fill for an entity's icon well. */
  tint(key: string | null | undefined, percent?: number): string;
  /** True when the entity has its own colour (is not folded into "other"). */
  has(key: string | null | undefined): boolean;
  /** Normalised keys that own a slot, in slot order. */
  keys: readonly string[];
}

/**
 * Assign slots to entities in the order given. Pass every entity the screen can
 * show (not the filtered subset) in a deterministic order, e.g. largest first as
 * computed from unfiltered data. Duplicates and empty keys are ignored.
 */
export function createDataColorScale(
  entityKeys: readonly (string | null | undefined)[],
): DataColorScale {
  const slots = new Map<string, DataSlot>();
  for (const raw of entityKeys) {
    const key = normalizeDataKey(raw);
    if (!key || slots.has(key)) continue;
    if (slots.size >= DATA_SLOT_COUNT) break;
    slots.set(key, (slots.size + 1) as DataSlot);
  }
  const slot = (key: string | null | undefined): DataSlot =>
    slots.get(normalizeDataKey(key)) ?? 'other';
  return {
    slot,
    color: (key) => dataColorVar(slot(key)),
    tint: (key, percent) => dataTintVar(slot(key), percent),
    has: (key) => slots.has(normalizeDataKey(key)),
    keys: [...slots.keys()],
  };
}

export interface FoldedSeries<T> {
  /** Entities that keep their own colour, in the order given. */
  items: T[];
  /** Everything past the limit, to be drawn as one neutral "Other" series. Empty when nothing folds. */
  other: T[];
}

/** Split a series list into the first `limit` entities and the rest (the "Other" bucket). */
export function foldSeries<T>(items: readonly T[], limit = DATA_SLOT_COUNT): FoldedSeries<T> {
  return { items: items.slice(0, limit), other: items.slice(limit) };
}
