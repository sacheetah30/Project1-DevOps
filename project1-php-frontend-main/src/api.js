// Base URL comes from the .env file (VITE_API_URL). Defaults to "/api",
// which nginx (in Docker) or the Vite dev proxy forwards to Laravel.
const API_URL = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const isForm = options.body instanceof FormData;
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    // Let the browser set the multipart boundary for FormData bodies
    headers: isForm ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.errors = data.errors || {};
    throw err;
  }
  return data;
}

// Products are sent as multipart/form-data so an image file can be included.
function toFormData(fields, method) {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    if (typeof v === 'boolean') v = v ? '1' : '0';
    fd.append(k, v);
  });
  // PHP only parses multipart bodies on POST, so updates use POST + _method=PUT
  if (method) fd.append('_method', method);
  return fd;
}

export const api = {
  health: () => request('/health'),
  list: () => request('/products'),
  create: (fields) => request('/products', { method: 'POST', body: toFormData(fields) }),
  update: (id, fields) => request(`/products/${id}`, { method: 'POST', body: toFormData(fields, 'PUT') }),
  remove: (id) => request(`/products/${id}`, { method: 'DELETE' }),
};
