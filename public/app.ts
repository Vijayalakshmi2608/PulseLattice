type EventRecord = { kind: string; message: string; txHash?: string; explorerUrl?: string; mocked?: boolean; trajectory?: number[]; veto?: boolean; verifierProof?: unknown };
type ChainStatus = { reachable: boolean; chainId?: string; mode: 'real' | 'mock' };
type EVMStatus = { configured: boolean; reachable: boolean; maxSingleDose: number; dailyLimit: number; dosesToday: number; isPaused: boolean };

const eventsEl = document.querySelector('#events')!;
const curve = document.querySelector('#curve') as SVGPolylineElement;
const vetoCurve = document.querySelector('#vetoCurve') as SVGPolylineElement;
const trajectoryEl = document.querySelector('#trajectory')!;
const yearsEl = document.querySelector('#years')!;
const meter = document.querySelector('#meter') as HTMLElement;
const statusPill = document.querySelector('#chainStatus') as HTMLButtonElement;
const statusPillText = statusPill.querySelector('span:last-child')!;
const eventCount = document.querySelector('#eventCount')!;
const streamState = document.querySelector('#streamState')!;
const lastUpdated = document.querySelector('#lastUpdated')!;
const evmStatus = document.querySelector('#evmStatus')!;
const maxDose = document.querySelector('#maxDose')!;
const dailyLimit = document.querySelector('#dailyLimit')!;
const dosesToday = document.querySelector('#dosesToday')!;
const budgetPercent = document.querySelector('#budgetPercent')!;
const budgetMeter = document.querySelector('#budgetMeter') as HTMLElement;
const evmPauseStatus = document.querySelector('#evmPauseStatus')!;
const evmLastChecked = document.querySelector('#evmLastChecked')!;
const policySummary = document.querySelector('#policySummary')!;
const verifyButton = document.querySelector('#verifyButton') as HTMLButtonElement;
const verifyResult = document.querySelector('#verifyResult')!;
const deployDialog = document.querySelector('#deployDialog') as HTMLDialogElement;

let lastRealTx = '';
let latestProof: unknown;
let allEvents: EventRecord[] = [];
let activeFilter = 'all';
const apiBase = ((globalThis as typeof globalThis & { __PULSE_API_BASE_URL__?: string }).__PULSE_API_BASE_URL__ ?? '').replace(/\/$/, '');
const apiUrl = (path: string) => `${apiBase}${path}`;

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character] ?? character);
const y = (glucose: number) => 270 - ((glucose - 40) / 160) * 220;
const timeLabel = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function plot(values: number[], target: SVGPolylineElement) {
  target.setAttribute('points', values.length ? values.map((glucose, index) => `${(index / Math.max(1, values.length - 1)) * 600},${y(glucose)}`).join(' ') : '');
}

function renderEvents() {
  const visible = activeFilter === 'all' ? allEvents : allEvents.filter((record) => record.kind === activeFilter);
  eventCount.textContent = `${visible.length} ${visible.length === 1 ? 'event' : 'events'}`;
  if (!visible.length) {
    eventsEl.innerHTML = '<div class="empty-state">No events match this filter.</div>';
    return;
  }
  eventsEl.innerHTML = visible.map((record) => {
    const explorer = record.explorerUrl ? `<a href="${escapeHtml(record.explorerUrl)}" target="_blank" rel="noreferrer">open explorer ↗</a>` : '';
    const hash = record.txHash ? `<span class="event-hash">${escapeHtml(record.txHash)}</span>` : '';
    return `<div class="event ${escapeHtml(record.kind)}"><div class="event-topline"><b>${escapeHtml(record.kind.toUpperCase())}</b><span>${timeLabel()}</span></div><div class="event-message">${escapeHtml(record.message)}</div>${hash || explorer ? `<div class="event-meta">${hash}${explorer ? ` ${explorer}` : ''}</div>` : ''}</div>`;
  }).join('');
}

function update(record: EventRecord) {
  allEvents = [record, ...allEvents].slice(0, 30);
  renderEvents();
  lastUpdated.textContent = `last signal ${timeLabel()}`;
  if (record.explorerUrl && !record.mocked) lastRealTx = record.explorerUrl;
  if (record.trajectory) {
    plot(record.trajectory, curve);
    plot(record.veto ? record.trajectory : [], vetoCurve);
    const minimum = Math.min(...record.trajectory);
    trajectoryEl.innerHTML = `<span>12-sample forecast</span><strong>minimum ${minimum.toFixed(2)} mg/dL</strong><small>${record.veto ? 'physiological veto triggered' : 'within safety envelope'}</small>`;
  }
  if (record.veto && record.verifierProof) {
    latestProof = record.verifierProof;
    verifyButton.hidden = false;
    verifyResult.textContent = '';
  }
}

async function getJSON<T>(url: string): Promise<T> {
  const response = await fetch(apiUrl(url));
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json() as Promise<T>;
}

async function refresh() {
  try {
    const state = await getJSON<{ survivalHorizon: number }>('/state');
    yearsEl.textContent = String(state.survivalHorizon);
    meter.style.width = `${Math.min(100, state.survivalHorizon / 24 * 100)}%`;
  } catch {
    lastUpdated.textContent = 'state unavailable';
  }
}

async function refreshChainStatus() {
  try {
    const status = await getJSON<ChainStatus>('/chain-status');
    const real = status.mode === 'real' && status.reachable;
    statusPillText.textContent = real ? 'Diana · real' : 'Offline · mock';
    statusPill.className = `status-pill ${real ? 'real' : 'offline'}`;
    statusPill.title = real ? 'Open the latest real transaction' : 'Mock receipts are active; add funded Diana credentials for real transactions';
  } catch {
    statusPillText.textContent = 'Status unavailable';
    statusPill.className = 'status-pill offline';
  }
}

async function refreshEVMStatus() {
  try {
    const status = await getJSON<EVMStatus>('/evm-vault-status');
    const percent = status.dailyLimit ? Math.min(100, Math.round(status.dosesToday / status.dailyLimit * 100)) : 0;
    maxDose.textContent = String(status.maxSingleDose);
    dailyLimit.textContent = String(status.dailyLimit);
    dosesToday.textContent = String(status.dosesToday);
    budgetPercent.textContent = `${percent}%`;
    budgetMeter.style.width = `${percent}%`;
    budgetMeter.className = percent >= 100 ? 'critical' : percent >= 75 ? 'warning' : '';
    policySummary.textContent = `${status.maxSingleDose}U / ${status.dailyLimit}U`;
    evmStatus.textContent = status.reachable ? 'DIANA · ON-CHAIN' : status.configured ? 'CONFIGURED · OFFLINE' : 'OFFLINE';
    evmStatus.className = `badge ${status.reachable ? 'real-badge' : 'offline-badge'}`;
    evmPauseStatus.innerHTML = `<span class="state-indicator"></span><span>${status.isPaused ? 'Paused by AI' : 'Active'}</span><span class="state-detail">${status.isPaused ? 'vault locked' : 'agent may veto'}</span>`;
    evmPauseStatus.className = `evm-state ${status.isPaused ? 'paused' : 'active'}`;
    evmLastChecked.textContent = `checked ${timeLabel()}`;
  } catch {
    evmStatus.textContent = 'STATUS ERROR';
    evmStatus.className = 'badge offline-badge';
    evmLastChecked.textContent = 'status unavailable';
  }
}

new EventSource(apiUrl('/stream')).onmessage = (event) => {
  streamState.textContent = 'LIVE';
  streamState.className = 'system-value good';
  update(JSON.parse(event.data) as EventRecord);
};

for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-filter]'))) {
  button.onclick = () => {
    activeFilter = button.dataset.filter ?? 'all';
    document.querySelectorAll('[data-filter]').forEach((item) => item.classList.toggle('active', item === button));
    renderEvents();
  };
}

statusPill.onclick = () => { if (lastRealTx) window.open(lastRealTx, '_blank', 'noopener,noreferrer'); };

document.querySelector('#refreshEvm')!.addEventListener('click', () => { void refreshEVMStatus(); });

document.querySelector('#deployGuide')!.addEventListener('click', () => deployDialog.showModal());
document.querySelector('#closeDeployGuide')!.addEventListener('click', () => deployDialog.close());
deployDialog.addEventListener('click', (event) => { if (event.target === deployDialog) deployDialog.close(); });
for (const tab of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-deploy-tab]'))) {
  tab.onclick = () => {
    const selected = tab.dataset.deployTab ?? 'render';
    document.querySelectorAll('[data-deploy-tab]').forEach((item) => item.classList.toggle('active', item === tab));
    document.querySelector('#renderGuide')!.toggleAttribute('hidden', selected !== 'render');
    document.querySelector('#vercelGuide')!.toggleAttribute('hidden', selected !== 'vercel');
  };
}

verifyButton.onclick = async () => {
  verifyButton.disabled = true;
  verifyResult.textContent = 'Verifying commitment…';
  try {
    const result = await fetch(apiUrl('/verify-safety'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(latestProof) }).then((response) => response.json()) as { valid: boolean; reason: string };
    verifyResult.className = `verify-result ${result.valid ? 'ok' : 'bad'}`;
    verifyResult.textContent = result.valid ? 'Physiological veto justified — 0 glucose values exposed' : `Verification failed: ${result.reason}`;
  } catch {
    verifyResult.className = 'verify-result bad';
    verifyResult.textContent = 'Verification service unavailable';
  } finally {
    verifyButton.disabled = false;
  }
};

document.querySelector('#rekey')!.addEventListener('click', async () => {
  const button = document.querySelector('#rekey') as HTMLButtonElement;
  const before = Number(yearsEl.textContent);
  button.disabled = true;
  button.innerHTML = '<span class="spin">↻</span> Re-keying…';
  try {
    const result = await fetch(apiUrl('/rekey'), { method: 'POST' }).then((response) => response.json()) as { horizon: number };
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 1800);
      const current = Math.round(before + (result.horizon - before) * progress);
      yearsEl.textContent = String(current);
      meter.style.width = `${Math.min(100, current / 24 * 100)}%`;
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    void refreshChainStatus();
  } catch {
    lastUpdated.textContent = 're-key failed';
  } finally {
    button.disabled = false;
    button.innerHTML = '<span>↻</span> Simulate re-key';
  }
});

void refresh();
void refreshChainStatus();
void refreshEVMStatus();
setInterval(() => void refreshChainStatus(), 30000);
setInterval(() => void refreshEVMStatus(), 5000);
