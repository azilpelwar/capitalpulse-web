/**
 * POST /insights/smart for the DEV preview.
 *
 * Default: `status: 'none'`, so the pages show their rule insights as before.
 * `?scenario=ai`: a stand-in answer built from the first flagged facts of the
 * pack it was sent, to see the AI mark and the layout. The words are a fixed
 * template, not a model's writing.
 */
import type { FixtureRequest } from '@/dev/fixtureFetch';
import type { FactPack, SmartInsight, SmartInsightsResponse, SmartValue } from '@/services/smartInsights';

export function smartInsightsFixture({ body, scenario }: FixtureRequest): SmartInsightsResponse {
  const pack = body as FactPack | undefined;
  if (scenario !== 'ai' || !pack || !Array.isArray(pack.items)) return { status: 'none', reason: 'off', generatedAt: null, insights: [] };

  let n = 0;
  const insights: SmartInsight[] = [];
  for (const item of pack.items) {
    const refs = item.values.map((value) => ({ ref: `v${(n += 1)}`, value }));
    if (!item.flagged || insights.length >= 3) continue;
    const name = refs.find(({ value }) => value.type === 'text');
    const amounts = refs.filter(({ value }) => value.type !== 'text').slice(0, 2);
    if (amounts.length === 0) continue;
    const values: Record<string, SmartValue> = {};
    for (const { ref, value } of amounts) {
      values[ref] = { type: value.type, value: value.value, ...(value.currency ? { currency: value.currency } : {}) };
    }
    const subject = name ? String(name.value.value) : item.note;
    insights.push({
      itemId: item.id,
      kind: item.kind,
      itemIds: [item.id],
      title: `${subject}: ${amounts[0]!.value.label} is {${amounts[0]!.ref}}`,
      body: amounts[1]
        ? `Sample wording for the preview. The ${amounts[1].value.label} is {${amounts[1].ref}}.`
        : 'Sample wording for the preview.',
      step: 'Open it to see what is behind the number.',
      values,
    });
  }
  return { status: 'ready', generatedAt: new Date().toISOString(), insights };
}
