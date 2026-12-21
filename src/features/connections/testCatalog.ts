/** Test fixture: a slice of the backend institutions seed (migration 012), as the API returns it. */
import type { ApiInstitution } from './catalog';

const row = (r: Partial<ApiInstitution> & Pick<ApiInstitution, 'id' | 'name' | 'group' | 'method'>): ApiInstitution => ({
  country: 'CA',
  aliases: [],
  hint: null,
  fallback: null,
  statementProfile: null,
  statementSteps: [],
  statementNote: null,
  gmail: false,
  gmailParser: false,
  ...r,
});

export const TEST_INSTITUTIONS: ApiInstitution[] = [
  row({
    id: 'rbc',
    name: 'RBC Royal Bank',
    logoUrl: 'https://logos.example.test/logos/inst-rbc-abc.png',
    group: 'ca-banks',
    method: 'plaid-spending',
    aliases: ['royal bank', 'rbc visa', 'avion'],
    statementProfile: 'rbc',
    statementSteps: ['Sign in to RBC Online Banking on a computer (the mobile app has no download).', 'Choose CSV.'],
    statementNote: 'RBC downloads only reach back a few months.',
    gmail: true,
    gmailParser: true,
  }),
  row({
    id: 'mbna',
    name: 'MBNA',
    group: 'ca-banks',
    method: 'plaid-spending',
    aliases: ['mbna mastercard', 'amazon mastercard'],
    statementProfile: 'mbna',
    statementSteps: ['Sign in to MBNA online banking on a computer.'],
    gmail: true,
    gmailParser: true,
  }),
  row({
    id: 'pcf',
    name: 'PC Financial',
    group: 'ca-banks',
    method: 'plaid-spending',
    aliases: ['pc mastercard', 'president', 'loblaw', 'pc optimum'],
    statementProfile: 'pcf',
    statementSteps: ['Sign in at pcfinancial.ca on a computer.', 'Select Export CSV.'],
    statementNote: 'Older history: upload PDF statements.',
  }),
  row({ id: 'td', name: 'TD Canada Trust', group: 'ca-banks', method: 'plaid-spending', aliases: ['td bank'] }),
  row({ id: 'sbi', name: 'State Bank of India (SBI)', group: 'in-banks', method: 'alerts', country: 'IN', aliases: ['sbi', 'state bank'], gmail: true, gmailParser: true }),
  row({ id: 'hdfc', name: 'HDFC Bank', group: 'in-banks', method: 'alerts', country: 'IN', gmail: true }),
  row({ id: 'kotak', name: 'Kotak Mahindra Bank', group: 'in-banks', method: 'alerts', country: 'IN' }),
  row({ id: 'wealthsimple', name: 'Wealthsimple', group: 'brokers', method: 'plaid-investments', aliases: ['ws', 'tfsa'] }),
  row({ id: 'questrade', name: 'Questrade', group: 'brokers', method: 'plaid-investments', fallback: 'questrade' }),
  row({ id: 'zerodha', name: 'Zerodha', group: 'brokers', method: 'kite', country: 'IN', aliases: ['kite', 'india stocks'], hint: "You'll sign in on Zerodha's Kite page." }),
];
