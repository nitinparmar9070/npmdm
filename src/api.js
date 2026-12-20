export function getToken(scopeKey = 'admin') {
  return localStorage.getItem(`npsuremdm_token_${scopeKey}`) || '';
}

export function setToken(token, scopeKey = 'admin') {
  const k = `npsuremdm_token_${scopeKey}`;
  if (token) localStorage.setItem(k, token);
  else localStorage.removeItem(k);
}

export async function apiRequest(path, options = {}, scopeKey = 'admin') {
  const token = getToken(scopeKey);
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}
