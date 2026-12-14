// The one site-wide script (bundled by Astro into /_astro/*.js, never inlined).
// Progressive enhancement only: every page works without it.
import { formatINR, formatUSD, inrToUsd } from '@aa/core/money';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Mobile navigation ---------- */
function initNav(): void {
  const header = document.querySelector<HTMLElement>('[data-header]');
  const toggle = header?.querySelector<HTMLButtonElement>('[data-nav-toggle]');
  const nav = header?.querySelector<HTMLElement>('[data-nav]');
  if (!header || !toggle || !nav) return;
  const label = toggle.querySelector('.nav-toggle__label');

  const setOpen = (open: boolean, focusToggle = false) => {
    toggle.setAttribute('aria-expanded', String(open));
    header.toggleAttribute('data-open', open);
    if (label) label.textContent = open ? 'Close' : 'Menu';
    if (!open && focusToggle) toggle.focus();
  };

  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    setOpen(open);
    if (open) nav.querySelector<HTMLAnchorElement>('a')?.focus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && header.hasAttribute('data-open')) setOpen(false, true);
  });
  nav.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a')) setOpen(false);
  });
  document.addEventListener('click', (e) => {
    if (header.hasAttribute('data-open') && !header.contains(e.target as Node)) setOpen(false);
  });
  window.matchMedia('(min-width: 1180px)').addEventListener('change', (mq) => {
    if (mq.matches) setOpen(false);
  });
}

/* ---------- Header: stronger glass once the page has scrolled (data-scrolled) ---------- */
function initHeaderState(): void {
  const header = document.querySelector<HTMLElement>('[data-header]');
  if (!header) return;
  let queued = false;
  const update = () => {
    queued = false;
    header.toggleAttribute('data-scrolled', window.scrollY > 8);
  };
  window.addEventListener(
    'scroll',
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    },
    { passive: true }
  );
  update();
}

/* ---------- Scroll reveal (only content that is off-screen right now; never hides visible content) ---------- */
function initReveal(): void {
  if (reduceMotion.matches || !('IntersectionObserver' in window)) return;
  const items = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  const vh = window.innerHeight;
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        el.classList.add('reveal-in');
        el.classList.remove('reveal-pending');
        io.unobserve(el);
        // Once revealed, drop the reveal transition so hover effects (card lift) are not delayed.
        const done = (e: TransitionEvent) => {
          if (e.target !== el) return;
          el.removeEventListener('transitionend', done);
          el.classList.remove('reveal-in');
          el.style.removeProperty('--reveal-delay');
        };
        el.addEventListener('transitionend', done);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
  );
  for (const el of items) {
    const rect = el.getBoundingClientRect();
    if (rect.top < vh * 0.92) continue; // already on screen: leave it alone
    const group = el.parentElement ? Array.from(el.parentElement.children).filter((c) => c.hasAttribute('data-reveal')) : [];
    const index = Math.max(0, group.indexOf(el));
    el.style.setProperty('--reveal-delay', `${Math.min(index, 5) * 70}ms`);
    el.classList.add('reveal-pending');
    io.observe(el);
  }
  // Elements that animate once they are in view (comparison bars, check marks).
  const animate = Array.from(document.querySelectorAll<HTMLElement>('[data-animate]'));
  const io2 = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-animated');
        io2.unobserve(entry.target);
      }
    },
    { threshold: 0.25 }
  );
  for (const el of animate) {
    el.classList.add('will-animate');
    io2.observe(el);
  }
}

/* ---------- Before/after slider ---------- */
function initSliders(): void {
  for (const root of document.querySelectorAll<HTMLElement>('[data-compare]')) {
    const handle = root.querySelector<HTMLElement>('[data-compare-handle]');
    if (!handle) continue;
    handle.hidden = false;
    root.classList.add('is-interactive');
    let value = 50;

    const render = () => {
      root.style.setProperty('--pos', `${value}%`);
      handle.setAttribute('aria-valuenow', String(Math.round(value)));
      const after = Math.round(100 - value);
      handle.setAttribute(
        'aria-valuetext',
        value <= 2 ? 'Showing only the rebuilt site' : value >= 98 ? 'Showing only the outdated site' : `${Math.round(value)}% outdated site, ${after}% rebuilt site`
      );
    };
    const setFromX = (clientX: number) => {
      const rect = root.getBoundingClientRect();
      value = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
      render();
    };

    let dragging = false;
    root.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      root.setPointerCapture(e.pointerId);
      root.classList.add('is-dragging');
      setFromX(e.clientX);
      handle.focus({ preventScroll: true });
    });
    root.addEventListener('pointermove', (e) => {
      if (dragging) setFromX(e.clientX);
    });
    const stop = (e: PointerEvent) => {
      dragging = false;
      root.classList.remove('is-dragging');
      if (root.hasPointerCapture(e.pointerId)) root.releasePointerCapture(e.pointerId);
    };
    root.addEventListener('pointerup', stop);
    root.addEventListener('pointercancel', stop);

    handle.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 10 : 5;
      let next = value;
      switch (e.key) {
        case 'ArrowLeft':
        case 'ArrowDown':
          next = value - step;
          break;
        case 'ArrowRight':
        case 'ArrowUp':
          next = value + step;
          break;
        case 'PageDown':
          next = value - 20;
          break;
        case 'PageUp':
          next = value + 20;
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = 100;
          break;
        default:
          return;
      }
      e.preventDefault();
      value = Math.min(100, Math.max(0, next));
      render();
    });
    render();
  }
}

/* ---------- INR / USD toggle (remembered in localStorage, key aa:currency) ---------- */
const CURRENCY_KEY = 'aa:currency';
type Currency = 'INR' | 'USD';

function readCurrency(): Currency {
  try {
    return localStorage.getItem(CURRENCY_KEY) === 'USD' ? 'USD' : 'INR';
  } catch {
    return 'INR';
  }
}

function applyCurrency(currency: Currency, rate: number): void {
  document.documentElement.dataset.currencyMode = currency;
  for (const el of document.querySelectorAll<HTMLElement>('[data-inr]')) {
    const inr = Number(el.dataset.inr);
    if (!Number.isFinite(inr)) continue;
    el.textContent = currency === 'USD' ? `≈ ${formatUSD(inrToUsd(inr, rate))}` : formatINR(inr);
  }
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-currency-option]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.currencyOption === currency));
  }
  for (const note of document.querySelectorAll<HTMLElement>('[data-usd-note]')) {
    note.hidden = currency !== 'USD';
  }
  document.dispatchEvent(new CustomEvent('aa:currency', { detail: { currency, rate } }));
}

function initCurrency(): void {
  const toggle = document.querySelector<HTMLElement>('div[data-currency]');
  if (!toggle) return;
  const rate = Number(toggle.dataset.rate);
  if (!(rate > 0)) return;
  toggle.hidden = false;
  applyCurrency(readCurrency(), rate);
  toggle.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-currency-option]');
    if (!btn) return;
    const currency: Currency = btn.dataset.currencyOption === 'USD' ? 'USD' : 'INR';
    try {
      localStorage.setItem(CURRENCY_KEY, currency);
    } catch {
      /* storage blocked: the toggle still works for this page */
    }
    applyCurrency(currency, rate);
  });
}

/* ---------- Comparison column highlight ---------- */
function initCompareHighlight(): void {
  for (const group of document.querySelectorAll<HTMLElement>('[data-highlight-group]')) {
    const target = document.getElementById(group.dataset.highlightGroup ?? '');
    if (!target) continue;
    group.hidden = false;
    group.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-highlight]');
      if (!btn) return;
      const id = btn.dataset.highlight ?? '';
      const already = btn.getAttribute('aria-pressed') === 'true';
      for (const b of group.querySelectorAll('[data-highlight]')) b.setAttribute('aria-pressed', 'false');
      if (already) {
        delete target.dataset.highlight;
      } else {
        btn.setAttribute('aria-pressed', 'true');
        target.dataset.highlight = id;
      }
    });
  }
}

/* ---------- Enquiry forms ---------- */
const QUOTE_KEY = 'aa:quote';

function fieldError(form: HTMLFormElement, name: string, message: string): void {
  const input = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`);
  const slot = form.querySelector<HTMLElement>(`[data-error-for="${name}"]`);
  if (input) input.setAttribute('aria-invalid', 'true');
  if (slot) {
    slot.textContent = message;
    slot.hidden = false;
  }
}

function clearErrors(form: HTMLFormElement): void {
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  for (const el of form.querySelectorAll<HTMLElement>('[data-error-for]')) {
    el.textContent = '';
    el.hidden = true;
  }
  const summary = form.querySelector<HTMLElement>('[data-form-summary]');
  if (summary) {
    summary.hidden = true;
    summary.replaceChildren();
  }
}

function showSummary(form: HTMLFormElement, title: string, messages: string[]): void {
  const summary = form.querySelector<HTMLElement>('[data-form-summary]');
  if (!summary) return;
  const h = document.createElement('p');
  h.className = 'form-summary__title';
  h.textContent = title;
  const ul = document.createElement('ul');
  for (const m of messages) {
    const li = document.createElement('li');
    li.textContent = m;
    ul.append(li);
  }
  summary.replaceChildren(h, ul);
  summary.hidden = false;
  summary.focus();
}

function prefillMessage(form: HTMLFormElement): void {
  const message = form.querySelector<HTMLTextAreaElement>('textarea[name="message"]');
  const note = form.querySelector<HTMLElement>('[data-prefill-note]');
  if (!message || message.value.trim()) return;
  const params = new URLSearchParams(window.location.search);
  let text = '';
  let noteText = '';
  if (params.get('from') === 'quote') {
    try {
      text = localStorage.getItem(QUOTE_KEY) ?? '';
    } catch {
      text = '';
    }
    noteText = form.dataset.quoteNote ?? '';
  } else if (params.get('package')) {
    try {
      const map = JSON.parse(form.dataset.packageMessages ?? '{}') as Record<string, string>;
      text = map[params.get('package') ?? ''] ?? '';
    } catch {
      text = '';
    }
    noteText = form.dataset.packageNote ?? '';
  }
  if (!text) return;
  message.value = text.slice(0, Number(message.maxLength) > 0 ? message.maxLength : 2000);
  if (note && noteText) {
    note.textContent = noteText;
    note.hidden = false;
  }
}

function initForms(): void {
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-enquiry]')) {
    const started = form.querySelector<HTMLInputElement>('input[name="started_at"]');
    if (started) started.value = String(Date.now());
    prefillMessage(form);

    const email = form.querySelector<HTMLInputElement>('input[name="email"]');
    const phone = form.querySelector<HTMLInputElement>('input[name="phone"]');
    const contactMsg = form.dataset.contactMessage ?? 'Please give an email or a phone number.';
    const syncContactValidity = () => {
      const missing = !email?.value.trim() && !phone?.value.trim();
      email?.setCustomValidity(missing ? contactMsg : '');
    };
    email?.addEventListener('input', syncContactValidity);
    phone?.addEventListener('input', syncContactValidity);

    form.addEventListener('submit', async (e) => {
      syncContactValidity();
      if (!form.checkValidity()) {
        e.preventDefault();
        form.reportValidity();
        return;
      }
      e.preventDefault();
      clearErrors(form);
      const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
      const original = button ? Array.from(button.childNodes) : [];
      if (button) {
        button.disabled = true;
        button.textContent = form.dataset.sending ?? 'Sending…';
      }
      try {
        const body = new URLSearchParams();
        for (const [k, v] of new FormData(form).entries()) if (typeof v === 'string') body.append(k, v);
        const res = await fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          body: body.toString(),
          credentials: 'same-origin'
        });
        const data = (await res.json().catch(() => null)) as
          | { ok: boolean; redirect?: string; message?: string; errors?: Record<string, string> }
          | null;
        if (res.ok && data?.ok) {
          try {
            localStorage.removeItem(QUOTE_KEY);
          } catch {
            /* ignore */
          }
          window.location.assign(data.redirect ?? '/thanks/');
          return;
        }
        const errors = data?.errors ?? {};
        for (const [name, msg] of Object.entries(errors)) fieldError(form, name, msg);
        const messages = Object.values(errors);
        showSummary(form, form.dataset.errorsTitle ?? 'Please fix the following:', messages.length ? messages : [data?.message ?? form.dataset.networkError ?? 'Something went wrong.']);
      } catch {
        showSummary(form, form.dataset.errorsTitle ?? 'Please fix the following:', [form.dataset.networkError ?? 'Something went wrong.']);
      } finally {
        if (button) {
          button.disabled = false;
          button.replaceChildren(...original);
        }
      }
    });
  }
}

/* ---------- Data-rights request: ?type= preselect, details required for some types ---------- */
function initRequestForm(): void {
  const form = document.querySelector<HTMLFormElement>('form[data-details-types]');
  if (!form) return;
  const needsDetails = (form.dataset.detailsTypes ?? '').split(' ').filter(Boolean);
  const details = form.querySelector<HTMLTextAreaElement>('textarea[name="message"]');
  const radios = Array.from(form.querySelectorAll<HTMLInputElement>('input[type="radio"][name="request_type"]'));
  const sync = () => {
    const chosen = radios.find((r) => r.checked)?.value ?? '';
    if (details) details.required = needsDetails.includes(chosen);
  };
  const wanted = new URLSearchParams(window.location.search).get('type');
  const match = radios.find((r) => r.value === wanted);
  if (match) match.checked = true;
  for (const r of radios) r.addEventListener('change', sync);
  sync();
}

/* ---------- Thanks page: clear the stored quote ---------- */
function initThanks(): void {
  if (!document.querySelector('[data-clear-quote]')) return;
  try {
    localStorage.removeItem(QUOTE_KEY);
  } catch {
    /* ignore */
  }
}

initNav();
initHeaderState();
initSliders();
initCurrency();
initCompareHighlight();
initForms();
initRequestForm();
initThanks();
initReveal();
