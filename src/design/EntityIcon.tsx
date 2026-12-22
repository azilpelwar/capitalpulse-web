import { AppIcon, type AppIconName } from '@/design/Icons';
import { dataColorVar, dataTintVar, type DataSlot } from '@/design/dataColors';
import { categoryIconName, sectorIconName } from '@/design/entityIcons';

export type EntityIconSize = 'sm' | 'md' | 'lg';

const SIZES: Record<EntityIconSize, { box: number; glyph: number; radius: number }> = {
  sm: { box: 18, glyph: 11, radius: 5 },
  md: { box: 22, glyph: 13, radius: 6 },
  lg: { box: 32, glyph: 18, radius: 8 },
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
}

/**
 * Icon in a tinted well, coloured with the entity's data colour. Decorative:
 * always put the entity's name next to it (never colour alone).
 */
function EntityMarker({ icon, slot = 'other', size = 'md', className = '' }: MarkerProps) {
  const s = SIZES[size];
  return (
    <span
      aria-hidden="true"
      data-slot={slot}
      data-icon={icon}
      className={`inline-flex shrink-0 items-center justify-center align-middle ${className}`}
      style={{
        width: s.box,
        height: s.box,
        borderRadius: s.radius,
        background: dataTintVar(slot),
        color: dataColorVar(slot),
      }}
    >
      <AppIcon name={icon} size={s.glyph} color="currentColor" />
    </span>
  );
}

/** Marker for an investment sector or asset class. */
export function SectorIcon({ name, ...rest }: EntityIconProps) {
  return <EntityMarker icon={sectorIconName(name)} {...rest} />;
}

/** Marker for a spending category. */
export function CategoryIcon({ name, ...rest }: EntityIconProps) {
  return <EntityMarker icon={categoryIconName(name)} {...rest} />;
}
