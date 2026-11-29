/** Server-only endpoints. Only the website can call these (see the site gate). */
const open = { auth: false as const };

export default {
  routes: [
    { method: 'POST', path: '/quiz-history', handler: 'quiz-history.create', config: open },
    { method: 'GET', path: '/quiz-history', handler: 'quiz-history.list', config: open },
  ],
};
