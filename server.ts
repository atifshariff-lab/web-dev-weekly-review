import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-helium';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getToneInstruction(tone: string | undefined): string {
  switch (tone) {
    case 'direct':
      return 'Adopt a direct, pragmatic, concise tone. Skip fluff, highlight concrete patterns, and give crisp actionable steps.';
    case 'encouraging':
      return 'Adopt a warm, encouraging, supportive tone that celebrates genuine progress while gently pointing out realistic improvements.';
    default:
      return 'Adopt an analytical, structured, calm tone grounded strictly in the user’s recorded data.';
  }
}

function formatLocalTime(timezone: string): { localDay: string; localTime: string } {
  let safeTz = timezone || 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: safeTz });
  } catch {
    safeTz = 'UTC';
  }
  const now = new Date();
  const localDay = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: safeTz }).format(now);
  const localTime = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: safeTz,
  }).format(now);
  return { localDay, localTime };
}

function extractErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    const msg = err.message;
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
      return 'The Gemini API key could not be verified. Please check Settings > Secrets.';
    }
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      return 'AI request quota reached for now. Please wait a moment and try again.';
    }
    return msg;
  }
  return 'Unexpected server error while contacting Gemini.';
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/ai/analyze-review', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'AI insights are not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.' });
      return;
    }

    const { aiTone, currentReview, weekGoals, nextWeekGoals, habitSummary, previousReviews } = req.body ?? {};
    if (!currentReview || typeof currentReview !== 'object') {
      res.status(400).json({ error: 'Missing weekly review data.' });
      return;
    }

    const promptPayload = {
      currentReview,
      weekGoals: Array.isArray(weekGoals) ? weekGoals.slice(0, 20) : [],
      nextWeekGoals: Array.isArray(nextWeekGoals) ? nextWeekGoals.slice(0, 10) : [],
      habitSummary: Array.isArray(habitSummary) ? habitSummary.slice(0, 30) : [],
      previousReviews: Array.isArray(previousReviews) ? previousReviews.slice(0, 6) : [],
    };

    const systemInstruction = [
      'You are a personal weekly review analyst helping a user reflect honestly on their week.',
      getToneInstruction(typeof aiTone === 'string' ? aiTone : undefined),
      'Ground every observation strictly in the JSON data provided. Never invent events, numbers, or habits that are not present.',
      'If a section has little data, acknowledge it briefly and keep guidance practical and realistic.',
      'Return valid JSON matching the requested schema exactly.',
    ].join(' ');

    try {
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: systemInstruction,
        input: `Analyze this weekly review and return structured personal growth insights:\n${JSON.stringify(promptPayload)}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              weekly_summary: { type: 'string', description: '2-3 sentence honest synthesis of the week.' },
              achievements: {
                type: 'array',
                items: { type: 'string' },
                description: '2-5 concrete wins drawn from the review and completed goals.',
              },
              improvement_areas: {
                type: 'array',
                items: { type: 'string' },
                description: '1-4 realistic areas to improve next week.',
              },
              recurring_obstacles: {
                type: 'array',
                items: { type: 'string' },
                description: 'Recurring blockers or friction patterns observed across this or previous reviews.',
              },
              productivity_observations: { type: 'string', description: 'Observations linking energy, mood, rating, and execution.' },
              goal_analysis: { type: 'string', description: 'Concise analysis of current and next-week goals.' },
              habit_observations: { type: 'string', description: 'Observations about habit consistency this week.' },
              unfinished_goal_reasons: { type: 'string', description: 'Likely reasons unfinished goals slipped, grounded in notes.' },
              recommendations: {
                type: 'array',
                items: { type: 'string' },
                description: '3-5 specific, small, doable recommendations for next week.',
              },
              next_week_strategy: { type: 'string', description: 'Clear 2-3 sentence game plan for the coming week.' },
              motivational_message: { type: 'string', description: 'Brief grounded closing note (1-2 sentences).' },
            },
            required: [
              'weekly_summary',
              'achievements',
              'improvement_areas',
              'recurring_obstacles',
              'productivity_observations',
              'goal_analysis',
              'habit_observations',
              'unfinished_goal_reasons',
              'recommendations',
              'next_week_strategy',
              'motivational_message',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'The AI returned an empty summary. Please try again.' });
        return;
      }
      const analysis = JSON.parse(raw);
      res.json({ analysis, modelUsed: MODEL_NAME });
    } catch (err) {
      console.error('analyze-review error:', err);
      res.status(502).json({ error: extractErrorMessage(err) });
    }
  });

  app.get('/api/automation/status', (req, res) => {
    const tz = typeof req.query.timezone === 'string' ? req.query.timezone : 'UTC';
    const { localDay, localTime } = formatLocalTime(tz);
    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
    res.json({
      smtpConfigured,
      localDay,
      localTime,
      timezone: tz,
    });
  });

  app.post('/api/automation/test-email', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
    if (!email) {
      res.status(400).json({ delivered: false, error: 'Please enter an email address first.' });
      return;
    }
    if (!smtpConfigured) {
      res.status(501).json({
        delivered: false,
        error: 'Email delivery (SMTP) is not configured on this server. In-app and browser push reminders remain active.',
      });
      return;
    }
    res.json({
      delivered: false,
      error: 'SMTP credentials detected, though mail transport is not attached in this environment.',
    });
  });

  app.post('/api/automation/check', (req, res) => {
    const tz = typeof req.body?.timezone === 'string' ? req.body.timezone : 'UTC';
    const { localDay, localTime } = formatLocalTime(tz);
    res.json({ ok: true, localDay, localTime });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Weekly Review server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
