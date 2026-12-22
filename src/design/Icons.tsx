import type { CSSProperties } from 'react';
import type { IconType } from 'react-icons';
import {
  LiaArrowDownSolid,
  LiaArrowLeftSolid,
  LiaArrowRightSolid,
  LiaArrowUpSolid,
  LiaBellSolid,
  LiaBoltSolid,
  LiaBriefcaseSolid,
  LiaCalendarSolid,
  LiaChartBarSolid,
  LiaChartLineSolid,
  LiaCheckSolid,
  LiaChevronDownSolid,
  LiaClockSolid,
  LiaCogSolid,
  LiaCommentDotsSolid,
  LiaCommentsSolid,
  LiaDollarSignSolid,
  LiaDownloadSolid,
  LiaEditSolid,
  LiaEnvelopeSolid,
  LiaExchangeAltSolid,
  LiaExclamationCircleSolid,
  LiaExclamationTriangleSolid,
  LiaExternalLinkAltSolid,
  LiaFileAltSolid,
  LiaFileCsvSolid,
  LiaFilterSolid,
  LiaGlobeSolid,
  LiaLinkSolid,
  LiaLockSolid,
  LiaMagicSolid,
  LiaMoonSolid,
  LiaPaperPlaneSolid,
  LiaPiggyBankSolid,
  LiaPlusSolid,
  LiaReceiptSolid,
  LiaRobotSolid,
  LiaSaveSolid,
  LiaSearchSolid,
  LiaSortSolid,
  LiaSpinnerSolid,
  LiaStopSolid,
  LiaSunSolid,
  LiaSyncSolid,
  LiaTachometerAltSolid,
  LiaExpandSolid,
  LiaTimesSolid,
  LiaTrashSolid,
  LiaUniversitySolid,
  LiaUserSolid,
  LiaUsersSolid,
  LiaWalletSolid,
  LiaEyeSolid,
  LiaEyeSlashSolid,
  LiaDesktopSolid,
  LiaMicrochipSolid,
  LiaShoppingBagSolid,
  LiaHeartbeatSolid,
  LiaIndustrySolid,
  LiaLightbulbSolid,
  LiaBuildingSolid,
  LiaCubesSolid,
  LiaBroadcastTowerSolid,
  LiaLayerGroupSolid,
  LiaCoinsSolid,
  LiaShoppingBasketSolid,
  LiaUtensilsSolid,
  LiaCarSolid,
  LiaHomeSolid,
  LiaRedoSolid,
  LiaPlaneSolid,
  LiaHandHoldingUsdSolid,
  LiaEllipsisHSolid,
  LiaGraduationCapSolid,
  LiaFilmSolid,
  LiaGiftSolid,
  LiaShieldAltSolid,
  LiaFileInvoiceDollarSolid,
  LiaGasPumpSolid,
  LiaLandmarkSolid,
  LiaBellSlashSolid,
} from 'react-icons/lia';

/** Semantic icon names → Icons8 Line Awesome (react-icons/lia). */
const ICON_MAP = {
  pulse: LiaChartLineSolid,
  sync: LiaSyncSolid,
  chat: LiaCommentsSolid,
  group: LiaUsersSolid,
  wallet: LiaWalletSolid,
  receipt: LiaReceiptSolid,
  globe: LiaGlobeSolid,
  lock: LiaLockSolid,
  spark: LiaMagicSolid,
  check: LiaCheckSolid,
  mail: LiaEnvelopeSolid,
  bolt: LiaBoltSolid,
  // Nav / app chrome
  overview: LiaTachometerAltSolid,
  holdings: LiaChartLineSolid,
  brokers: LiaLinkSolid,
  bank: LiaUniversitySolid,
  family: LiaUsersSolid,
  settings: LiaCogSolid,
  chart: LiaChartBarSolid,
  exchange: LiaExchangeAltSolid,
  piggy: LiaPiggyBankSolid,
  plus: LiaPlusSolid,
  trash: LiaTrashSolid,
  spinner: LiaSpinnerSolid,
  comment: LiaCommentDotsSolid,
  // App interior
  search: LiaSearchSolid,
  external: LiaExternalLinkAltSolid,
  filter: LiaFilterSolid,
  edit: LiaEditSolid,
  close: LiaTimesSolid,
  alert: LiaExclamationCircleSolid,
  chevronDown: LiaChevronDownSolid,
  file: LiaFileAltSolid,
  csv: LiaFileCsvSolid,
  briefcase: LiaBriefcaseSolid,
  sort: LiaSortSolid,
  arrowUp: LiaArrowUpSolid,
  arrowDown: LiaArrowDownSolid,
  user: LiaUserSolid,
  arrowRight: LiaArrowRightSolid,
  arrowLeft: LiaArrowLeftSolid,
  expand: LiaExpandSolid,
  send: LiaPaperPlaneSolid,
  stop: LiaStopSolid,
  bell: LiaBellSolid,
  save: LiaSaveSolid,
  download: LiaDownloadSolid,
  warning: LiaExclamationTriangleSolid,
  clock: LiaClockSolid,
  calendar: LiaCalendarSolid,
  dollar: LiaDollarSignSolid,
  bot: LiaRobotSolid,
  sun: LiaSunSolid,
  moon: LiaMoonSolid,
  eye: LiaEyeSolid,
  eyeOff: LiaEyeSlashSolid,
  monitor: LiaDesktopSolid,
  more: LiaEllipsisHSolid,
  mute: LiaBellSlashSolid,
  // Sector and category markers (CategoryIcon / SectorIcon pick these by keyword)
  tech: LiaMicrochipSolid,
  energy: LiaBoltSolid,
  bag: LiaShoppingBagSolid,
  health: LiaHeartbeatSolid,
  industry: LiaIndustrySolid,
  utilities: LiaLightbulbSolid,
  building: LiaBuildingSolid,
  materials: LiaCubesSolid,
  broadcast: LiaBroadcastTowerSolid,
  funds: LiaLayerGroupSolid,
  coins: LiaCoinsSolid,
  bonds: LiaLandmarkSolid,
  basket: LiaShoppingBasketSolid,
  dining: LiaUtensilsSolid,
  car: LiaCarSolid,
  fuel: LiaGasPumpSolid,
  home: LiaHomeSolid,
  repeat: LiaRedoSolid,
  plane: LiaPlaneSolid,
  income: LiaHandHoldingUsdSolid,
  education: LiaGraduationCapSolid,
  film: LiaFilmSolid,
  gift: LiaGiftSolid,
  shield: LiaShieldAltSolid,
  invoice: LiaFileInvoiceDollarSolid,
} satisfies Record<string, IconType>;

export type AppIconName = keyof typeof ICON_MAP;

interface AppIconProps {
  name: AppIconName;
  color?: string;
  size?: number;
  style?: CSSProperties;
  className?: string;
}

/**
 * Line Awesome icon sized for CapitalPulse wells.
 * Prefer this over hand-drawn SVGs or mixed Lucide fills.
 */
export function AppIcon({ name, color, size = 18, style, className }: AppIconProps) {
  const Icon = ICON_MAP[name];
  if (!Icon) return null;

  return (
    <Icon
      size={size}
      color={color}
      style={{ flexShrink: 0, ...style }}
      className={className}
      aria-hidden
    />
  );
}

export { ICON_MAP };
