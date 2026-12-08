import type { Core } from '@strapi/strapi';

const UID = 'api::workshop.workshop';

type Loc = 'en' | 'fr';
type DateRow = { label: string; value: string };

// Every session runs 4:00 PM – 6:00 PM at the same venue. One slot means people are not asked to pick a time:
// the time simply shows next to the date they choose (and in their confirmation email).
const SLOT = { label: '4:00 PM – 6:00 PM', labelFr: '16h00 – 18h00', value: 'evening' };

const VENUE: Record<Loc, string> = {
  en: 'Venue: Santé Spa Cuisine (SBR), Ahmedabad',
  fr: 'Lieu : Santé Spa Cuisine (SBR), Ahmedabad',
};
const TIME: Record<Loc, string> = {
  en: 'Time: 4:00 PM – 6:00 PM',
  fr: 'Horaire : 16h00 – 18h00',
};
// Lines this script adds (and may re-write), so running it again never doubles them up.
const OWN_LINE = /^(Venue|Time|Lieu|Horaire)\s*:/i;

const SCHEDULES: {
  slug: string;
  dates: Record<Loc, DateRow[]>;
  /** The short line on the workshop card. Left alone when not given. */
  schedule?: Record<Loc, string>;
}[] = [
  {
    slug: 'healthy-happy-skin',
    dates: {
      en: [
        { label: 'Sunday, 20 December 2026', value: 'dec20-2026' },
        { label: 'Sunday, 24 January 2027', value: 'jan24-2027' },
      ],
      fr: [
        { label: 'Dimanche 20 décembre 2026', value: 'dec20-2026' },
        { label: 'Dimanche 24 janvier 2027', value: 'jan24-2027' },
      ],
    },
  },
  {
    slug: 'healthy-happy-hair',
    dates: {
      en: [
        { label: 'Sunday, 10 January 2027', value: 'jan10-2027' },
        { label: 'Sunday, 31 January 2027', value: 'jan31-2027' },
      ],
      fr: [
        { label: 'Dimanche 10 janvier 2027', value: 'jan10-2027' },
        { label: 'Dimanche 31 janvier 2027', value: 'jan31-2027' },
      ],
    },
    // The card used to say the old June date.
    schedule: {
      en: 'Ahmedabad • 10 & 31 January 2027',
      fr: 'Ahmedabad • 10 et 31 janvier 2027',
    },
  },
];

/**
 * Puts the December 2026 – January 2027 Ahmedabad sessions into the Skin and Hair workshops, once each:
 * the two dates (English and French, same codes), the single 4–6 PM time slot, and the venue and time as the first
 * two lines under Notes. The dates REPLACE any dates already there (the Hair workshop still had its June ones).
 *
 * If a workshop was already published, it is published again so the change is live straight away; a workshop that is
 * still a draft stays a draft. Price, passes, photo and the rest are not touched. After this has run you can edit all of
 * it in Content Manager → Workshop like anything else, and it will not run again.
 */
export async function seedWorkshopDates2026(strapi: Core.Strapi) {
  const docs = (strapi as any).documents(UID);

  for (const w of SCHEDULES) {
    try {
      const store = strapi.store({ type: 'plugin', name: 'vairutya', key: `workshop-dates-2026-12-${w.slug}` });
      if (await store.get()) continue;

      const en = await docs.findFirst({ filters: { slug: w.slug }, locale: 'en', status: 'draft', populate: ['notes'] });
      if (!en) {
        strapi.log.warn(`[workshop] ${w.slug}: not found yet, so its dates were not added. They will be tried again at the next start.`);
        continue;
      }

      for (const locale of ['en', 'fr'] as Loc[]) {
        const entry = locale === 'en' ? en : await docs.findFirst({ filters: { slug: w.slug }, locale, status: 'draft', populate: ['notes'] });
        if (!entry) continue;

        const wasPublished = !!(await docs.findFirst({ filters: { slug: w.slug }, locale, status: 'published' }));
        const keep = (entry.notes ?? []).map((n: any) => ({ text: n.text })).filter((n: any) => !OWN_LINE.test(String(n.text ?? '').trim()));

        await docs.update({
          documentId: entry.documentId,
          locale,
          data: {
            dates: w.dates[locale],
            notes: [{ text: VENUE[locale] }, { text: TIME[locale] }, ...keep],
            ...(w.schedule ? { schedule: w.schedule[locale] } : {}),
            // The time slot is the same in every language, so it is written once, with the English entry.
            ...(locale === 'en' ? { slots: [SLOT] } : {}),
          },
        });
        if (wasPublished) await docs.publish({ documentId: entry.documentId, locale });
        strapi.log.info(`[workshop] ${w.slug} (${locale}): dates, time and venue added${wasPublished ? ' and published' : ' (draft: press Publish when ready)'}.`);
      }

      await store.set({ value: true });
    } catch (err) {
      strapi.log.error(`[workshop] could not add the dates to ${w.slug}: ${(err as Error).message}`);
    }
  }
  await seedHairPasses2026(strapi);
}

// The same two passes the Skin workshop sells. No euro price is set: add priceEur to each pass in Strapi
// (Workshop → Hair → Passes) to open booking on the French site.
const PASSES = [
  { label: 'Single seat', labelFr: 'Place individuelle', value: 'single', seats: 1, priceInr: 1499 },
  { label: 'Duo pass', labelFr: 'Pass duo', value: 'duo', seats: 2, priceInr: 2499 },
];

/**
 * Gives the Hair workshop the Single seat (₹1,499) and Duo pass (₹2,499) tickets, once, and only if it has no passes yet.
 * Its own one-time step, so it runs whether or not the dates above were already added on an earlier start. A workshop that
 * was published is published again; a draft stays a draft.
 */
export async function seedHairPasses2026(strapi: Core.Strapi) {
  const slug = 'healthy-happy-hair';
  try {
    const store = strapi.store({ type: 'plugin', name: 'vairutya', key: `workshop-passes-2026-12-${slug}` });
    if (await store.get()) return;
    const docs = (strapi as any).documents(UID);

    const en = await docs.findFirst({ filters: { slug }, locale: 'en', status: 'draft', populate: ['passes'] });
    if (!en) {
      strapi.log.warn(`[workshop] ${slug}: not found yet, so its passes were not added. They will be tried again at the next start.`);
      return;
    }
    if (!en.passes?.length) {
      await docs.update({ documentId: en.documentId, locale: 'en', data: { passes: PASSES } });
      for (const locale of ['en', 'fr'] as Loc[]) {
        const published = await docs.findFirst({ filters: { slug }, locale, status: 'published' }).catch(() => null);
        if (published) await docs.publish({ documentId: en.documentId, locale });
      }
      strapi.log.info(`[workshop] ${slug}: added the Single seat (₹1,499) and Duo pass (₹2,499) passes.`);
    }
    await store.set({ value: true });
  } catch (err) {
    strapi.log.error(`[workshop] could not add the passes to ${slug}: ${(err as Error).message}`);
  }
}
