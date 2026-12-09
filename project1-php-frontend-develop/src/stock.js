export const LOW_STOCK = 5;

export function stockStatus(qty) {
  const q = Number(qty) || 0;
  if (q <= 0) return 'out';
  if (q <= LOW_STOCK) return 'low';
  return 'ok';
}

export const STATUS_LABEL = { ok: 'In stock', low: 'Running low', out: 'Out of stock' };

const money = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });
export const formatMoney = (n) => money.format(Number(n) || 0);
export const formatNumber = (n) => new Intl.NumberFormat().format(Number(n) || 0);
