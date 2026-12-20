/**
 * Drop-in Cloudflare D1 Worker client for server/server.js.
 * Mirrors the Supabase JS query builder (.from().select().eq().order()..., .rpc())
 * while talking exclusively to Cloudflare Worker (CF_MAIN_API_URL) via X-Internal-Secret.
 */

const CF_MAIN_API_URL = (process.env.CF_MAIN_API_URL || 'https://api.skilmatrix.site').trim().replace(/\/+$/, '').replace(/\/api$/i, '');
const CF_INTERNAL_SECRET = process.env.CF_INTERNAL_SECRET || '';

async function callWorker(path, body) {
  const apiUrl = (process.env.CF_MAIN_API_URL || CF_MAIN_API_URL).trim().replace(/\/+$/, '').replace(/\/api$/i, '');
  const secret = (process.env.CF_INTERNAL_SECRET || CF_INTERNAL_SECRET || '').trim();
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'SKiL-MATRiX-Server/1.0'
  };
  if (secret) headers['X-Internal-Secret'] = secret;

  const res = await fetch(`${apiUrl}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { data: null, error: { message: json.error || `HTTP ${res.status}` } };
  }
  return { data: json.data ?? json, error: json.error ? { message: json.error } : null };
}

class CfQueryBuilder {
  constructor(table) {
    this._table = table;
    this._action = 'select';
    this._columns = '*';
    this._filters = [];
    this._order = null;
    this._limit = null;
    this._data = null;
    this._single = false;
  }

  select(columns = '*', opts = {}) {
    if (this._action === 'select') this._columns = columns;
    if (opts && opts.head === true) this._countOnly = true;
    return this;
  }

  insert(rows) {
    this._action = 'insert';
    this._data = rows;
    return this;
  }

  upsert(rows) {
    this._action = 'upsert';
    this._data = rows;
    return this;
  }

  update(obj) {
    this._action = 'update';
    this._data = obj;
    return this;
  }

  delete() {
    this._action = 'delete';
    return this;
  }

  eq(col, val) {
    this._filters.push({ col, op: 'eq', val });
    return this;
  }

  neq(col, val) {
    this._filters.push({ col, op: 'neq', val });
    return this;
  }

  in(col, val) {
    this._filters.push({ col, op: 'in', val });
    return this;
  }

  ilike(col, val) {
    this._filters.push({ col, op: 'ilike', val });
    return this;
  }

  like(col, val) {
    this._filters.push({ col, op: 'like', val });
    return this;
  }

  gt(col, val) {
    this._filters.push({ col, op: 'gt', val });
    return this;
  }

  gte(col, val) {
    this._filters.push({ col, op: 'gte', val });
    return this;
  }

  lt(col, val) {
    this._filters.push({ col, op: 'lt', val });
    return this;
  }

  lte(col, val) {
    this._filters.push({ col, op: 'lte', val });
    return this;
  }

  or(expr) {
    this._orExpr = expr;
    return this;
  }

  order(col, opts = {}) {
    this._order = { col, ascending: opts.ascending !== false };
    return this;
  }

  limit(n) {
    this._limit = Number(n);
    return this;
  }

  single() {
    this._single = true;
    this._limit = 1;
    return this;
  }

  maybeSingle() {
    return this.single();
  }

  then(resolve, reject) {
    // Map legacy `firebase_uid` filter on user_plans/users to `uid` in unified D1 `users` table
    const mappedFilters = this._filters.map((f) => {
      if ((this._table === 'user_plans' || this._table === 'users' || this._table === 'profiles') && f.col === 'firebase_uid') {
        return { ...f, col: 'uid' };
      }
      return f;
    });

    let payloadData = this._data;
    if ((this._table === 'user_plans' || this._table === 'users' || this._table === 'profiles') && payloadData) {
      const fixRow = (r) => {
        if (!r || typeof r !== 'object') return r;
        const copy = { ...r };
        if (copy.firebase_uid && !copy.uid) {
          copy.uid = copy.firebase_uid;
          delete copy.firebase_uid;
        }
        return copy;
      };
      payloadData = Array.isArray(payloadData) ? payloadData.map(fixRow) : fixRow(payloadData);
    }

    return callWorker('/api/db/query', {
      table: this._table,
      action: this._action,
      columns: this._columns,
      filters: mappedFilters,
      orExpr: this._orExpr || null,
      order: this._order,
      limit: this._limit,
      data: payloadData,
      single: this._single,
      countOnly: Boolean(this._countOnly)
    }).then(resolve, reject);
  }
}

function createCloudflareDbClient() {
  return {
    from(table) {
      return new CfQueryBuilder(table);
    },
    async rpc(name, params = {}) {
      return callWorker(`/api/db/rpc/${encodeURIComponent(name)}`, params);
    }
  };
}

module.exports = { createCloudflareDbClient };
