// Judge sees: HTTP API, SSE feed, testnet status, full pipeline commands, re-keying, and the watchable dashboard.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateClinicianKeys, generatePumpKeys, signCommand } from './crypto/boundary.js';
import { handleCommand } from './pipeline.js';
import { evaluate } from './agent/veto.js';
import { anchorDecision, probeTestnet } from './chain/client.js';
import { rekeyPump } from './chain/rekey.js';
import { computeSurvivalHorizon } from './horizon.js';
import { proveSafety } from './zk/attestation.js';
import { verifySafety } from './zk/verifier.js';
import { getEVMVaultStatus } from './chain/evmVault.js';
import type { DosingCommand, PatientState } from './types.js';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const clinician = generateClinicianKeys();
const pump = generatePumpKeys();
const state: PatientState = { glucose: 90, trend: -0.2, insulinOnBoard: 0, lastMeal: 0 };
const clients = new Set<import('node:http').ServerResponse>();
const events: unknown[] = [];
const corsOrigin = process.env.CORS_ORIGIN ?? '*';

function publish(event: unknown) {
  events.push(event);
  if (events.length > 30) events.shift();
  for (const client of clients) client.write(`data: ${JSON.stringify(event)}\n\n`);
}

function json(res: import('node:http').ServerResponse, data: unknown, status = 200) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': corsOrigin,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    Vary: 'Origin',
  });
  res.end(JSON.stringify(data));
}

async function body(req: import('node:http').IncomingMessage) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return JSON.parse(raw || '{}');
}

async function command(cmd: DosingCommand, units = cmd.units, classicalOnly = false) {
  const finalCmd = { ...cmd, units };
  const sig = signCommand(finalCmd, clinician, { classicalOnly });
  const result = handleCommand(finalCmd, sig, state, { ...pump, pqcPublicKey: clinician.pqc.publicKey });
  if (!result.boundary.valid) {
    publish({ kind: 'rejected', message: result.boundary.reason, mocked: false, included: false, veto: false });
    return result;
  }
  const decision = result.decision ?? evaluate(state, finalCmd);
  const receipt = await anchorDecision(decision, finalCmd);
  const kind = !result.boundary.valid ? 'rejected' : decision.veto ? 'veto' : 'accepted';
  const proof = decision.veto ? proveSafety(decision, state).verifierProof : undefined;
  publish({
    kind,
    message: kind === 'accepted' ? `delivered ${finalCmd.units}U` : kind === 'veto' ? decision.reason : result.boundary.reason,
    txHash: receipt.txHash,
    explorerUrl: receipt.mocked ? undefined : receipt.explorerUrl,
    mocked: receipt.mocked,
    included: receipt.included,
    height: receipt.height,
    trajectory: decision.trajectory,
    veto: decision.veto,
    verifierProof: proof,
  });
  return { ...result, receipt };
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': corsOrigin,
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        Vary: 'Origin',
      });
      return res.end();
    }
    if (url.pathname === '/health' && req.method === 'GET') {
      return json(res, {
        status: 'ok',
        service: 'pulselattice-api',
        chainId: 9800,
        vaultAddress: process.env.QORECHAIN_EVM_VAULT_ADDRESS ?? '0x7d858925A211286ce464861f9F1fb2E00F23ff2A',
        syntheticDataOnly: true,
      });
    }
    if (url.pathname === '/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': corsOrigin,
        Vary: 'Origin',
      });
      clients.add(res);
      for (const event of events) res.write(`data: ${JSON.stringify(event)}\n\n`);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (url.pathname === '/state' && req.method === 'GET') {
      return json(res, { patient: state, currentPumpKeyType: 'ML-DSA-87', survivalHorizon: computeSurvivalHorizon(0, 'ML-DSA-87') });
    }
    if (url.pathname === '/chain-status' && req.method === 'GET') {
      const probe = await probeTestnet();
      return json(res, { ...probe, mode: process.env.QORECHAIN_MNEMONIC && process.env.QORECHAIN_RECIPIENT && probe.reachable ? 'real' : 'mock' });
    }
    if (url.pathname === '/evm-vault-status' && req.method === 'GET') return json(res, await getEVMVaultStatus());
    if (url.pathname === '/verify-safety' && req.method === 'POST') {
      const input = await body(req);
      const allowed = ['commitment', 'claim', 'attestation', 'agentPubKey'];
      const keys = Object.keys(input);
      if (keys.length !== allowed.length || keys.some((key) => !allowed.includes(key))) return json(res, { valid: false, reason: 'only commitment, claim, attestation, and agentPubKey are accepted' }, 400);
      return json(res, verifySafety(input));
    }
    if (url.pathname === '/command' && req.method === 'POST') return json(res, await command(await body(req)));
    if (url.pathname === '/rekey' && req.method === 'POST') return json(res, await rekeyPump(pump));
    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end(await readFile(join(root, 'dashboard/index.html')));
    }
    const asset = url.pathname === '/app.js' ? 'public/app.js' : url.pathname === '/dashboard.css' ? 'public/dashboard.css' : url.pathname === '/manus-routes.json' ? 'public/manus-routes.json' : url.pathname.slice(1);
    const content = await readFile(join(root, asset));
    const type = extname(asset) === '.css' ? 'text/css' : url.pathname.endsWith('.json') ? 'application/json' : 'text/javascript';
    res.writeHead(200, { 'Content-Type': type });
    res.end(content);
  } catch (error) {
    json(res, { error: error instanceof Error ? error.message : String(error) }, 500);
  }
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, '0.0.0.0', () => console.log(`[SERVER] PulseLattice dashboard at http://localhost:${port}`));
if (process.env.ENABLE_STARTUP_DEMO === 'true') {
  setTimeout(async () => {
    await command({ patientId: 'SYNTH-001', units: 1, timestamp: 1732534195000, nonce: 100 }, 1, true);
    await command({ patientId: 'SYNTH-001', units: 2, timestamp: 1732534200000, nonce: 101 });
    await command({ patientId: 'SYNTH-001', units: 30, timestamp: 1732534205000, nonce: 102 });
  }, 500);
}
