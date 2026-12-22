/**
 * Invented institutions for the public "Connects to" row (`GET /public/institutions`).
 * More rows than the page shows, one long name, and one logo that is missing
 * and one that is not usable, so the cap, the truncation and the initial-letter
 * fallback all show in the preview.
 *
 *   ?scenario=empty      an empty list (the page keeps its built-in names)
 *   ?scenario=no-public  404, as from a backend without the endpoint
 */
import { json, type FixtureRequest } from '@/dev/fixtureFetch';

/** Tiny inline SVG logo: a coloured shape, no text, no network. */
export function logo(colour: string, shape: 'circle' | 'square' | 'diamond'): string {
  const shapes = {
    circle: `<circle cx="16" cy="16" r="11" fill="${colour}"/>`,
    square: `<rect x="6" y="6" width="20" height="20" rx="4" fill="${colour}"/>`,
    diamond: `<path d="M16 4l12 12-12 12L4 16z" fill="${colour}"/>`,
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${shapes[shape]}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const PUBLIC_INSTITUTIONS = [
  { name: 'Northgate Bank', logoUrl: logo('#1f6feb', 'circle') },
  { name: 'Maple Brokerage', logoUrl: logo('#c2410c', 'diamond') },
  { name: 'Harbour Direct Investing and Wealth Management', logoUrl: logo('#0f766e', 'square') },
  { name: 'Juniper Card Services', logoUrl: '' },
  { name: 'Saffron National Bank', logoUrl: 'not-a-url' },
  { name: 'Tidewater Credit Union', logoUrl: logo('#7c3aed', 'circle') },
  { name: 'Monsoon Bank', logoUrl: logo('#be123c', 'square') },
  { name: 'Sample India Broker', logoUrl: logo('#4d7c0f', 'diamond') },
];

/** GET /public/institutions */
export function publicInstitutionsFixture({ scenario }: FixtureRequest) {
  if (scenario === 'no-public') return json({ message: 'Not found' }, 404);
  if (scenario === 'empty') return { institutions: [] };
  return { institutions: PUBLIC_INSTITUTIONS };
}
