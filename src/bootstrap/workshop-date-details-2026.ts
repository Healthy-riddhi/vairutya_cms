import type { Core } from '@strapi/strapi';

const UID = 'api::workshop.workshop';
type Loc = 'en' | 'fr';

// Each date can now carry its own time and place. This moves the four Ahmedabad events (which until now shared one
// time slot and a "Venue:" line under Notes) onto their own dates, so each can be changed on its own.
const PLACE: Record<Loc, { time: string; venue: string; city: string }> = {
  en: { time: '4:00 PM – 6:00 PM', venue: 'Santé Spa Cuisine (SBR)', city: 'Ahmedabad' },
  fr: { time: '16h00 – 18h00', venue: 'Santé Spa Cuisine (SBR)', city: 'Ahmedabad' },
};
const WORKSHOPS: { slug: string; dates: string[] }[] = [
  { slug: 'healthy-happy-skin', dates: ['dec20-2026', 'jan24-2027'] },
  { slug: 'healthy-happy-hair', dates: ['jan10-2027', 'jan31-2027'] },
];
// The "Venue: …" and "Time: …" lines the earlier set-up put under Notes; they are now on each date.
const OWN_LINE = /^(Venue|Time|Lieu|Horaire)\s*:/i;

/**
 * Once per workshop: gives its dates a time, venue and city (only where a date has no time yet, so nothing you typed is
 * overwritten) and removes the old Venue and Time lines from Notes. A published workshop is published again; a draft
 * stays a draft. After this, edit each date in Content Manager → Workshop → Dates like anything else.
 */
export async function seedWorkshopDateDetails2026(strapi: Core.Strapi) {
  const docs = (strapi as any).documents(UID);

  for (const w of WORKSHOPS) {
    try {
      const store = strapi.store({ type: 'plugin', name: 'vairutya', key: `workshop-date-details-2026-12-${w.slug}` });
      if (await store.get()) continue;

      const en = await docs.findFirst({ filters: { slug: w.slug }, locale: 'en', status: 'draft' });
      if (!en) {
        strapi.log.warn(`[workshop] ${w.slug}: not found yet, so its date details were not added. They will be tried again at the next start.`);
        continue;
      }

      for (const locale of ['en', 'fr'] as Loc[]) {
        const entry = await docs.findFirst({ filters: { slug: w.slug }, locale, status: 'draft', populate: ['dates', 'notes'] });
        if (!entry) continue;
        const wasPublished = !!(await docs.findFirst({ filters: { slug: w.slug }, locale, status: 'published' }));

        const dates = (entry.dates ?? []).map(({ id, ...rest }: any) => (w.dates.includes(rest.value) && !rest.time ? { ...rest, ...PLACE[locale] } : rest));
        const notes = (entry.notes ?? []).map((n: any) => ({ text: n.text })).filter((n: any) => !OWN_LINE.test(String(n.text ?? '').trim()));

        await docs.update({ documentId: entry.documentId, locale, data: { dates, notes } });
        if (wasPublished) await docs.publish({ documentId: entry.documentId, locale });
        strapi.log.info(`[workshop] ${w.slug} (${locale}): each date now has its own time and venue${wasPublished ? ' (published)' : ' (draft: press Publish when ready)'}.`);
      }

      await store.set({ value: true });
    } catch (err) {
      strapi.log.error(`[workshop] could not add the date details to ${w.slug}: ${(err as Error).message}`);
    }
  }
}
