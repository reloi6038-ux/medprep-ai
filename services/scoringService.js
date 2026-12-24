/**
 * services/scoringService.js
 * ---------------------------------------------------------------------------
 * Pure scoring logic. Takes a session document and a map of full question
 * documents (with correctOption, explanation, and populated subject/topic)
 * and returns a results object.
 *
 * Each questionResult carries subject and topic objects so downstream
 * endpoints (mistake review) can filter and group without extra queries.
 * ---------------------------------------------------------------------------
 */

const RECOMMENDATION_THRESHOLD_PERCENT = 60;

function round2(n) {
  return Math.round(n * 100) / 100;
}

function subjectSummary(s) {
  if (!s) return null;
  if (s._id) return { _id: s._id, name: s.name, slug: s.slug };
  return null;
}

function topicSummary(t) {
  if (!t) return null;
  if (t._id) return { _id: t._id, name: t.name, slug: t.slug };
  return null;
}

function calculateScore({ session, questionsById }) {
  const total = session.questions.length;
  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;

  const answersByQuestion = new Map();
  for (const a of session.answers || []) {
    answersByQuestion.set(String(a.question), a);
  }

  const questionResults = [];
  const byTopicMap = new Map();

  for (const item of session.questions) {
    const qId = String(item.question);
    const q = questionsById.get(qId);
    if (!q) continue;

    const ans = answersByQuestion.get(qId);
    const selected = ans && ans.selected ? ans.selected : null;
    const isCorrect = selected === q.correctOption;
    const isUnanswered = !selected;

    if (isCorrect) correct += 1;
    else if (isUnanswered) unanswered += 1;
    else incorrect += 1;

    questionResults.push({
      questionId: q._id,
      selected,
      correctOption: q.correctOption,
      correct: isCorrect,
      explanation: q.explanation,
      stem: q.stem,
      options: q.options,
      subject: subjectSummary(q.subject),
      topic: topicSummary(q.topic),
      guideline: q.guideline || '',
    });

    const topicKey = q.topic && q.topic._id ? String(q.topic._id) : String(q.topic || 'unknown');
    const topicName = q.topic && q.topic.name ? q.topic.name : 'Unknown';
    const topicSlug = q.topic && q.topic.slug ? q.topic.slug : null;

    if (!byTopicMap.has(topicKey)) {
      byTopicMap.set(topicKey, {
        topicId: q.topic && q.topic._id ? q.topic._id : null,
        topicName,
        topicSlug,
        total: 0,
        correct: 0,
      });
    }
    const bucket = byTopicMap.get(topicKey);
    bucket.total += 1;
    if (isCorrect) bucket.correct += 1;
  }

  const byTopic = [...byTopicMap.values()].map((t) => ({
    ...t,
    percentage: t.total > 0 ? round2((t.correct / t.total) * 100) : 0,
  }));

  const recommendedTopics = byTopic
    .filter((t) => t.total > 0 && t.percentage < RECOMMENDATION_THRESHOLD_PERCENT)
    .sort((a, b) => a.percentage - b.percentage)
    .map((t) => t.topicName);

  const endTime = session.submittedAt ? new Date(session.submittedAt) : new Date();
  const startTime = new Date(session.startedAt);
  const timeUsedSeconds = Math.max(0, Math.round((endTime.getTime() - startTime.getTime()) / 1000));

  return {
    total,
    correct,
    incorrect,
    unanswered,
    scorePercentage: total > 0 ? round2((correct / total) * 100) : 0,
    timeUsedSeconds,
    byTopic,
    recommendedTopics,
    questionResults,
  };
}

module.exports = { calculateScore, RECOMMENDATION_THRESHOLD_PERCENT };
