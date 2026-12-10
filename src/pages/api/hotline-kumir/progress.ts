import type { APIRoute } from 'astro';
import Database from 'better-sqlite3';
import path from 'path';
import {
  TOTAL_CAMPAIGN_LEVELS,
  ensureHotlineKumirProgressSchema,
  getStudentHotlineProgress,
  upsertHotlineKumirProgress,
} from '../../../lib/hotline-kumir-progress';

const NO_CACHE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

let progressDb: Database.Database | null = null;
let schemaEnsured = false;

function getProgressDb(): Database.Database {
  if (!progressDb || !progressDb.open) {
    const dbPath = path.join(process.cwd(), 'telemetry.db');
    progressDb = new Database(dbPath);
    try {
      progressDb.pragma('journal_mode = WAL');
      progressDb.pragma('synchronous = NORMAL');
      progressDb.pragma('busy_timeout = 5000');
    } catch {
      // Ignore pragma errors if DB is read-only
    }
    schemaEnsured = false;
  }
  if (!schemaEnsured) {
    ensureHotlineKumirProgressSchema(progressDb);
    schemaEnsured = true;
  }
  return progressDb;
}

export const GET: APIRoute = async ({ request }) => {
  const url = new URL(request.url);
  const firstName = url.searchParams.get('firstName')?.trim() || '';
  const lastName = url.searchParams.get('lastName')?.trim() || '';
  const className = url.searchParams.get('className')?.trim() || '';

  if (!firstName || !lastName || !className) {
    return new Response(JSON.stringify({ success: false, error: 'Missing parameters' }), {
      status: 400,
      headers: NO_CACHE_HEADERS,
    });
  }

  try {
    const db = getProgressDb();
    const summary = getStudentHotlineProgress(db, { firstName, lastName, className });
    return new Response(JSON.stringify({ success: true, ...summary }), {
      status: 200,
      headers: NO_CACHE_HEADERS,
    });
  } catch (err) {
    console.error('hotline-kumir progress GET error:', err);
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Database temporarily unavailable',
      }),
      {
        status: 503,
        headers: NO_CACHE_HEADERS,
      }
    );
  }
};

export const POST: APIRoute = async ({ request }) => {
  let firstName = '';
  let lastName = '';
  let className = '';
  let levelId = NaN;

  try {
    const body = await request.json();
    firstName = String(body.firstName || body.student_firstName || '').trim();
    lastName = String(body.lastName || body.student_lastName || '').trim();
    className = String(body.className || body.student_class || '').trim();
    levelId = parseInt(String(body.levelId || body.level || ''), 10);

    if (!firstName || !lastName || !className || isNaN(levelId) || levelId < 1 || levelId > TOTAL_CAMPAIGN_LEVELS) {
      return new Response(
        JSON.stringify({ success: false, error: `Invalid student or levelId (1..${TOTAL_CAMPAIGN_LEVELS})` }),
        {
          status: 400,
          headers: NO_CACHE_HEADERS,
        }
      );
    }

    const gradeRaw = String(body.grade || 'C').toUpperCase();
    const grade = (['S', 'A', 'B', 'C'].includes(gradeRaw) ? gradeRaw : 'C') as 'S' | 'A' | 'B' | 'C';
    const styleRaw = String(body.styleBadge || 'ESCAPE').toUpperCase();
    const styleBadge = (['GHOST', 'ESCAPE', 'COMBAT'].includes(styleRaw) ? styleRaw : 'ESCAPE') as
      | 'GHOST'
      | 'ESCAPE'
      | 'COMBAT';

    const db = getProgressDb();
    const summary = upsertHotlineKumirProgress(db, {
      firstName,
      lastName,
      className,
      levelId,
      grade,
      score: Math.max(0, parseInt(String(body.score || 0), 10) || 0),
      styleBadge,
      maskId: String(body.maskId || body.mask || 'richard'),
      locCount: Math.max(0, parseInt(String(body.locCount || body.lines_of_code || 0), 10) || 0),
      usedLoops: Boolean(body.usedLoops ?? body.used_loops),
      usedConditions: Boolean(body.usedConditions ?? body.used_conditions),
      usedSubprograms: Boolean(body.usedSubprograms ?? body.used_subprograms),
      linuxCommandsCount: Math.max(
        0,
        parseInt(String(body.linuxCommandsCount || body.linux_commands_count || 0), 10) || 0
      ),
      timeSpentSec: Math.max(1, parseInt(String(body.timeSpentSec || body.time_spent_sec || 1), 10) || 1),
    });

    return new Response(JSON.stringify({ success: true, ...summary }), {
      status: 200,
      headers: NO_CACHE_HEADERS,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'LEVEL_LOCKED') {
      const currentLevel = (err as Error & { currentLevel?: number }).currentLevel;
      console.warn('hotline-kumir progress POST LEVEL_LOCKED:', {
        firstName,
        lastName,
        className,
        levelId,
        currentLevel,
      });
      return new Response(
        JSON.stringify({
          success: false,
          code: 'LEVEL_LOCKED',
          error: 'Previous levels must be completed first',
          currentLevel,
        }),
        {
          status: 403,
          headers: NO_CACHE_HEADERS,
        }
      );
    }
    console.error('hotline-kumir progress POST error:', err);
    return new Response(JSON.stringify({ success: false, error: 'Database error' }), {
      status: 500,
      headers: NO_CACHE_HEADERS,
    });
  }
};
