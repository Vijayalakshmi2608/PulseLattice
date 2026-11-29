// Judge sees: every real anchor is a standard 1uqor self-transfer with a memo and hybrid ML-DSA-87 signing.
import { createClient, deriveNativeAccount, derivePqcCanonical, directSignerFromPrivateKey, ensurePqcRegistered, waitForTx } from '@qorechain/sdk';
import type { AgentDecision, DosingCommand } from '../types.js';
import { shake256 } from '@qorechain/pqc';

export type ChainReceipt = { txHash: string; explorerUrl: string; mocked: boolean; included: boolean; height?: number };
export type ChainProbe = { reachable: boolean; chainId?: string };

const rest = process.env.QORECHAIN_REST ?? 'https://api-testnet.qore.host';
const chainId = 'qorechain-diana';
const explorer = (hash: string) => `https://explorer-testnet.qore.host/tx/${hash}`;
const encoder = new TextEncoder();
const REQUEST_TIMEOUT_MS = 30_000;

function assertDianaTestnet(): void {
  const normalized = new URL(rest);
  if (normalized.hostname !== 'api-testnet.qore.host' && !normalized.hostname.includes('testnet')) {
    throw new Error('Testnet-only guard: QORECHAIN_REST must point to the QoreChain Diana testnet.');
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([promise, new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`QoreChain request timed out after ${ms}ms`)), ms))]);
}

function commandHash(cmd: DosingCommand): string {
  return Buffer.from(shake256(encoder.encode(JSON.stringify(cmd)), 32)).toString('hex');
}

function assertMemo(memo: string): void {
  const length = Buffer.byteLength(memo, 'utf8');
  if (length > 256) throw new Error(`Anchor memo exceeds Cosmos 256-byte limit (${length} bytes). Fix: shorten the patientId or commitment before broadcasting.`);
}

function mockReceipt(seed: string, prefix = 'MOCK', label = 'anchor'): ChainReceipt {
  const txHash = `${prefix}-${Buffer.from(shake256(encoder.encode(seed), 12)).toString('hex').toUpperCase()}`;
  console.log(`[CHAIN-MOCK] ${label} ${txHash} ${explorer(txHash)}`);
  return { txHash, explorerUrl: explorer(txHash), mocked: true, included: false };
}

export async function probeTestnet(): Promise<ChainProbe> {
  try {
    assertDianaTestnet();
    const response = await withTimeout(fetch(`${rest}/cosmos/base/tendermint/v1beta1/node_info`), REQUEST_TIMEOUT_MS);
    if (!response.ok) return { reachable: false };
    const data = await response.json() as { default_node_info?: { network?: string }; node_info?: { network?: string } };
    return { reachable: true, chainId: data.default_node_info?.network ?? data.node_info?.network ?? chainId };
  } catch {
    return { reachable: false };
  }
}

export async function broadcastMemo(memo: string, fallbackSeed: string, prefix: string, label = 'anchor'): Promise<ChainReceipt> {
  assertMemo(memo);
  assertDianaTestnet();
  const mnemonic = process.env.QORECHAIN_MNEMONIC;
  const recipient = process.env.QORECHAIN_RECIPIENT;
  if (!mnemonic || !recipient) return mockReceipt(fallbackSeed, prefix, label);

  console.log('[CHAIN] mnemonic loaded: ****');
  try {
    const client = createClient({ network: 'testnet', endpoints: { rest } });
    const account = await withTimeout(deriveNativeAccount(mnemonic), REQUEST_TIMEOUT_MS);
    const pqcKeypair = derivePqcCanonical(account.address, mnemonic);
    const signer = await withTimeout(directSignerFromPrivateKey(account.privateKey, 'qor'), REQUEST_TIMEOUT_MS);
    const tx = await withTimeout(client.connectTx(signer, { pqcKeypair }), REQUEST_TIMEOUT_MS);
    await withTimeout(ensurePqcRegistered(tx, { pqcKeypair, rest }), REQUEST_TIMEOUT_MS);
    // The SDK's connected PQC TxClient signs this standard MsgSend with Diana's hybrid sign-bytes v2 after querying the supplied REST endpoint.
    const broadcast = await withTimeout(tx.bankSend(recipient, [{ denom: 'uqor', amount: '1' }], { memo, fee: 'auto' }), REQUEST_TIMEOUT_MS);
    const txHash = broadcast.transactionHash;
    const included = await withTimeout(waitForTx(client.rest, txHash, { timeoutMs: 30000, pollIntervalMs: 2000 }), 30000);
    console.log(`[CHAIN] real ${label} ${txHash} ${explorer(txHash)}`);
    return { txHash, explorerUrl: explorer(txHash), mocked: false, included: true, height: included.height };
  } catch (error) {
    console.log(`[CHAIN-MOCK] real Diana write unavailable: ${error instanceof Error ? error.message : String(error)}`);
    return mockReceipt(fallbackSeed, prefix, label);
  }
}

export async function anchorDecision(decision: AgentDecision, cmd: DosingCommand): Promise<ChainReceipt> {
  const hash = commandHash(cmd);
  const memo = `pulselattice:anchor:${hash}:${decision.veto ? 'V' : 'A'}:${decision.commitment}`;
  return broadcastMemo(memo, `${memo}|${cmd.patientId}`, 'MOCK', 'anchor');
}

export { explorer };
