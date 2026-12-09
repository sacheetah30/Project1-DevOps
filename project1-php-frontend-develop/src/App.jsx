import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import Shelf from './components/Shelf';
import ProductDrawer from './components/ProductDrawer';
import {
  IconAlert, IconBox, IconCheck, IconClose, IconEdit, IconGrid, IconList, IconPlus, IconRefresh, IconSearch, IconTrash,
} from './components/Icons';
import { formatMoney, formatNumber, stockStatus, STATUS_LABEL } from './stock';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'ok', label: 'In stock' },
  { key: 'low', label: 'Running low' },
  { key: 'out', label: 'Out of stock' },
];

const SORTS = {
  newest: { label: 'Newest first', fn: (a, b) => b.id - a.id },
  name: { label: 'Name A–Z', fn: (a, b) => a.name.localeCompare(b.name) },
  price: { label: 'Price, high to low', fn: (a, b) => b.price - a.price },
  qty: { label: 'Fewest units first', fn: (a, b) => a.quantity - b.quantity },
};

const HEALTH_POLL_MS = 30000;

function useToasts() {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);
  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (text, tone = 'ok') => {
      const id = ++nextId.current;
      setToasts((t) => [...t, { id, text, tone }]);
      setTimeout(() => dismiss(id), 4000);
    },
    [dismiss],
  );
  return { toasts, push, dismiss };
}

export default function App() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [health, setHealth] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('newest');
  const [view, setView] = useState(() => localStorage.getItem('view') || 'grid');
  const [drawer, setDrawer] = useState(null); // null | {} (new) | product (edit)
  const [confirmId, setConfirmId] = useState(null);
  const { toasts, push, dismiss } = useToasts();
  const searchRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setProducts(await api.list());
    } catch (e) {
      setLoadError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const check = () => api.health().then(setHealth).catch(() => setHealth({ database: 'unreachable' }));
    check();
    const t = setInterval(check, HEALTH_POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => localStorage.setItem('view', view), [view]);

  // "/" focuses search, "n" opens a new product.
  useEffect(() => {
    const onKey = (e) => {
      if (drawer || /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.key === '/') { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === 'n') { e.preventDefault(); setDrawer({}); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);

  const stats = useMemo(() => {
    const units = products.reduce((s, p) => s + (Number(p.quantity) || 0), 0);
    const value = products.reduce((s, p) => s + (Number(p.price) || 0) * (Number(p.quantity) || 0), 0);
    const counts = { ok: 0, low: 0, out: 0 };
    products.forEach((p) => counts[stockStatus(p.quantity)]++);
    return { units, value, counts };
  }, [products]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => filter === 'all' || stockStatus(p.quantity) === filter)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q))
      .sort(SORTS[sort].fn);
  }, [products, query, filter, sort]);

  const highlight = query || filter !== 'all' ? new Set(visible.map((p) => p.id)) : null;

  const onSave = async (fields) => {
    const editing = Boolean(drawer?.id);
    if (editing) await api.update(drawer.id, fields);
    else await api.create(fields);
    push(editing ? `Saved changes to ${fields.name}` : `Added ${fields.name}`);
    setDrawer(null);
    load();
  };

  const onDelete = async (p) => {
    setConfirmId(null);
    const before = products;
    setProducts((list) => list.filter((x) => x.id !== p.id)); // optimistic
    try {
      await api.remove(p.id);
      push(`Deleted ${p.name}`);
    } catch (err) {
      setProducts(before);
      push(`Couldn't delete ${p.name}: ${err.message}`, 'bad');
    }
  };

  const dbOk = health?.database === 'connected';

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"><IconBox width={22} height={22} /></span>
          <h1>Product Manager</h1>
        </div>
        <div className={`status ${health ? (dbOk ? 'ok' : 'bad') : 'wait'}`} title={health?.env ? `Environment: ${health.env}` : undefined}>
          <span className="pulse" />
          {health ? (dbOk ? 'Database connected' : `Database ${health.database}`) : 'Checking database'}
          {health?.storage && <span className="status-extra">storage {health.storage}</span>}
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <h2>{products.length ? 'Everything on your shelves' : 'Your shelves are empty'}</h2>
          <p>
            {products.length
              ? 'Each box is a product. Taller boxes hold more units; amber ones are running low. Click a box to edit it.'
              : 'Add your first product and it will appear here as a box on the shelf.'}
          </p>
          <button className="primary" onClick={() => setDrawer({})}>
            <IconPlus /> Add product
          </button>
        </div>
        <div className="hero-art">
          {loading && !products.length ? (
            <div className="shelf-skeleton" />
          ) : (
            <Shelf products={[...products].sort((a, b) => a.id - b.id)} highlight={highlight} onPick={setDrawer} />
          )}
          {products.length > 20 && <p className="shelf-note">Showing the first 20 products on the shelf.</p>}
        </div>
        <dl className="stats">
          <div><dt>Products</dt><dd>{formatNumber(products.length)}</dd></div>
          <div><dt>Units in stock</dt><dd>{formatNumber(stats.units)}</dd></div>
          <div><dt>Stock value</dt><dd>{formatMoney(stats.value)}</dd></div>
          <div className={stats.counts.low + stats.counts.out ? 'warn' : ''}>
            <dt>Need restocking</dt><dd>{stats.counts.low + stats.counts.out}</dd>
          </div>
        </dl>
      </section>

      <section className="catalog">
        <div className="toolbar">
          <label className="search">
            <IconSearch />
            <input
              ref={searchRef}
              type="search"
              placeholder="Search products  ( / )"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search products"
            />
          </label>
          <div className="chips" role="radiogroup" aria-label="Filter by stock">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                role="radio"
                aria-checked={filter === f.key}
                className={`chip chip-${f.key}${filter === f.key ? ' active' : ''}`}
                onClick={() => setFilter(f.key)}
              >
                {f.label}
                <span className="chip-count">{f.key === 'all' ? products.length : stats.counts[f.key]}</span>
              </button>
            ))}
          </div>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort products">
            {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
          <div className="segmented" role="radiogroup" aria-label="View">
            <button role="radio" aria-checked={view === 'grid'} className={view === 'grid' ? 'active' : ''} onClick={() => setView('grid')} aria-label="Grid view"><IconGrid /></button>
            <button role="radio" aria-checked={view === 'table'} className={view === 'table' ? 'active' : ''} onClick={() => setView('table')} aria-label="Table view"><IconList /></button>
          </div>
        </div>

        {loadError ? (
          <div className="empty">
            <IconAlert width={36} height={36} />
            <h3>Couldn't load products</h3>
            <p>{loadError}. Check that the API is running, then try again.</p>
            <button className="ghost" onClick={load}><IconRefresh /> Try again</button>
          </div>
        ) : loading && !products.length ? (
          <div className="grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="tile skeleton" />)}</div>
        ) : visible.length === 0 ? (
          <div className="empty">
            <EmptyCrate />
            {products.length ? (
              <>
                <h3>No products match</h3>
                <p>Try another search or clear the filter.</p>
                <button className="ghost" onClick={() => { setQuery(''); setFilter('all'); }}>Clear search and filter</button>
              </>
            ) : (
              <>
                <h3>No products yet</h3>
                <p>Products you add show up here with their photo, price and stock level.</p>
                <button className="primary" onClick={() => setDrawer({})}><IconPlus /> Add product</button>
              </>
            )}
          </div>
        ) : view === 'grid' ? (
          <div className="grid">
            {visible.map((p) => {
              const status = stockStatus(p.quantity);
              return (
                <article key={p.id} className="tile">
                  <div className="tile-photo">
                    <ProductPhoto src={p.image_url} name={p.name} />
                    <span className={`tag tag-${status}`}>{STATUS_LABEL[status]}</span>
                  </div>
                  <div className="tile-body">
                    <div className="tile-title">
                      <h3>{p.name}</h3>
                      <span className="price">{formatMoney(p.price)}</span>
                    </div>
                    {p.description && <p className="desc">{p.description}</p>}
                    <StockMeter qty={p.quantity} />
                  </div>
                  <div className="tile-actions">
                    {confirmId === p.id ? (
                      <>
                        <span className="confirm-text">Delete this product?</span>
                        <button className="ghost small" onClick={() => setConfirmId(null)}>Keep</button>
                        <button className="danger small" onClick={() => onDelete(p)}>Delete</button>
                      </>
                    ) : (
                      <>
                        <button className="ghost small" onClick={() => setDrawer(p)}><IconEdit width={15} height={15} /> Edit</button>
                        <button className="icon-btn danger-text" onClick={() => setConfirmId(p.id)} aria-label={`Delete ${p.name}`}><IconTrash width={16} height={16} /></button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th></th><th>Name</th><th>Price</th><th>Stock</th><th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.id}>
                    <td>{p.image_url ? <img className="thumb" src={p.image_url} alt="" /> : <span className="thumb thumb-empty"><IconBox /></span>}</td>
                    <td><strong>{p.name}</strong>{p.description && <div className="muted">{p.description}</div>}</td>
                    <td className="num">{formatMoney(p.price)}</td>
                    <td><StockMeter qty={p.quantity} compact /></td>
                    <td className="row-actions">
                      {confirmId === p.id ? (
                        <>
                          <button className="ghost small" onClick={() => setConfirmId(null)}>Keep</button>
                          <button className="danger small" onClick={() => onDelete(p)}>Delete</button>
                        </>
                      ) : (
                        <>
                          <button className="icon-btn" onClick={() => setDrawer(p)} aria-label={`Edit ${p.name}`}><IconEdit width={16} height={16} /></button>
                          <button className="icon-btn danger-text" onClick={() => setConfirmId(p.id)} aria-label={`Delete ${p.name}`}><IconTrash width={16} height={16} /></button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {drawer && <ProductDrawer key={drawer.id ?? 'new'} product={drawer} onClose={() => setDrawer(null)} onSave={onSave} />}

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            {t.tone === 'ok' ? <IconCheck /> : <IconAlert />}
            <span>{t.text}</span>
            <button className="icon-btn" onClick={() => dismiss(t.id)} aria-label="Dismiss"><IconClose width={14} height={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

function StockMeter({ qty, compact }) {
  const q = Number(qty) || 0;
  const status = stockStatus(q);
  // Scale: 20 units fills the bar.
  const pct = Math.min(100, (q / 20) * 100);
  return (
    <div className={`meter meter-${status}${compact ? ' compact' : ''}`}>
      <div className="meter-track"><div className="meter-fill" style={{ width: `${Math.max(pct, q ? 4 : 0)}%` }} /></div>
      <span>{q === 0 ? 'None left' : `${formatNumber(q)} ${q === 1 ? 'unit' : 'units'}`}</span>
    </div>
  );
}

function ProductPhoto({ src, name }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <PhotoPlaceholder name={name} />;
  return <img src={src} alt={name} loading="lazy" onError={() => setFailed(true)} />;
}

function PhotoPlaceholder({ name }) {
  // Deterministic hue per product so placeholders are tellable apart.
  const hue = [...(name || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <svg className="placeholder" viewBox="0 0 160 110" aria-hidden="true" style={{ '--h': hue }}>
      <rect width="160" height="110" className="ph-bg" />
      <path d="M50 42 80 28l30 14v32L80 88 50 74Z" className="ph-box" />
      <path d="M50 42l30 14 30-14M80 56v32" className="ph-line" />
      <path d="M65 35l30 14" className="ph-line" />
    </svg>
  );
}

function EmptyCrate() {
  return (
    <svg width="140" height="100" viewBox="0 0 140 100" aria-hidden="true" className="empty-art">
      <ellipse cx="70" cy="90" rx="52" ry="6" className="ea-shadow" />
      <path d="M30 40 70 24l40 16v36L70 92 30 76Z" className="ea-box" />
      <path d="M30 40l40 16 40-16M70 56v36" className="ea-line" />
      <path d="M30 40 18 28l40-16 12 12M110 40l12-12-40-16-12 12" className="ea-flap" />
    </svg>
  );
}
