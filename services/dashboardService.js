/**
 * services/dashboardService.js
 * ---------------------------------------------------------------------------
 * Aggregates user progress into a dashboard payload.
 *
 * Sources merged:
 *   - ExamSession      (online sessions — submitted/expired)
 *   - ClientProgress   (synced offline sessions + their mistakes)
 *
 * Streak logic:
 *   current  = consecutive days ending on today, OR ending on yesterday
 *              if today has no activity yet (streak stays alive until midnight)
 *   longest  = longest consecutive run across all history
 *
 * All dates are computed in UTC (ISO YYYY-MM-DD slices) — simplest and
 * consistent across timezones. Acceptable trade-off for a revision tool.
 * ---------------------------------------------------------------------------
 */

const ExamSession = require('../models/ExamSession');
const ClientProgress = require('../models/ClientProgress');

function emptyDashboard() {
  return {
    totals: { quizzes: 0, questions: 0, avgScore: 0 },
    streak: { current: 0, longest: 0, lastActiveDate: null },
    weekly: buildEmptyWeek(),
    topMissed: [],
    recent: [],
  };
}

function buildEmptyWeek() {
  const out = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - i);
    out.push({
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
      quizzes: 0,
      questions: 0,
    });
  }
  return out;
}

function dayKey(date) {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function calculateStreak(activeDates) {
  if (!activeDates || activeDates.size === 0) {
    return { current: 0, longest: 0, lastActiveDate: null };
  }

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const todayKey = today.toISOString().slice(0, 10);

  const yesterday = new Date(today);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayKey = yesterday.toISOString().slice(0, 10);

  // Current streak
  let current = 0;
  const cursor = new Date(
    activeDates.has(todayKey)
      ? today
      : activeDates.has(yesterdayKey)
        ? yesterday
        : null
  );
  while (cursor && activeDates.has(cursor.toISOString().slice(0, 10))) {
    current += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  // Longest streak
  const sorted = [...activeDates].sort();
  let longest = 0;
  let run = 0;
  let prevKey = null;

  for (const key of sorted) {
    if (prevKey === null) {
      run = 1;
    } else {
      const prev = new Date(prevKey + 'T00:00:00Z');
      const curr = new Date(key + 'T00:00:00Z');
      const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
      run = diffDays === 1 ? run + 1 : 1;
    }
    longest = Math.max(longest, run);
    prevKey = key;
  }

  const lastActiveDate = sorted[sorted.length - 1] || null;
  return { current, longest, lastActiveDate };
}

/**
 * @param {object} params
 * @param {string|null} params.anonymousId
 * @returns {Promise<object>}
 */
async function getDashboard({ anonymousId = null } = {}) {
  if (!anonymousId || typeof anonymousId !== 'string') {
    return emptyDashboard();
  }

  // 1. Online sessions
  const onlineSessions = await ExamSession.find({
    anonymousId,
    status: { $in: ['submitted', 'expired'] },
  })
    .select('mode subject startedAt submittedAt results questions')
    .sort({ submittedAt: -1 })
    .limit(500)
    .lean();

  // 2. Offline sessions + mistakes from ClientProgress
  const progress = await ClientProgress.findOne({ anonymousId }).lean();
  const offlineSessions = progress?.sessions || [];
  const offlineMistakes = progress?.mistakes || [];

  // 3. Extract mistakes from online session results
  const onlineMistakes = [];
  onlineSessions.forEach((s) => {
    const qrs = (s.results && s.results.questionResults) || [];
    qrs.forEach((qr) => {
      if (qr.correct === false && qr.selected) {
        onlineMistakes.push({
          subject: qr.subject,
          topic: qr.topic,
        });
      }
    });
  });

  // 4. Count wrong answers per topic
  const topicCounts = new Map();
  const bumpTopic = (subject, topic, count) => {
    if (!topic || !topic.name) return;
    const key = topic.slug || topic.name;
    if (!topicCounts.has(key)) {
      topicCounts.set(key, {
        topicName: topic.name,
        topicSlug: topic.slug || null,
        subjectName: (subject && subject.name) || '',
        subjectSlug: (subject && subject.slug) || '',
        timesWrong: 0,
      });
    }
    topicCounts.get(key).timesWrong += count;
  };

  onlineMistakes.forEach((m) => bumpTopic(m.subject, m.topic, 1));
  offlineMistakes.forEach((m) => {
    const subject =
      m.subjectSlug || m.subjectName
        ? { slug: m.subjectSlug || '', name: m.subjectName || '' }
        : null;
    const topic =
      m.topicSlug || m.topicName
        ? { slug: m.topicSlug || '', name: m.topicName || '' }
        : null;
    bumpTopic(subject, topic, m.timesWrong || 1);
  });

  const topMissed = [...topicCounts.values()]
    .sort((a, b) => b.timesWrong - a.timesWrong)
    .slice(0, 5);

  // 5. Unified sessions list (online + offline)
  const unified = [
    ...onlineSessions.map((s) => ({
      sessionId: String(s._id),
      mode: s.mode,
      subject: s.subject
        ? { name: s.subject.name, slug: s.subject.slug }
        : null,
      startedAt: s.startedAt,
      submittedAt: s.submittedAt,
      totalQuestions: (s.questions || []).length,
      scorePercentage: (s.results && s.results.scorePercentage) || 0,
      correct: (s.results && s.results.correct) || 0,
      isOffline: false,
    })),
    ...offlineSessions.map((s) => ({
      sessionId: s.sessionId,
      mode: s.mode,
      subject:
        s.subjectSlug || s.subjectName
          ? { name: s.subjectName || '', slug: s.subjectSlug || '' }
          : null,
      startedAt: s.startedAt,
      submittedAt: s.submittedAt,
      totalQuestions: s.totalQuestions || 0,
      scorePercentage: s.scorePercentage || 0,
      correct: s.correct || 0,
      isOffline: true,
    })),
  ].sort(
    (a, b) =>
      new Date(b.submittedAt || 0).getTime() -
      new Date(a.submittedAt || 0).getTime()
  );

  // 6. Totals
  const totalQuizzes = unified.length;
  const totalQuestions = unified.reduce(
    (sum, s) => sum + (s.totalQuestions || 0),
    0
  );
  const avgScore =
    totalQuizzes > 0
      ? Math.round(
          (unified.reduce((sum, s) => sum + (s.scorePercentage || 0), 0) /
            totalQuizzes) *
            100
        ) / 100
      : 0;

  // 7. Streak
  const activeDates = new Set();
  unified.forEach((s) => {
    const k = dayKey(s.submittedAt);
    if (k) activeDates.add(k);
  });
  const streak = calculateStreak(activeDates);

  // 8. Weekly activity (last 7 days, including today)
  const weekly = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    const daySessions = unified.filter(
      (s) => dayKey(s.submittedAt) === key
    );
    weekly.push({
      date: key,
      label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
      quizzes: daySessions.length,
      questions: daySessions.reduce((sum, s) => sum + (s.totalQuestions || 0), 0),
    });
  }

  return {
    totals: { quizzes: totalQuizzes, questions: totalQuestions, avgScore },
    streak,
    weekly,
    topMissed,
    recent: unified.slice(0, 5),
  };
}

module.exports = { getDashboard, calculateStreak };
