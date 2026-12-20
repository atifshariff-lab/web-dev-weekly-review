import { jsPDF } from 'jspdf';
import type { AiInsight, Goal, Habit, HabitLog, UserProfile, WeeklyReview } from '../types';
import { addDays, formatGoalStatus, formatReviewStatus, formatWeekRange } from './date';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getMoodLabel(mood: string): string {
  switch (mood) {
    case 'energized':
      return 'Good / Energized';
    case 'focused':
      return 'Focused';
    case 'calm':
      return 'Calm';
    case 'neutral':
      return 'Okay / Neutral';
    case 'tired':
      return 'Tough / Tired';
    case 'stressed':
      return 'Stressed';
    default:
      return mood;
  }
}

export interface WeekExportData {
  profile: UserProfile;
  weekStart: string;
  weekEnd: string;
  review: WeeklyReview | null;
  weekGoals: Goal[];
  nextWeekGoals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  insight: AiInsight | null;
}

export function buildWeekMarkdown(data: WeekExportData): string {
  const { profile, weekStart, weekEnd, review, weekGoals, nextWeekGoals, habits, habitLogs, insight } = data;
  const lines: string[] = [];

  lines.push(`# Weekly Review — ${formatWeekRange(weekStart, weekEnd)}`);
  lines.push('');
  lines.push(`- **Member:** ${profile.displayName || 'Member'}`);
  lines.push(`- **Status:** ${formatReviewStatus(review?.status)}`);
  if (review) {
    lines.push(`- **Weekly Score:** ${review.productivityScore} / 100`);
    lines.push(`- **Rating:** ${review.weeklyRating} / 10 · **Energy:** ${review.energyLevel} / 10 · **Mood:** ${getMoodLabel(review.mood)}`);
  }
  lines.push('');

  lines.push('## 1. Wins & Highlights');
  lines.push('');
  if (review?.wentWell) {
    lines.push(review.wentWell);
    lines.push('');
  }
  if (review?.achievements?.length) {
    for (const item of review.achievements) {
      lines.push(`- ${item}`);
    }
    lines.push('');
  }
  if (review?.achievementTags?.length) {
    lines.push(`**Themes:** ${review.achievementTags.join(', ')}`);
    lines.push('');
  }
  if (!review?.wentWell && !review?.achievements?.length) {
    lines.push('_No wins recorded yet._');
    lines.push('');
  }

  lines.push('## 2. Roadblocks & Reflections');
  lines.push('');
  if (review?.slipped) {
    lines.push(review.slipped);
    lines.push('');
  }
  if (review?.obstacles?.length) {
    lines.push('**Main blockers:**');
    for (const o of review.obstacles) lines.push(`- ${o}`);
    lines.push('');
  }
  if (review?.distractions?.length) {
    lines.push('**Distractions:**');
    for (const d of review.distractions) lines.push(`- ${d}`);
    lines.push('');
  }
  if (review?.unfinishedTasks?.length) {
    lines.push('**Left unfinished:**');
    for (const u of review.unfinishedTasks) lines.push(`- ${u}`);
    lines.push('');
  }
  if (review?.improvementNotes) {
    lines.push(`**Notes for improvement:** ${review.improvementNotes}`);
    lines.push('');
  }
  if (review?.biggestAchievement || review?.biggestLesson || review?.oneThingToImprove) {
    lines.push('### Key Takeaways');
    lines.push('');
    if (review.biggestAchievement) lines.push(`- **Biggest win:** ${review.biggestAchievement}`);
    if (review.biggestLesson) lines.push(`- **Biggest lesson:** ${review.biggestLesson}`);
    if (review.oneThingToImprove) lines.push(`- **One small change:** ${review.oneThingToImprove}`);
    lines.push('');
  }
  if (!review?.slipped && !review?.obstacles?.length && !review?.distractions?.length && !review?.improvementNotes) {
    lines.push('_No roadblocks recorded._');
    lines.push('');
  }

  lines.push("## 3. This Week's Goals");
  lines.push('');
  if (weekGoals.length === 0) {
    lines.push('_No goals logged for this week._');
  } else {
    for (const g of weekGoals) {
      const check = g.status === 'completed' ? 'x' : ' ';
      const meta = [formatGoalStatus(g.status), `${g.priority} priority`, g.category, `${g.progress}%`].join(' · ');
      lines.push(`- [${check}] **${g.title}** (${meta})`);
      if (g.measurableTarget) lines.push(`  - Target: ${g.measurableTarget}`);
      if (g.description) lines.push(`  - Notes: ${g.description}`);
      if (g.milestones?.length) {
        for (const m of g.milestones) {
          lines.push(`  - [${m.completed ? 'x' : ' '}] ${m.title}`);
        }
      }
    }
  }
  lines.push('');

  if (nextWeekGoals.length > 0) {
    const nextStart = addDays(weekStart, 7);
    lines.push(`## 4. Next Week's Top Goals (${formatWeekRange(nextStart)})`);
    lines.push('');
    for (const g of nextWeekGoals) {
      lines.push(`- [ ] **${g.title}** (${g.priority} priority · ${g.category})`);
      if (g.measurableTarget) lines.push(`  - Target: ${g.measurableTarget}`);
      if (g.description) lines.push(`  - Notes: ${g.description}`);
    }
    lines.push('');
  }

  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length > 0) {
    lines.push('## Daily Habits Consistency');
    lines.push('');
    lines.push('| Habit | Category | Completed | Target |');
    lines.push('| --- | --- | ---: | ---: |');
    for (const h of activeHabits) {
      const count = habitLogs.filter(
        (l) => l.completed && l.habitId === h.id && l.date >= weekStart && l.date <= weekEnd,
      ).length;
      lines.push(`| ${h.name} | ${h.category} | ${count} days | ${h.targetDaysPerWeek} days/wk |`);
    }
    lines.push('');
  }

  if (insight) {
    lines.push('## AI Summary & Recommendations');
    lines.push('');
    lines.push(insight.weeklySummary);
    lines.push('');
    if (insight.achievements.length > 0) {
      lines.push('**Key achievements:**');
      for (const a of insight.achievements) lines.push(`- ${a}`);
      lines.push('');
    }
    if (insight.improvementAreas.length > 0) {
      lines.push('**Areas to improve:**');
      for (const a of insight.improvementAreas) lines.push(`- ${a}`);
      lines.push('');
    }
    if (insight.recommendations.length > 0) {
      lines.push('**Recommendations for next week:**');
      for (const r of insight.recommendations) lines.push(`- ${r}`);
      lines.push('');
    }
    if (insight.nextWeekStrategy) {
      lines.push(`**Next week's plan:** ${insight.nextWeekStrategy}`);
      lines.push('');
    }
    if (insight.motivationalMessage) {
      lines.push(`> ${insight.motivationalMessage}`);
      lines.push('');
    }
  }

  lines.push('---');
  lines.push(`_Exported from Weekly Review on ${new Date().toISOString().slice(0, 10)}_`);
  return lines.join('\n');
}

export function downloadWeekMarkdown(data: WeekExportData): void {
  const md = buildWeekMarkdown(data);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
  triggerDownload(blob, `weekly-review-${data.weekStart}.md`);
}

function drawPdfHeader(doc: jsPDF, title: string, subtitle: string): number {
  // Deep spruce emerald top band
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(title, 18, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(subtitle, 18, 23);
  doc.setTextColor(24, 24, 27);
  return 44;
}

function createPdfWriter(doc: jsPDF, initialY: number) {
  let y = initialY;
  const pageWidth = 210;
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2;

  const ensureSpace = (needed: number) => {
    if (y + needed > 276) {
      doc.addPage();
      y = 20;
    }
  };

  const addSectionTitle = (title: string) => {
    ensureSpace(14);
    y += 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(15, 118, 110);
    doc.text(title, marginX, y);
    y += 2;
    doc.setDrawColor(228, 228, 224);
    doc.setLineWidth(0.35);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 5.5;
    doc.setTextColor(24, 24, 27);
  };

  const addText = (
    text: string,
    opts?: { size?: number; bold?: boolean; indent?: number; color?: [number, number, number]; spaceAfter?: number },
  ) => {
    const size = opts?.size ?? 9.5;
    const indent = opts?.indent ?? 0;
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    if (opts?.color) doc.setTextColor(...opts.color);
    else doc.setTextColor(39, 39, 42);

    const wrapped = doc.splitTextToSize(text, contentWidth - indent);
    for (const line of wrapped) {
      ensureSpace(size * 0.55);
      doc.text(line, marginX + indent, y);
      y += size * 0.48;
    }
    y += opts?.spaceAfter ?? 2;
  };

  const addMetricBoxes = (metrics: Array<{ label: string; value: string }>) => {
    ensureSpace(24);
    const gap = 4;
    const boxW = (contentWidth - gap * (metrics.length - 1)) / metrics.length;
    metrics.forEach((m, idx) => {
      const x = marginX + idx * (boxW + gap);
      doc.setFillColor(246, 246, 243);
      doc.setDrawColor(228, 228, 224);
      doc.roundedRect(x, y, boxW, 18, 2, 2, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(113, 113, 122);
      doc.text(m.label, x + 3.5, y + 6.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(24, 24, 27);
      doc.text(m.value, x + 3.5, y + 13.5);
    });
    y += 24;
  };

  const addGoalRow = (g: Goal) => {
    ensureSpace(14);
    const isDone = g.status === 'completed';
    // Checkbox icon
    doc.setDrawColor(isDone ? 15 : 161, isDone ? 118 : 161, isDone ? 110 : 170);
    if (isDone) {
      doc.setFillColor(15, 118, 110);
      doc.roundedRect(marginX, y - 3.2, 3.6, 3.6, 0.6, 0.6, 'FD');
    } else {
      doc.roundedRect(marginX, y - 3.2, 3.6, 3.6, 0.6, 0.6, 'S');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(isDone ? 113 : 24, isDone ? 113 : 24, isDone ? 122 : 27);
    doc.text(g.title, marginX + 6, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(113, 113, 122);
    const meta = `${formatGoalStatus(g.status)}  ·  ${g.priority} priority  ·  ${g.category}  ·  ${g.progress}%`;
    y += 4.2;
    doc.text(meta, marginX + 6, y);
    y += 3.2;
    if (g.measurableTarget) {
      addText(`Target: ${g.measurableTarget}`, { size: 8.5, indent: 6, color: [82, 82, 91], spaceAfter: 1 });
    }
    if (g.milestones?.length) {
      for (const m of g.milestones) {
        addText(`${m.completed ? '[x]' : '[ ]'} ${m.title}`, {
          size: 8.2,
          indent: 9,
          color: [82, 82, 91],
          spaceAfter: 0.8,
        });
      }
    }
    y += 2;
  };

  const addFooterAllPages = (leftText: string) => {
    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      doc.setPage(i);
      doc.setDrawColor(228, 228, 224);
      doc.line(marginX, 285, pageWidth - marginX, 285);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(113, 113, 122);
      doc.text(leftText, marginX, 290);
      doc.text(`Page ${i} of ${total}`, pageWidth - marginX, 290, { align: 'right' });
    }
  };

  return { addSectionTitle, addText, addMetricBoxes, addGoalRow, addFooterAllPages, ensureSpace, addGap: (n: number) => { y += n; } };
}

export function downloadWeekPdf(data: WeekExportData): void {
  const { profile, weekStart, weekEnd, review, weekGoals, nextWeekGoals, habits, habitLogs, insight } = data;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const startY = drawPdfHeader(
    doc,
    'Weekly Review Summary',
    `Week of ${formatWeekRange(weekStart, weekEnd)}   ·   ${profile.displayName || 'Member'}   ·   ${formatReviewStatus(review?.status)}`,
  );
  const w = createPdfWriter(doc, startY);

  const doneGoals = weekGoals.filter((g) => g.status === 'completed').length;
  const activeHabits = habits.filter((h) => !h.archived);
  const weekHabitChecks = habitLogs.filter(
    (l) => l.completed && l.date >= weekStart && l.date <= weekEnd && activeHabits.some((h) => h.id === l.habitId),
  ).length;

  w.addMetricBoxes([
    { label: 'Weekly Score', value: review ? `${review.productivityScore} / 100` : '—' },
    { label: 'Rating & Energy', value: review ? `${review.weeklyRating}/10 · ${review.energyLevel}/10` : '—' },
    { label: 'Goals Completed', value: `${doneGoals} / ${weekGoals.length}` },
    { label: 'Habit Check-offs', value: `${weekHabitChecks}` },
  ]);

  w.addSectionTitle('1. Wins & Highlights');
  if (review?.wentWell) w.addText(review.wentWell);
  if (review?.achievements?.length) {
    for (const a of review.achievements) w.addText(`• ${a}`, { indent: 3, spaceAfter: 1 });
  }
  if (review?.achievementTags?.length) {
    w.addText(`Themes: ${review.achievementTags.join(', ')}`, { size: 8.5, color: [82, 82, 91] });
  }
  if (!review?.wentWell && !review?.achievements?.length) {
    w.addText('No wins recorded yet.', { color: [113, 113, 122] });
  }

  w.addSectionTitle('2. Roadblocks & Reflections');
  if (review?.mood) w.addText(`Mood: ${getMoodLabel(review.mood)}`, { size: 8.8, bold: true });
  if (review?.slipped) w.addText(review.slipped);
  if (review?.obstacles?.length) {
    w.addText('Main blockers:', { bold: true, size: 9 });
    for (const o of review.obstacles) w.addText(`• ${o}`, { indent: 3, spaceAfter: 1 });
  }
  if (review?.distractions?.length) {
    w.addText('Distractions:', { bold: true, size: 9 });
    for (const d of review.distractions) w.addText(`• ${d}`, { indent: 3, spaceAfter: 1 });
  }
  if (review?.improvementNotes) w.addText(`Improvement notes: ${review.improvementNotes}`, { size: 9 });
  if (review?.biggestAchievement || review?.biggestLesson || review?.oneThingToImprove) {
    if (review.biggestAchievement) w.addText(`Biggest win: ${review.biggestAchievement}`, { bold: true, size: 9 });
    if (review.biggestLesson) w.addText(`Biggest lesson: ${review.biggestLesson}`, { size: 9 });
    if (review.oneThingToImprove) w.addText(`One small change: ${review.oneThingToImprove}`, { size: 9 });
  }
  if (!review?.slipped && !review?.obstacles?.length && !review?.improvementNotes) {
    w.addText('No roadblocks recorded.', { color: [113, 113, 122] });
  }

  w.addSectionTitle("3. This Week's Goals");
  if (weekGoals.length === 0) {
    w.addText('No goals logged for this week.', { color: [113, 113, 122] });
  } else {
    for (const g of weekGoals) w.addGoalRow(g);
  }

  if (nextWeekGoals.length > 0) {
    w.addSectionTitle(`4. Next Week's Top Goals (${formatWeekRange(addDays(weekStart, 7))})`);
    for (const g of nextWeekGoals) w.addGoalRow(g);
  }

  if (activeHabits.length > 0) {
    w.addSectionTitle('Daily Habits Consistency');
    for (const h of activeHabits) {
      const count = habitLogs.filter(
        (l) => l.completed && l.habitId === h.id && l.date >= weekStart && l.date <= weekEnd,
      ).length;
      w.addText(`• ${h.name} (${h.category}) — ${count} / ${h.targetDaysPerWeek} days`, {
        size: 9,
        indent: 2,
        spaceAfter: 1.2,
      });
    }
  }

  if (insight) {
    w.addSectionTitle('AI Summary & Recommendations');
    w.addText(insight.weeklySummary, { bold: true, size: 9.5 });
    if (insight.achievements.length > 0) {
      w.addText('Key achievements:', { bold: true, size: 9 });
      for (const a of insight.achievements) w.addText(`• ${a}`, { indent: 3, spaceAfter: 1 });
    }
    if (insight.recommendations.length > 0) {
      w.addText('Recommendations for next week:', { bold: true, size: 9 });
      for (const r of insight.recommendations) w.addText(`• ${r}`, { indent: 3, spaceAfter: 1 });
    }
    if (insight.nextWeekStrategy) {
      w.addText(`Next week's plan: ${insight.nextWeekStrategy}`, { size: 9 });
    }
    if (insight.motivationalMessage) {
      w.addText(insight.motivationalMessage, { size: 8.8, color: [82, 82, 91] });
    }
  }

  w.addFooterAllPages(`Weekly Review · Generated ${new Date().toISOString().slice(0, 10)}`);
  doc.save(`weekly-review-${weekStart}.pdf`);
}

export interface PeriodExportData {
  profile: UserProfile;
  periodLabel: string;
  periodSlug: string;
  today: string;
  reviews: WeeklyReview[];
  goals: Goal[];
  habitLogs: HabitLog[];
  insights: AiInsight[];
}

export function buildPeriodMarkdown(data: PeriodExportData): string {
  const { profile, periodLabel, today, reviews, goals, habitLogs, insights } = data;
  const completedReviews = reviews.filter((r) => r.status === 'completed');
  const avgScore =
    completedReviews.length > 0
      ? Math.round(completedReviews.reduce((s, r) => s + r.productivityScore, 0) / completedReviews.length)
      : 0;
  const completedGoals = goals.filter((g) => g.status === 'completed').length;

  const lines: string[] = [];
  lines.push(`# Weekly Review Report — ${periodLabel}`);
  lines.push('');
  lines.push(`- **Member:** ${profile.displayName || 'Member'}`);
  lines.push(`- **Generated:** ${today}`);
  lines.push(`- **Reviews Completed:** ${completedReviews.length}`);
  lines.push(`- **Avg Score:** ${avgScore} / 100`);
  lines.push(`- **Goals Completed:** ${completedGoals} / ${goals.length}`);
  lines.push(`- **Habit Completions:** ${habitLogs.length}`);
  lines.push('');

  if (reviews.length === 0) {
    lines.push('_No weekly reviews recorded in this period yet._');
  } else {
    for (const r of reviews) {
      const ins = insights.find((i) => i.weekStart === r.weekStart);
      const weekGoals = goals.filter((g) => g.weekStart === r.weekStart);
      lines.push(`## Week of ${formatWeekRange(r.weekStart, r.weekEnd)}`);
      lines.push('');
      lines.push(`**Status:** ${formatReviewStatus(r.status)} · **Score:** ${r.productivityScore}/100 · **Rating:** ${r.weeklyRating}/10 · **Energy:** ${r.energyLevel}/10`);
      lines.push('');
      if (r.wentWell) lines.push(`**What went well:** ${r.wentWell}\n`);
      if (r.slipped) lines.push(`**What slipped:** ${r.slipped}\n`);
      if (r.biggestAchievement) lines.push(`**Biggest win:** ${r.biggestAchievement}\n`);
      if (r.biggestLesson) lines.push(`**Biggest lesson:** ${r.biggestLesson}\n`);
      if (weekGoals.length > 0) {
        lines.push('**Goals:**');
        for (const g of weekGoals) {
          lines.push(`- [${g.status === 'completed' ? 'x' : ' '}] ${g.title} (${g.progress}% · ${g.priority})`);
        }
        lines.push('');
      }
      if (ins) {
        lines.push(`**AI Summary:** ${ins.weeklySummary}`);
        if (ins.recommendations.length > 0) {
          lines.push('');
          for (const rec of ins.recommendations) lines.push(`- ${rec}`);
        }
        lines.push('');
      }
      lines.push('---');
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function downloadPeriodMarkdown(data: PeriodExportData): void {
  const md = buildPeriodMarkdown(data);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
  triggerDownload(blob, `weekly-review-${data.periodSlug}-report-${data.today}.md`);
}

export function downloadPeriodPdf(data: PeriodExportData): void {
  const { profile, periodLabel, periodSlug, today, reviews, goals, habitLogs, insights } = data;
  const completedReviews = reviews.filter((r) => r.status === 'completed');
  const avgScore =
    completedReviews.length > 0
      ? Math.round(completedReviews.reduce((s, r) => s + r.productivityScore, 0) / completedReviews.length)
      : 0;
  const completedGoals = goals.filter((g) => g.status === 'completed').length;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const startY = drawPdfHeader(
    doc,
    'Weekly Review Summary Report',
    `${profile.displayName || 'Member'}   ·   ${periodLabel}   ·   Generated ${today}`,
  );
  const w = createPdfWriter(doc, startY);

  w.addMetricBoxes([
    { label: 'Reviews Completed', value: `${completedReviews.length}` },
    { label: 'Avg Weekly Score', value: `${avgScore} / 100` },
    { label: 'Goals Completed', value: `${completedGoals} / ${goals.length}` },
    { label: 'Habit Check-offs', value: `${habitLogs.length}` },
  ]);

  if (reviews.length === 0) {
    w.addText('No weekly reviews recorded in this period yet.', { color: [113, 113, 122] });
  } else {
    for (const r of reviews) {
      w.addSectionTitle(`Week of ${formatWeekRange(r.weekStart, r.weekEnd)}`);
      w.addText(
        `Status: ${formatReviewStatus(r.status)}  ·  Score: ${r.productivityScore}/100  ·  Rating: ${r.weeklyRating}/10  ·  Energy: ${r.energyLevel}/10`,
        { size: 8.5, color: [113, 113, 122] },
      );
      if (r.wentWell) w.addText(`Went well: ${r.wentWell}`);
      if (r.slipped) w.addText(`Slipped: ${r.slipped}`);
      if (r.biggestAchievement) w.addText(`Biggest win: ${r.biggestAchievement}`, { bold: true, size: 9 });
      if (r.biggestLesson) w.addText(`Biggest lesson: ${r.biggestLesson}`, { size: 9 });

      const weekGoals = goals.filter((g) => g.weekStart === r.weekStart);
      if (weekGoals.length > 0) {
        w.addText('Goals:', { bold: true, size: 9 });
        for (const g of weekGoals) w.addGoalRow(g);
      }

      const ins = insights.find((i) => i.weekStart === r.weekStart);
      if (ins) {
        w.addText(`AI Summary: ${ins.weeklySummary}`, { size: 9, color: [39, 39, 42] });
        if (ins.recommendations.length > 0) {
          for (const rec of ins.recommendations) w.addText(`• ${rec}`, { indent: 3, size: 8.6, spaceAfter: 0.8 });
        }
      }
      w.addGap(3);
    }
  }

  w.addFooterAllPages(`Weekly Review · ${periodLabel} Report · Generated ${today}`);
  doc.save(`weekly-review-${periodSlug}-report-${today}.pdf`);
}
