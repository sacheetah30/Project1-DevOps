import { stockStatus, STATUS_LABEL } from '../stock';

// A stockroom shelf drawn from live data: every product is a box,
// its height follows quantity and its colour follows stock level.
const W = 720;
const PER_ROW = 10;
const ROW_H = 120;
const PAD_X = 24;
const MAX_BOX = 84;
const MIN_BOX = 18;

function initials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
}

export default function Shelf({ products, highlight, onPick }) {
  const items = products.slice(0, PER_ROW * 2);
  const rows = Math.max(1, Math.ceil(items.length / PER_ROW));
  const H = rows * ROW_H + 16;
  const slot = (W - PAD_X * 2) / PER_ROW;
  const boxW = slot - 12;
  const maxQ = Math.max(1, ...items.map((p) => Number(p.quantity) || 0));

  return (
    <svg className="shelf" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Stock shelf">
      {Array.from({ length: rows }, (_, r) => {
        const y = (r + 1) * ROW_H;
        return (
          <g key={`plank-${r}`} className="plank">
            <rect x="8" y={y} width={W - 16} height="10" rx="2" />
            <path d={`M40 ${y + 10} l10 18 h6 l-6 -18Z M${W - 40} ${y + 10} l-10 18 h-6 l6 -18Z`} />
          </g>
        );
      })}

      {items.map((p, i) => {
        const r = Math.floor(i / PER_ROW);
        const c = i % PER_ROW;
        const q = Number(p.quantity) || 0;
        const status = stockStatus(q);
        const h = status === 'out' ? MAX_BOX * 0.55 : MIN_BOX + (MAX_BOX - MIN_BOX) * Math.sqrt(q / maxQ);
        const x = PAD_X + c * slot + 6;
        const y = (r + 1) * ROW_H - h;
        const dim = highlight && !highlight.has(p.id);
        return (
          <g
            key={p.id}
            className={`crate crate-${status}${dim ? ' dim' : ''}`}
            style={{ '--i': i }}
            tabIndex={0}
            role="button"
            aria-label={`${p.name}: ${q} units, ${STATUS_LABEL[status]}. Edit`}
            onClick={() => onPick(p)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(p))}
          >
            <title>{`${p.name} — ${q} units`}</title>
            <rect className="crate-body" x={x} y={y} width={boxW} height={h} rx="3" />
            {status !== 'out' && (
              <>
                <rect className="crate-tape" x={x + boxW / 2 - 5} y={y} width="10" height={Math.min(h, 14)} />
                {h > 34 && (
                  <text x={x + boxW / 2} y={y + h - 10} textAnchor="middle">{initials(p.name)}</text>
                )}
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
