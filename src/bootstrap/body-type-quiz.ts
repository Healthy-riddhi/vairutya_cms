import fs from 'node:fs';
import path from 'node:path';
import type { Core } from '@strapi/strapi';

const UID = 'api::quiz.quiz';
const NAMES = ['Vata', 'Pitta', 'Kapha']; // answer A, B, C
const OUTCOMES = [
  { name: 'Vata', headline: 'Vata', emoji: '🌬️', color: '#7ca9d4' },
  { name: 'Pitta', headline: 'Pitta', emoji: '🔥', color: '#e07b3a' },
  { name: 'Kapha', headline: 'Kapha', emoji: '🌿', color: '#6aab7e' },
];
type Lang = 'en' | 'fr';

// Same three suggestions as the other quizzes
const PRODUCTS: Record<Lang, any[]> = {
  en: [
    { name: 'Personalised consultation', description: 'A 1-on-1 session that turns your result into a plan made for you.', buttonLabel: 'Book now', link: '/consultation', highlighted: true },
    { name: 'Shop the essentials', description: 'Handcrafted tools and essentials rooted in Ayurveda.', buttonLabel: 'Shop now', link: '/shop', highlighted: false },
    { name: 'Join a workshop', description: 'Guided, hands-on sessions rooted in Ayurveda and modern wellness.', buttonLabel: 'Explore', link: '/workshops', highlighted: false },
  ],
  fr: [
    { name: 'Consultation personnalisée', description: 'Une séance individuelle pour transformer votre résultat en un plan fait pour vous.', buttonLabel: 'Réserver', link: '/consultation', highlighted: true },
    { name: 'Découvrir la boutique', description: 'Des essentiels artisanaux ancrés dans l’Ayurveda.', buttonLabel: 'Acheter', link: '/shop', highlighted: false },
    { name: 'Rejoindre un atelier', description: 'Des expériences guidées, ancrées dans l’Ayurveda et le bien-être moderne.', buttonLabel: 'Explorer', link: '/workshops', highlighted: false },
  ],
};

const content = (q: any, l: Lang) => ({
  title: q[l].title,
  description: q[l].description,
  instructions: q[l].instructions,
  resultTitle: q[l].resultTitle,
  profileTitle: q[l].profileTitle,
  balanceTitle: q[l].balanceTitle,
  questions: q.questions.map((x: any) => ({
    prompt: x[l].prompt,
    answers: x[l].answers.map((text: string, i: number) => ({ text, outcomeName: NAMES[i] })),
  })),
  outcomes: OUTCOMES,
  results: q.results.map((r: any) => ({
    matches: r.matches,
    headline: r[l].headline,
    description: r[l].description,
    sections: r[l].sections,
    products: PRODUCTS[l],
  })),
});

/**
 * Creates the "Know Your Ayurvedic Body Type" quiz once, from data/body-type-quiz.json.
 * The English version is a DRAFT so you can read the result texts first; press Publish on it in
 * Content Manager → Quiz to put the quiz live. The French version is already published and appears with it.
 */
export async function seedBodyTypeQuiz(strapi: Core.Strapi) {
  try {
    const store = strapi.store({ type: 'plugin', name: 'vairutya', key: 'quiz-body-type-seeded' });
    if (await store.get()) return;

    const root = (strapi as any).dirs?.app?.root ?? process.cwd();
    const file = path.join(root, 'data', 'body-type-quiz.json');
    if (!fs.existsSync(file)) {
      strapi.log.warn('[quiz] data/body-type-quiz.json not found, nothing seeded');
      return;
    }
    const q = JSON.parse(fs.readFileSync(file, 'utf8'));
    const docs = (strapi as any).documents(UID);

    if (await docs.findFirst({ filters: { slug: q.slug } })) {
      await store.set({ value: true });
      return; // already there: leave your edits alone
    }

    const created = await docs.create({ locale: 'en', status: 'draft', data: { slug: q.slug, icon: q.icon, ...content(q, 'en') } });
    await store.set({ value: true });
    strapi.log.info('[quiz] created "Know Your Ayurvedic Body Type" as a draft. Read the results, then publish it.');

    try {
      await docs.update({ documentId: created.documentId, locale: 'fr', data: { slug: q.slug, ...content(q, 'fr') } });
      await docs.publish({ documentId: created.documentId, locale: 'fr' });
    } catch (err) {
      strapi.log.warn(`[quiz] could not add the French version of the body type quiz: ${(err as Error).message}`);
    }
  } catch (err) {
    strapi.log.error(`[quiz] could not create the body type quiz: ${(err as Error).message}`);
  }
}
