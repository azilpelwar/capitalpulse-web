import type { AppIconName } from '@/design/Icons';

/**
 * Icon for a sector or spending category, chosen by keyword on its NAME.
 * Nothing here is tied to a fixed list from the API: a sector or category the
 * app has never seen simply gets the neutral "other" icon, with no code change.
 * Rules are checked top to bottom; the first match wins, so put the more
 * specific words first.
 */
type IconRule = readonly [pattern: RegExp, icon: AppIconName];

export const OTHER_ENTITY_ICON: AppIconName = 'more';

const SECTOR_RULES: readonly IconRule[] = [
  [/real\s*estate|reit|propert/, 'building'],
  [/cash|money\s*market|savings|deposit|currency/, 'coins'],
  [/bond|fixed\s*income|treasur|debt|gilt/, 'bonds'],
  [/fund|etf|index|diversified|multi[-\s]?asset/, 'funds'],
  [/tech|software|semiconductor|hardware|internet|\bit\b|information/, 'tech'],
  [/financ|bank|insur|capital\s*markets|brokerage/, 'bank'],
  [/energy|oil|gas|petrol|coal|renewable|solar/, 'energy'],
  [/health|pharma|biotech|medical|drug|hospital/, 'health'],
  [/communic|telecom|media|entertainment|broadcast/, 'broadcast'],
  [/utilit|electric|water|power/, 'utilities'],
  [/material|chemical|mining|metal|steel|paper|commodit|gold/, 'materials'],
  [/industr|aerospace|defen[cs]e|machinery|transport|logistic|construction|engineering/, 'industry'],
  [/consumer|retail|staple|discretionary|apparel|food|beverage|auto|leisure|fmcg/, 'bag'],
  [/equit|stock|share/, 'holdings'],
];

const CATEGORY_RULES: readonly IconRule[] = [
  [/grocer|supermarket/, 'basket'],
  [/dining|restaurant|food|coffee|cafe|bar\b|takeout|delivery/, 'dining'],
  [/fuel|gas\s*station|petrol/, 'fuel'],
  [/transport|transit|car\b|auto|taxi|ride|parking|commut/, 'car'],
  [/travel|flight|airline|hotel|vacation|holiday|lodging/, 'plane'],
  [/subscri|streaming|membership|recurring/, 'repeat'],
  [/rent|mortgage|housing|home|furniture|household/, 'home'],
  [/bill|utilit|phone|internet|electric|hydro/, 'utilities'],
  [/health|medical|pharmac|dental|doctor|fitness|gym|wellness/, 'health'],
  [/entertain|movie|music|game|fun|leisure|event/, 'film'],
  [/educat|tuition|school|course|book/, 'education'],
  [/insur/, 'shield'],
  [/fee|interest|tax|charge|penalt/, 'invoice'],
  [/gift|donat|charit/, 'gift'],
  [/income|salary|payroll|paycheque|paycheck|deposit|refund|dividend/, 'income'],
  [/cash|\batm\b/, 'coins'],
  [/people|person\b|friends|family/, 'user'],
  [/transfer|payment|e-?transfer|withdraw/, 'exchange'],
  [/invest|saving/, 'piggy'],
  [/personal|care|beauty|salon/, 'user'],
  [/shop|retail|cloth|apparel|merchandise|electronics/, 'bag'],
];

function pick(rules: readonly IconRule[], name: string | null | undefined): AppIconName {
  const text = String(name ?? '').toLowerCase();
  if (!text.trim()) return OTHER_ENTITY_ICON;
  for (const [pattern, icon] of rules) {
    if (pattern.test(text)) return icon;
  }
  return OTHER_ENTITY_ICON;
}

/** Icon for an investment sector or asset class name ("Information Technology", "ETFs", "Cash"). */
export function sectorIconName(sector: string | null | undefined): AppIconName {
  return pick(SECTOR_RULES, sector);
}

/** Icon for a spending category name or id ("groceries", "Bills & utilities", "Income"). */
export function categoryIconName(category: string | null | undefined): AppIconName {
  return pick(CATEGORY_RULES, category);
}
