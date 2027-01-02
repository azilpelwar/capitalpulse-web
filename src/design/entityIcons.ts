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

/**
 * For names people type themselves. Every word is matched from its start, so
 * "Parents" is not "rent" and "Carpets" is not "pets".
 */
const CATEGORY_RULES: readonly IconRule[] = [
  [/\b(pets?|dogs?|cats?|vet|vets|veterinar\w*|puppy|kitten|aquarium)\b/, 'paw'],
  [/\b(baby|babies|diapers?|infant|newborn)\b/, 'baby'],
  [/\b(child\w*|kids?|daycare|nanny|babysit\w*|toys?|son|daughter)\b/, 'child'],
  [/\b(educat\w*|tuition|schools?|college|university|courses?|class(es)?|lessons?|training|exams?|student)\b/, 'education'],
  [/\b(wedding|marriage|engagement|jewel\w*)\b/, 'ring'],
  [/\b(gifts?|presents?)\b/, 'gift'],
  [/\b(birthdays?|party|parties|celebrat\w*|festivals?|diwali|christmas|xmas|eid)\b/, 'cake'],
  [/\b(donat\w*|charit\w*|ngo|fundrais\w*)\b/, 'donate'],
  [/\b(church|temple|mosque|synagogue|gurdwara|pooja|puja|religio\w*|tithe|worship|prayers?)\b/, 'worship'],
  [/\b(grocer\w*|supermarkets?|vegetables?|fruits?|milk|meat|butcher|costco)\b/, 'basket'],
  [/\b(coffee|cafes?|tea|bubble tea)\b/, 'coffee'],
  [/\b(alcohol|beer|wine|liquor|bars?|pubs?|drinks?|nightlife|clubbing)\b/, 'drinks'],
  [/\b(dining|dinner|lunch|lunches|breakfast|brunch|restaurants?|food|takeout|take-?away|snacks?|eating|meals?|pizza|canteen)\b/, 'dining'],
  [/\b(parking|tolls?)\b/, 'parking'],
  [/\b(fuel|gas station|gasoline|gas(?! bill)|petrol|diesel|ev charging|charging)\b/, 'fuel'],
  [/\b(bike|bikes|bicycles?|cycling|scooter)\b/, 'bicycle'],
  [/\b(transit|transport\w*|bus|buses|train|trains|metro|subway|commut\w*|presto)\b/, 'bus'],
  [/\b(cars?|auto|automobile|vehicles?|taxis?|cabs?|rides?|rideshare|uber|lyft|mechanic|motorcycle)\b/, 'car'],
  [/\b(moving|movers|shipping|courier|postage|deliver\w*|freight)\b/, 'truck'],
  [/\b(hotels?|lodging|airbnb|hostel|accommodation)\b/, 'bed'],
  [/\b(vacations?|holidays?|beach|resort|getaway)\b/, 'beach'],
  [/\b(travel\w*|trips?|flights?|airlines?|airfare|visas?|passport|immigration)\b/, 'plane'],
  [/\b(insur\w*|warranty|protection)\b/, 'shield'],
  [/\b(renovat\w*|repairs?|maintenance|tools?|hardware|diy|plumb\w*|handyman)\b/, 'tools'],
  [/\b(garden\w*|plants?|lawn|flowers?|landscap\w*|farm\w*)\b/, 'seedling'],
  [/\b(furni\w*|household|decor\w*|appliances?|kitchen|cleaning|carpets?)\b/, 'couch'],
  [/\b(rent|rental|mortgage|housing|house|home|condo|strata|property|apartment)\b/, 'home'],
  [/\b(phones?|mobile|cell)\b/, 'phone'],
  [/\b(internet|wi-?fi|broadband)\b/, 'wifi'],
  [/\b(bills?|utilit\w*|electric\w*|hydro|water|power|heating)\b/, 'utilities'],
  [/\b(gym|fitness|sports?|yoga|workout|hockey|soccer|football|cricket|tennis|golf|swimming|ski|skiing)\b/, 'dumbbell'],
  [/\b(dent\w*|orthodont\w*|teeth)\b/, 'tooth'],
  [/\b(pharmac\w*|medicines?|medication|prescriptions?|vitamins?|supplements?)\b/, 'pills'],
  [/\b(health\w*|medical|doctors?|hospital|clinic|wellness|therap\w*|optical|eye care)\b/, 'health'],
  [/\b(beauty|salon|spa|hair\w*|barber|cosmetics?|makeup|skin ?care|personal care|grooming|nails?|massage)\b/, 'spa'],
  [/\b(gam(es?|ing)|video games?|xbox|playstation|nintendo)\b/, 'gamepad'],
  [/\b(gambl\w*|casino|lotter\w*|lotto|betting|poker)\b/, 'dice'],
  [/\b(music|instruments?|guitar|piano|spotify)\b/, 'music'],
  [/\b(concerts?|tickets?|events?|shows?|theat(er|re)|museums?)\b/, 'ticket'],
  [/\b(entertain\w*|movies?|films?|cinema|fun|leisure|tv)\b/, 'film'],
  [/\b(books?|reading|magazines?|newspapers?|stationery)\b/, 'book'],
  [/\b(hobb\w*|arts?|crafts?|paint\w*)\b/, 'palette'],
  [/\b(photo\w*|cameras?)\b/, 'camera'],
  [/\b(smok\w*|tobacco|cigarettes?|vap(e|es|ing)|cannabis)\b/, 'smoking'],
  [/\b(electronics?|computers?|laptops?|software|apps?|tech\w*|gadgets?)\b/, 'laptop'],
  [/\b(cloth\w*|apparel|shoes?|fashion|laundry|dry clean\w*)\b/, 'tshirt'],
  [/\b(legal|lawyers?|court|fines?|notary)\b/, 'gavel'],
  [/\b(tax|taxes|hst|gst|interest)\b/, 'percent'],
  [/\b(fees?|charges?|penalt\w*)\b/, 'invoice'],
  [/\b(loans?|debts?|lend\w*|borrow\w*|emi|line of credit)\b/, 'loan'],
  [/\b(invest\w*|stocks?|funds?|shares|rrsp|tfsa|fhsa|resp)\b/, 'holdings'],
  [/\b(savings?|emergency)\b/, 'piggy'],
  [/\b(income|salary|payroll|paycheques?|paychecks?|deposits?|refunds?|dividends?|bonus)\b/, 'income'],
  [/\b(business|work|office|freelance|job|client)\b/, 'briefcase'],
  [/\b(cash|atm)\b/, 'coins'],
  [/\b(famil\w*|parents?|friends?|people|mom|dad|relatives?|group)\b/, 'family'],
  [/\b(person|personal|allowance|me|myself)\b/, 'user'],
  [/\b(transfers?|payments?|e-?transfers?|withdraw\w*|remit\w*)\b/, 'exchange'],
  [/\b(subscri\w*|streaming|memberships?|recurring)\b/, 'repeat'],
  [/^(other|others|misc\w*|general|uncategori[sz]ed)$/, 'tag'],
  [/\b(shop\w*|retail|merchandise|amazon|online orders?)\b/, 'bag'],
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

/**
 * Icon for a category by its NAME: for the ones users add. Built-in categories
 * have a fixed icon each (CATEGORY_META in features/spending/categories.ts).
 */
export function categoryIconName(category: string | null | undefined): AppIconName {
  return pick(CATEGORY_RULES, category);
}
