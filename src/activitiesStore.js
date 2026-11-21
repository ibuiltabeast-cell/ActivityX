const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

const STORAGE_KEY = 'user_activities';

const SAMPLE_TITLES = [
  '30-minute cardio & stretch workout',
  'Code review for team pull requests',
  'Explore modern web app architecture'
];

function isSampleList(list) {
  if (!Array.isArray(list) || list.length !== SAMPLE_TITLES.length) return false;
  const titles = list.map((item) => item && item.title).sort();
  const sample = SAMPLE_TITLES.slice().sort();
  return titles.every((title, index) => title === sample[index]);
}

export function resolveRecord(current, payload) {
  const activities = Array.isArray(payload) ? payload : payload && payload.activities;
  if (!Array.isArray(activities)) {
    return { error: 'Payload must include an activities array', status: 400 };
  }

  const updatedAt = (payload && !Array.isArray(payload) && payload.updatedAt) || new Date().toISOString();
  if (current && current.updatedAt && updatedAt < current.updatedAt) {
    return {
      conflict: true,
      status: 409,
      record: current
    };
  }

  const currentActivities = current && Array.isArray(current.activities) ? current.activities : [];
  const allowEmpty = Boolean(payload && !Array.isArray(payload) && payload.allowEmpty);
  const replacesRealList = currentActivities.length > 0 && !isSampleList(currentActivities) && (activities.length === 0 || isSampleList(activities));
  if (replacesRealList && !(activities.length === 0 && allowEmpty)) {
    return {
      conflict: true,
      status: 409,
      record: current
    };
  }

  const source = payload && !Array.isArray(payload) ? payload : {};
  const previous = current || {};
  const pick = (key, fallback) => (Object.prototype.hasOwnProperty.call(source, key) ? source[key] : (previous[key] ?? fallback));

  return {
    conflict: false,
    status: 200,
    record: {
      updatedAt,
      activities,
      days: pick('days', {}),
      history: pick('history', {}),
      todos: pick('todos', []),
      activeDate: pick('activeDate', null)
    }
  };
}

export function recordForClient(record) {
  if (!record) {
    return {
      updatedAt: null,
      activities: null,
      days: null,
      history: null,
      todos: null,
      activeDate: null
    };
  }
  const has = (key) => Object.prototype.hasOwnProperty.call(record, key);
  return {
    updatedAt: record.updatedAt,
    activities: record.activities,
    days: has('days') ? record.days : null,
    history: has('history') ? record.history : null,
    todos: has('todos') ? record.todos : null,
    activeDate: has('activeDate') ? record.activeDate : null
  };
}

export function normalizeStored(stored) {
  if (!stored) return null;
  if (Array.isArray(stored)) {
    return { updatedAt: '1970-01-01T00:00:00.000Z', activities: stored };
  }
  if (Array.isArray(stored.activities)) return stored;
  return null;
}

export async function handleActivitiesRequest(request, env) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: CORS_HEADERS });
  }

  if (!env || !env.ACTIVITIES_KV) {
    return json({
      synced: false,
      message: 'KV namespace not bound. This device will keep a local copy.'
    }, request.method === 'POST' ? 400 : 200);
  }

  const current = normalizeStored(await env.ACTIVITIES_KV.get(STORAGE_KEY, 'json'));

  if (request.method === 'GET') {
    return json({
      synced: true,
      ...recordForClient(current)
    });
  }

  if (request.method === 'POST') {
    let payload;
    try {
      payload = await request.json();
    } catch (err) {
      return json({ error: 'Invalid JSON payload', details: err.message }, 400);
    }

    const result = resolveRecord(current, payload);
    if (result.error) return json({ error: result.error }, result.status);
    if (result.conflict) {
      return json({
        synced: true,
        conflict: true,
        ...recordForClient(result.record)
      }, 409);
    }

    await env.ACTIVITIES_KV.put(STORAGE_KEY, JSON.stringify(result.record));
    return json({
      synced: true,
      updatedAt: result.record.updatedAt,
      count: result.record.activities.length
    });
  }

  return new Response('Method not allowed', { status: 405, headers: CORS_HEADERS });
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
}
