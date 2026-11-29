import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ContractFactory, JsonRpcProvider, Wallet, hexlify } from 'ethers';
import { StargateClient } from '@cosmjs/stargate';
import solc from 'solc';
import { evmWindowStatus } from '@qorechain/evm';
import {
  buildRegisterPqcKeyMsg,
  deriveUnifiedAccount,
  EthNativeSigner,
  openEvmWindowMsg,
} from '@qorechain/sdk';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rpcUrl = process.env.QORECHAIN_EVM_RPC ?? 'https://evm-testnet.qore.host';
const mnemonic = process.env.QORECHAIN_MNEMONIC;
const clinicianPubKey = process.env.QORECHAIN_CLINICIAN_PUBKEY;
const agentAddress = process.env.QORECHAIN_AGENT_ADDRESS;

if (!mnemonic) throw new Error('QORECHAIN_MNEMONIC is required; use only the Diana testnet.');
if (!clinicianPubKey) throw new Error('QORECHAIN_CLINICIAN_PUBKEY must be a 2592-byte ML-DSA-87 public key as hex.');
if (!agentAddress) throw new Error('QORECHAIN_AGENT_ADDRESS is required.');

const restUrl = process.env.QORECHAIN_REST ?? 'https://api-testnet.qore.host';
const nativeRpcUrl = 'https://rpc-testnet.qore.host:443';
const unifiedAccount = await deriveUnifiedAccount(mnemonic, 0);
const provider = new JsonRpcProvider(rpcUrl, 9800);
const wallet = new Wallet(unifiedAccount.privateKey, provider);
if (wallet.address.toLowerCase() !== unifiedAccount.evm.toLowerCase()) throw new Error('Unified EVM derivation mismatch.');
const evmNativeAddress = unifiedAccount.cosmos;
const nativeClient = await StargateClient.connect(nativeRpcUrl);
const nativeFee = { amount: [{ denom: 'uqor', amount: '80000' }], gas: '400000' };
const accountMeta = async () => {
  const response = await fetch(`${restUrl}/cosmos/auth/v1beta1/accounts/${evmNativeAddress}`);
  const body = await response.json() as { account?: { account_number?: string; sequence?: string } };
  if (!body.account?.account_number || body.account.sequence === undefined) throw new Error('Unable to read the EVM deployer account sequence.');
  return { accountNumber: Number(body.account.account_number), sequence: Number(body.account.sequence) };
};
const account = new EthNativeSigner(unifiedAccount, { signMode: 'classical', rest: restUrl });
const statusResponse = await fetch(`${restUrl}/qorechain/pqc/v1/account/${evmNativeAddress}`);
const statusBody = await statusResponse.json() as { found?: boolean; account?: { public_key?: string } };
if (!statusResponse.ok) throw new Error(`Unable to query EVM deployer PQC status: HTTP ${statusResponse.status}.`);
const registered = { registered: statusBody.found === true, pubkey: statusBody.account?.public_key };
let registrationTxHash = '';
if (!registered.registered) {
  const registrationMessage = buildRegisterPqcKeyMsg(evmNativeAddress, { pqcKeypair: unifiedAccount.pqc, keyType: 'hybrid' });
  const result = await account.signAndBroadcast(nativeClient, { ...await accountMeta(), chainId: 'qorechain-diana', messages: [registrationMessage], fee: nativeFee, memo: 'PulseLattice EVM deployer ML-DSA-87 registration' });
  if (result.code !== 0) throw new Error(`PQC registration failed with code ${result.code}.`);
  registrationTxHash = result.transactionHash;
  console.log(`[NATIVE] PQC registration tx: ${registrationTxHash}`);
} else {
  console.log('[NATIVE] EVM deployer PQC key already registered');
}
const hybridAccount = new EthNativeSigner(unifiedAccount, { signMode: 'hybrid', rest: restUrl });
const currentWindow = await evmWindowStatus({ rest: restUrl, address: evmNativeAddress });
let windowTxHash = 'existing-live-window';
if (!currentWindow.live) {
  const windowMessage = openEvmWindowMsg({
    sender: evmNativeAddress,
    blocks: 600,
    maxTxs: 1,
    maxValue: '5000000',
    nativeOnly: false,
    allowedTargets: [],
  });
  const windowReceipt = await hybridAccount.signAndBroadcast(nativeClient, { ...await accountMeta(), chainId: 'qorechain-diana', messages: [windowMessage], fee: nativeFee, memo: 'PulseLattice one-transaction EVM deployment window' });
  windowTxHash = windowReceipt.transactionHash;
  console.log(`[NATIVE] authorization window tx: ${windowTxHash}`);
} else {
  console.log(`[NATIVE] authorization window already live; reusing it`);
}
nativeClient.disconnect();

const source = await readFile(resolve(root, 'contracts/DosingVault.sol'), 'utf8');
const input = {
  language: 'Solidity',
  sources: { 'DosingVault.sol': { content: source } },
  settings: { optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } },
};
const output = JSON.parse(solc.compile(JSON.stringify(input))) as { errors?: Array<{ severity: string; formattedMessage: string }>; contracts: Record<string, Record<string, { abi: unknown; evm: { bytecode: { object: string } } }>> };
for (const error of output.errors ?? []) {
  if (error.severity === 'error') throw new Error(error.formattedMessage);
}
const artifact = output.contracts['DosingVault.sol'].DosingVault;
const factory = new ContractFactory(artifact.abi, `0x${artifact.evm.bytecode.object}`, wallet);
const vault = await factory.deploy(
  process.env.QORECHAIN_PATIENT_ID ?? 'SYNTH-001',
  10,
  30,
  `0x${clinicianPubKey.replace(/^0x/, '')}`,
  agentAddress,
);
await vault.waitForDeployment();
const address = await vault.getAddress();
const deploymentReceipt = vault.deploymentTransaction();
if (!deploymentReceipt?.hash) throw new Error('EVM deployment transaction hash unavailable.');
const receipt = await deploymentReceipt.wait();
if (!receipt || receipt.status !== 1) throw new Error('EVM deployment receipt was not successful.');
const envPath = resolve(root, '.env');
const envText = await readFile(envPath, 'utf8');
const nextEnv = /^QORECHAIN_EVM_VAULT_ADDRESS=.*$/m.test(envText)
  ? envText.replace(/^QORECHAIN_EVM_VAULT_ADDRESS=.*$/m, `QORECHAIN_EVM_VAULT_ADDRESS=${address}`)
  : `${envText.trimEnd()}\nQORECHAIN_EVM_VAULT_ADDRESS=${address}\n`;
await writeFile(envPath, nextEnv, { mode: 0o600 });
const readmePath = resolve(root, 'README.md');
const readme = await readFile(readmePath, 'utf8');
const updatedReadme = readme
  .replace('[PASTE_YOUR_NEW_CONTRACT_ADDRESS_HERE]', address)
  .replace('[PASTE_NATIVE_TX_HASH_HERE]', windowTxHash)
  .replace('[PASTE_EVM_TX_HASH_HERE]', deploymentReceipt.hash);
await writeFile(readmePath, updatedReadme);
console.log(`[EVM] Diana vault deployed: ${address}`);
console.log(`[EVM] deployment tx: ${deploymentReceipt.hash}`);
console.log(`[EVM] RPC: ${rpcUrl}`);
console.log(`[EVM] chainId: 9800`);
