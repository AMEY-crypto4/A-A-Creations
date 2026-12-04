// Quote estimator: runs estimate() from @aa/core in the browser. The client build serves a copy of
// pricing.json without internal cost figures (see astro.config.mjs). Output is a non-binding request.
import { estimate, isIncluded, isAvailable } from '@aa/core/pricing';
import { getAddon, getPackage } from '@aa/core/content';
import { formatINR, formatUSD, inrToUsd } from '@aa/core/money';
import { waLink } from '@aa/core/whatsapp';

const QUOTE_KEY = 'aa:quote';

interface Labels {
  oneTime: string;
  monthly: string;
  included: string;
  unavailable: string;
  empty: string;
  messageHead: string;
  messageTotal: string;
  messageMonthly: string;
  messageFrom: string;
  messageGst: string;
  website: string;
}

function init(root: HTMLElement): void {
  const labels = JSON.parse(root.dataset.labels ?? '{}') as Labels;
  const wa = root.dataset.wa ?? '';
  const form = root.querySelector<HTMLFormElement>('[data-est-form]');
  const linesEl = root.querySelector<HTMLElement>('[data-est-lines]');
  const totalEl = root.querySelector<HTMLElement>('[data-est-total]');
  const monthlyRow = root.querySelector<HTMLElement>('[data-est-monthly-row]');
  const monthlyEl = root.querySelector<HTMLElement>('[data-est-monthly]');
  const fromEl = root.querySelector<HTMLElement>('[data-est-from]');
  const liveEl = root.querySelector<HTMLElement>('[data-est-live]');
  const sendBtn = root.querySelector<HTMLAnchorElement>('[data-est-send]');
  const waBtn = root.querySelector<HTMLAnchorElement>('[data-est-wa]');
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-est-reset]');
  if (!form || !linesEl || !totalEl) return;

  const checkboxes = Array.from(form.querySelectorAll<HTMLInputElement>('input[data-addon]'));
  let currency: 'INR' | 'USD' = 'INR';
  let rate = 0;
  try {
    currency = localStorage.getItem('aa:currency') === 'USD' ? 'USD' : 'INR';
  } catch {
    currency = 'INR';
  }
  const rateEl = document.querySelector<HTMLElement>('div[data-currency]');
  rate = Number(rateEl?.dataset.rate ?? 0);

  const money = (inr: number) => (currency === 'USD' && rate > 0 ? `≈ ${formatUSD(inrToUsd(inr, rate))}` : formatINR(inr));

  const selectedPackage = (): string | null => {
    const r = form.querySelector<HTMLInputElement>('input[name="est-package"]:checked');
    return r && r.value ? r.value : null;
  };

  const qtyFor = (id: string): number => {
    const q = form.querySelector<HTMLInputElement>(`input[data-qty-for="${id}"]`);
    if (!q) return 1;
    const n = Math.floor(Number(q.value));
    return Number.isFinite(n) ? Math.min(20, Math.max(1, n)) : 1;
  };

  let liveTimer = 0;
  let lastMessage = '';

  const render = () => {
    const pkg = selectedPackage();
    const selection: Record<string, number> = {};

    for (const cb of checkboxes) {
      const id = cb.value;
      const addon = getAddon(id);
      const row = cb.closest<HTMLElement>('[data-addon-row]');
      const state = root.querySelector<HTMLElement>(`[data-state-for="${id}"]`);
      if (!addon) continue;
      const included = isIncluded(pkg, id);
      const available = isAvailable(addon, pkg);
      const off = included || !available;
      cb.disabled = off;
      if (included) {
        // Show it ticked while included; untick again if the visitor switches to a package without it.
        if (!cb.checked) {
          cb.checked = true;
          cb.dataset.auto = '1';
        }
      } else {
        if (cb.dataset.auto) {
          cb.checked = false;
          delete cb.dataset.auto;
        }
        if (!available) cb.checked = false;
      }
      row?.classList.toggle('is-off', off);
      if (state) state.textContent = included ? labels.included : !available ? labels.unavailable : '';
      if (!off && cb.checked) selection[id] = qtyFor(id);
    }

    const est = estimate(pkg, selection);
    const lines = [...est.oneTime, ...est.monthly];
    const items: HTMLElement[] = [];
    for (const line of lines) {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = line.qty > 1 ? `${line.name} × ${line.qty}` : line.name;
      const price = document.createElement('span');
      price.className = 'est__line-price';
      price.textContent = `${line.from ? 'from ' : ''}${money(line.total)}${line.unit === 'per month' ? '/mo' : ''}`;
      li.append(name, price);
      items.push(li);
    }
    if (!items.length) {
      const li = document.createElement('li');
      li.className = 'est__empty';
      li.textContent = labels.empty;
      items.push(li);
    }
    linesEl.replaceChildren(...items);

    totalEl.textContent = money(est.oneTimeTotal);
    if (monthlyRow && monthlyEl) {
      monthlyRow.hidden = est.monthlyTotal === 0;
      monthlyEl.textContent = `${money(est.monthlyTotal)}/month`;
    }
    if (fromEl) fromEl.hidden = !est.isStartingPrice;

    // The request text is always in INR (invoices are issued in INR).
    const msg: string[] = [labels.messageHead];
    for (const line of lines) {
      const qty = line.qty > 1 ? ` × ${line.qty}` : '';
      const unit = line.unit === 'per month' ? '/month' : '';
      msg.push(`- ${line.name}${qty}: ${line.from ? 'from ' : ''}${formatINR(line.total)}${unit}`);
    }
    if (est.oneTimeTotal > 0) msg.push(`${labels.messageTotal}: ${formatINR(est.oneTimeTotal)}${est.isStartingPrice ? ` ${labels.messageFrom}` : ''}`);
    if (est.monthlyTotal > 0) msg.push(`${labels.messageMonthly}: ${formatINR(est.monthlyTotal)}/month`);
    msg.push(labels.messageGst);
    lastMessage = msg.join('\n');

    if (waBtn && wa) waBtn.href = waLink(wa, lastMessage);

    if (liveEl) {
      window.clearTimeout(liveTimer);
      liveTimer = window.setTimeout(() => {
        liveEl.textContent = `${totalEl.textContent ?? ''}${est.monthlyTotal ? `, plus ${monthlyEl?.textContent ?? ''}` : ''}`;
      }, 400);
    }
  };

  form.addEventListener('change', render);
  form.addEventListener('input', (e) => {
    const target = e.target as HTMLElement;
    if (target.matches('input[data-qty-for]')) {
      const id = (target as HTMLInputElement).dataset.qtyFor ?? '';
      const cb = form.querySelector<HTMLInputElement>(`#est-addon-${id}`);
      if (cb && !cb.disabled) cb.checked = true;
      render();
    }
  });
  form.addEventListener('submit', (e) => e.preventDefault());

  sendBtn?.addEventListener('click', () => {
    try {
      localStorage.setItem(QUOTE_KEY, lastMessage);
    } catch {
      /* storage blocked: the contact form simply starts empty */
    }
  });

  resetBtn?.addEventListener('click', () => {
    const growth = getPackage('growth') ? 'growth' : '';
    for (const r of form.querySelectorAll<HTMLInputElement>('input[name="est-package"]')) r.checked = r.value === growth;
    for (const cb of checkboxes) {
      cb.checked = false;
      delete cb.dataset.auto;
    }
    for (const q of form.querySelectorAll<HTMLInputElement>('input[data-qty-for]')) q.value = '1';
    render();
  });

  document.addEventListener('aa:currency', (e) => {
    const detail = (e as CustomEvent<{ currency: 'INR' | 'USD'; rate: number }>).detail;
    currency = detail.currency;
    rate = detail.rate;
    render();
  });

  render();
}

for (const root of document.querySelectorAll<HTMLElement>('[data-estimator]')) init(root);
