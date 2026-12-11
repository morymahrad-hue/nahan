/* ============================================================================
 * Points, levels and medals
 * ========================================================================== */

export function medalFor(points, reason = '') {
  if (reason === 'quiz' && points >= 60) return 'quiz';
  if (points >= 300) return 'gold';
  if (points >= 150) return 'silver';
  if (points >= 50) return 'bronze';
  if (reason === 'story' && points >= 20) return 'storyteller';
  return null;
}

export function levelFor(points) {
  if (points >= 500) return { label: 'ستارهٔ خانواده', emoji: '🌟' };
  if (points >= 300) return { label: 'همراه طلایی', emoji: '🥇' };
  if (points >= 180) return { label: 'همراه نقره‌ای', emoji: '🥈' };
  if (points >= 80) return { label: 'همراه برنزی', emoji: '🥉' };
  if (points >= 20) return { label: 'تازه‌کار پرتلاش', emoji: '🌱' };
  return { label: 'تازه‌وارد', emoji: '🐣' };
}

export function leaderboard(scores, members, limit = 10) {
  return scores
    .slice()
    .sort((a, b) => b.points - a.points)
    .slice(0, limit)
    .map((s, i) => {
      const m = members.find((x) => String(x.id) === String(s.memberId));
      return { ...s, rank: i + 1, name: m?.name || 'عضو', relation: m?.relation || '', medal: ['🥇', '🥈', '🥉'][i] || '' };
    });
}
