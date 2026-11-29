import { Contract, JsonRpcProvider, Wallet, hexlify } from 'ethers';
import { deriveEvmAccount } from '@qorechain/sdk';

const rpcUrl = process.env.QORECHAIN_EVM_RPC ?? 'https://evm-testnet.qore.host';
const vaultAddress = process.env.QORECHAIN_EVM_VAULT_ADDRESS;
const mnemonic = process.env.QORECHAIN_MNEMONIC;
const abi = [
  'function administerDose(uint256 units, bytes signature)',
  'function triggerAgentVeto()',
  'function patientId() view returns (string)',
  'function maxSingleDose() view returns (uint256)',
  'function dailyLimit() view returns (uint256)',
  'function dosesToday() view returns (uint256)',
  'function isPaused() view returns (bool)',
  'event DoseAdministered(address indexed caller, uint256 units, uint256 totalToday)',
  'event AgentVeto(address indexed agent)',
];

export type EVMVaultStatus = {
  configured: boolean;
  reachable: boolean;
  address?: string;
  maxSingleDose: number;
  dailyLimit: number;
  dosesToday: number;
  isPaused: boolean;
};

function configured(): boolean {
  return Boolean(vaultAddress && mnemonic);
}

async function contract(): Promise<Contract> {
  if (!vaultAddress || !mnemonic) throw new Error('EVM vault is not configured; set QORECHAIN_EVM_VAULT_ADDRESS and QORECHAIN_MNEMONIC.');
  const account = await deriveEvmAccount(mnemonic) as { privateKey: Uint8Array };
  const provider = new JsonRpcProvider(rpcUrl, 9800);
  return new Contract(vaultAddress, abi, new Wallet(hexlify(account.privateKey), provider));
}

export async function submitEVMCommand(units: number, signature: Uint8Array | string): Promise<{ mocked: boolean; txHash?: string }> {
  if (!configured()) {
    console.log('[EVM-MOCK] administerDose skipped: vault is not configured');
    return { mocked: true };
  }
  const vault = await contract();
  const tx = await vault.administerDose(units, typeof signature === 'string' ? signature : `0x${Buffer.from(signature).toString('hex')}`);
  const receipt = await tx.wait();
  console.log(`[EVM] administerDose ${receipt.hash}`);
  return { mocked: false, txHash: receipt.hash };
}

export async function triggerEVMVeto(): Promise<{ mocked: boolean; txHash?: string }> {
  if (!configured()) {
    console.log('[EVM-MOCK] triggerAgentVeto skipped: vault is not configured');
    return { mocked: true };
  }
  const vault = await contract();
  const tx = await vault.triggerAgentVeto();
  const receipt = await tx.wait();
  console.log(`[EVM] triggerAgentVeto ${receipt.hash}`);
  return { mocked: false, txHash: receipt.hash };
}

export async function getEVMVaultStatus(): Promise<EVMVaultStatus> {
  const fallback: EVMVaultStatus = { configured: configured(), reachable: false, address: vaultAddress, maxSingleDose: 10, dailyLimit: 30, dosesToday: 0, isPaused: false };
  if (!configured()) return fallback;
  try {
    const vault = await contract();
    const [maxSingleDose, dailyLimit, dosesToday, isPaused] = await Promise.all([
      vault.maxSingleDose(), vault.dailyLimit(), vault.dosesToday(), vault.isPaused(),
    ]);
    return { ...fallback, reachable: true, maxSingleDose: Number(maxSingleDose), dailyLimit: Number(dailyLimit), dosesToday: Number(dosesToday), isPaused };
  } catch (error) {
    console.log(`[EVM] status unavailable: ${error instanceof Error ? error.message : String(error)}`);
    return fallback;
  }
}
