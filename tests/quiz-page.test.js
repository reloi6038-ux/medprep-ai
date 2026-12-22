
describe('Phase 20 — timer and nav panel markup', () => {
  test('play page has nav panel container', async () => {
    const res = await request(app).get('/play');
    expect(res.text).toContain('data-nav-panel');
    expect(res.text).toContain('data-nav-grid');
  });

  test('play page has flag button', async () => {
    const res = await request(app).get('/play');
    expect(res.text).toContain('data-flag-btn');
    expect(res.text).toContain('data-flag-label');
    expect(res.text).toContain('aria-pressed="false"');
  });

  test('play page has auto-submit message container', async () => {
    const res = await request(app).get('/play');
    expect(res.text).toContain('data-results-auto-message');
  });

  test('play page loads timer.js before play.js', async () => {
    const res = await request(app).get('/play');
    const timerPos = res.text.indexOf('/js/timer.js');
    const playPos = res.text.indexOf('/js/play.js');
    expect(timerPos).toBeGreaterThan(0);
    expect(playPos).toBeGreaterThan(timerPos);
  });

  test('GET /js/timer.js returns 200 with timer functions', async () => {
    const res = await request(app).get('/js/timer.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('formatSeconds');
    expect(res.text).toContain('getRemainingMs');
    expect(res.text).toContain('getWarningLevel');
  });
});
