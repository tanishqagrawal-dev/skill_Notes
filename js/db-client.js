/**
 * SKiL MATRiX Unified Cloudflare DB Client (Zero Supabase)
 * Drop-in query builder talking exclusively to Cloudflare Worker (api.skilmatrix.site).
 */

const CF_API_BASE = (window.CF_MAIN_API_URL || 'https://api.skilmatrix.site').replace(/\/+$/, '');

async function getFirebaseAuthHeader() {
  try {
    if (window.auth) {
      if (typeof window.auth.authStateReady === 'function') {
        await Promise.race([
          window.auth.authStateReady(),
          new Promise((r) => setTimeout(r, 1500))
        ]);
      }
      if (window.auth.currentUser && typeof window.auth.currentUser.getIdToken === 'function') {
        const token = await window.auth.currentUser.getIdToken();
        if (token) return { Authorization: `Bearer ${token}` };
      }
    }
    const cached = localStorage.getItem('firebase_id_token') || sessionStorage.getItem('firebase_id_token');
    if (cached) return { Authorization: `Bearer ${cached}` };
  } catch {}
  return {};
}

async function workerRequest(path, body) {
  const authHeaders = await getFirebaseAuthHeader();
  const res = await fetch(`${CF_API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify(body)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { data: null, count: 0, error: { message: json.error || `Request failed (${res.status})` } };
  }
  return {
    data: json.data ?? json,
    count: json.count ?? (Array.isArray(json.data) ? json.data.length : 0),
    error: json.error ? { message: json.error } : null
  };
}

class BrowserDbQuery {
  constructor(table) {
    this._table = table;
    this._action = 'select';
    this._columns = '*';
    this._filters = [];
    this._orExpr = null;
    this._order = null;
    this._limit = null;
    this._offset = null;
    this._data = null;
    this._single = false;
    this._countOnly = false;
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

  is(col, val) {
    this._filters.push({ col, op: val === null ? 'is_null' : 'eq', val });
    return this;
  }

  not(col, op, val) {
    if (op === 'is' && val === null) this._filters.push({ col, op: 'not_null', val: null });
    else this._filters.push({ col, op: 'neq', val });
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

  range(from, to) {
    this._offset = Math.max(0, Number(from) || 0);
    this._limit = Math.max(1, (Number(to) || 0) - this._offset + 1);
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
    return workerRequest('/api/db/query', {
      table: this._table,
      action: this._action,
      columns: this._columns,
      filters: this._filters,
      orExpr: this._orExpr,
      order: this._order,
      limit: this._limit,
      offset: this._offset,
      data: this._data,
      single: this._single,
      countOnly: this._countOnly
    }).then(resolve, reject);
  }
}

export const dbClient = {
  from(table) {
    return new BrowserDbQuery(table);
  },
  async rpc(name, params = {}) {
    return workerRequest(`/api/db/rpc/${encodeURIComponent(name)}`, params);
  },
  storage: {
    from(bucket) {
      return {
        async upload(filePath, file, opts = {}) {
          try {
            const authHeaders = await getFirebaseAuthHeader();
            const cleanPath = String(filePath || '').replace(/^\/+/, '');
            const res = await fetch(
              `${CF_API_BASE}/api/storage/upload?bucket=${encodeURIComponent(bucket)}&path=${encodeURIComponent(cleanPath)}`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': opts.contentType || file?.type || 'application/octet-stream',
                  ...authHeaders
                },
                body: file
              }
            );
            const json = await res.json().catch(() => ({}));
            if (!res.ok) return { data: null, error: { message: json.error || `Upload failed (${res.status})` } };
            return { data: { path: json.key || `${bucket}/${cleanPath}` }, error: null };
          } catch (e) {
            return { data: null, error: { message: e.message || 'Upload error' } };
          }
        },
        getPublicUrl(filePath) {
          const cleanPath = String(filePath || '').replace(/^\/+/, '');
          const key = cleanPath.startsWith(`${bucket}/`) ? cleanPath : `${bucket}/${cleanPath}`;
          return { data: { publicUrl: `${CF_API_BASE}/api/assets/${key}` } };
        }
      };
    }
  },
  channel() {
    return {
      on() { return this; },
      subscribe() { return { unsubscribe() {} }; }
    };
  },
  removeChannel() {
    return Promise.resolve('ok');
  }
};

export const supabase = dbClient;
window.skilDb = dbClient;
window.supabase = dbClient;
export default dbClient;
