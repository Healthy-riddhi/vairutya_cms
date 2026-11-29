const RESULT = 'api::quiz-result.quiz-result';
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const view = (r: any) => ({
  id: r.id,
  quizSlug: r.quizSlug,
  quizTitle: r.quizTitle ?? '',
  language: r.language === 'fr' ? 'fr' : 'en',
  winners: Array.isArray(r.winners) ? r.winners : [],
  outcomeNames: Array.isArray(r.outcomeNames) ? r.outcomeNames : [],
  balance: Array.isArray(r.balance) ? r.balance : [],
  createdAt: r.createdAt,
});

export default {
  /** Saves one finished quiz. The website works out the result itself, so only simple, checked values are kept. */
  async create(ctx: any) {
    const b = ctx.request.body ?? {};
    const email = str(b.email, 254).toLowerCase();
    const quizSlug = str(b.quizSlug, 80);
    if (!EMAIL.test(email) || !quizSlug) return ctx.badRequest('invalid');

    const winners = (Array.isArray(b.winners) ? b.winners : []).filter((n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 20).slice(0, 10);
    const balance = (Array.isArray(b.balance) ? b.balance : []).filter((n: unknown) => typeof n === 'number' && n >= 0 && n <= 100).slice(0, 10);
    const outcomeNames = (Array.isArray(b.outcomeNames) ? b.outcomeNames : []).map((n: unknown) => str(n, 80)).slice(0, 10);
    const userId = Number.isInteger(b.userId) && b.userId > 0 ? b.userId : null;

    await strapi.db.query(RESULT).create({
      data: {
        email,
        userId,
        firstName: str(b.firstName, 80),
        quizSlug,
        quizTitle: str(b.quizTitle, 160),
        language: b.language === 'fr' ? 'fr' : 'en',
        winners,
        balance,
        outcomeNames,
      },
    });
    ctx.body = { ok: true };
  },

  /**
   * One customer's quiz history, newest first. The website asks with the signed-in customer's own account id and
   * confirmed email, so people only ever see their own results (including ones taken before they signed up).
   */
  async list(ctx: any) {
    const email = str(ctx.query.email, 254).toLowerCase();
    if (!EMAIL.test(email)) return ctx.badRequest('invalid');
    const userId = Number.parseInt(String(ctx.query.userId ?? ''), 10);
    const where = Number.isInteger(userId) && userId > 0 ? { $or: [{ userId }, { email }] } : { email };
    const rows: any[] = await strapi.db.query(RESULT).findMany({ where, orderBy: { createdAt: 'desc' }, limit: 50 });
    ctx.body = { results: rows.map(view) };
  },
};
