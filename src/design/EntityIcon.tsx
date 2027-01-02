import { AppIcon, type AppIconName } from '@/design/Icons';
import { dataColorVar, dataTintVar, type DataSlot } from '@/design/dataColors';
import { categoryIconName, OTHER_ENTITY_ICON, sectorIconName } from '@/design/entityIcons';

export type EntityIconSize = 'sm' | 'md' | 'lg' | 'text';

const SIZES: Record<EntityIconSize, { box: number | string; glyph: number | string; radius: number | string; letter: number | string }> = {
  sm: { box: 18, glyph: 11, radius: 5, letter: 10 },
  md: { box: 22, glyph: 13, radius: 6, letter: 12 },
  lg: { box: 32, glyph: 18, radius: 8, letter: 15 },
  /** Grows with the text around it. */
  text: { box: '1.9em', glyph: '1.1em', radius: '0.5em', letter: '0.95em' },
};

interface EntityIconProps {
  /** Sector or category name; picks the icon by keyword, "other" icon when unknown. */
  name: string | null | undefined;
  /**
   * Data colour slot of this entity, from `createDataColorScale(...).slot(name)`.
   * Leave it out (or pass "other") for the neutral grey marker.
   */
  slot?: DataSlot;
  size?: EntityIconSize;
  className?: string;
}

interface MarkerProps extends Omit<EntityIconProps, 'name'> {
  icon: AppIconName;
  /** Shown instead of the icon. */
  letter?: string;
}

/**
 * Icon in a tinted well, coloured with the entity's data colour. Decorative:
 * always put the entity's name next to it (never colour alone).
 */
function EntityMarker({ icon, letter, slot = 'other', size = 'md', className = '' }: MarkerProps) {
  const s = SIZES[size];
  return (
    <span
      aria-hidden="true"
      data-slot={slot}
      data-icon={letter ? 'letter' : icon}
      className={`inline-flex shrink-0 items-center justify-center align-middle ${className}`}
      style={{
        width: s.box,
        height: s.box,
        borderRadius: s.radius,
        background: dataTintVar(slot),
        color: dataColorVar(slot),
      }}
    >
      {letter ? (
        <span className="font-medium leading-none" style={{ fontSize: s.letter }}>
          {letter}
        </span>
      ) : (
        <AppIcon name={icon} size={s.glyph} color="currentColor" />
      )}
    </span>
  );
}

/** Marker for an investment sector or asset class. */
export function SectorIcon({ name, ...rest }: EntityIconProps) {
  return <EntityMarker icon={sectorIconName(name)} {...rest} />;
}

interface CategoryIconProps extends EntityIconProps {
  /** The category's own icon. Left out for one the user added: then its name decides. */
  icon?: AppIconName | null;
}

/**
 * Marker for a spending category. A name no rule knows shows its first
 * letter, so two of the user's own categories never look the same by accident.
 */
export function CategoryIcon({ name, icon, ...rest }: CategoryIconProps) {
  const shown = icon ?? categoryIconName(name);
  const letter = !icon && shown === OTHER_ENTITY_ICON ? Array.from((name ?? '').trim())[0]?.toUpperCase() : undefined;
  return <EntityMarker icon={shown} letter={letter} {...rest} />;
}
