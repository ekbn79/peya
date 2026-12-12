import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { CryptoAsset } from './assets';

/**
 * A small, self-contained test chain so crypto transfers have real hashes,
 * blocks and an explorer without touching any public network or keys.
 * Each block commits to the previous block's hash, so editing an old
 * transfer breaks verify(). It is a demo network, not a consensus system:
 * swap in a real testnet adapter (for example USDC on an EVM testnet) behind
 * the ChainAdapter interface for anything beyond the prototype.
 */
export interface ChainTx {
  hash: string;
  from: string;
  to: string;
  asset: CryptoAsset;
  /** Atomic units. */
  amount: number;
  memo?: string;
  timestamp: string;
  blockHeight: number;
}

export interface Block {
  height: number;
  timestamp: string;
  prevHash: string;
  txHashes: string[];
  hash: string;
}

export interface ChainAdapter {
  readonly network: string;
  submit(tx: Omit<ChainTx, 'hash' | 'blockHeight' | 'timestamp'>): ChainTx;
  getTx(hash: string): ChainTx | undefined;
  blocks(limit?: number): Block[];
  txsFor(address: string): ChainTx[];
  verify(): boolean;
}

export function hashHex(text: string): string {
  return bytesToHex(sha256(utf8ToBytes(text)));
}

/** Deterministic test address for an owner, shaped like an EVM address. */
export function testnetAddress(ownerId: string): string {
  return '0x' + hashHex(`peya-testnet:${ownerId}`).slice(0, 40);
}

export function isTestnetAddress(text: string): boolean {
  return /^0x[0-9a-f]{40}$/.test(text);
}

const GENESIS_PREV = '0'.repeat(64);

function blockHash(b: Omit<Block, 'hash'>): string {
  return hashHex(`${b.height}|${b.timestamp}|${b.prevHash}|${b.txHashes.join(',')}`);
}

function txHash(t: Omit<ChainTx, 'hash' | 'blockHeight'>, nonce: number): string {
  return '0x' + hashHex(`${t.from}|${t.to}|${t.asset}|${t.amount}|${t.memo ?? ''}|${t.timestamp}|${nonce}`);
}

/** One block per transfer: instant finality, good enough for a demo. */
export class SimulatedTestnet implements ChainAdapter {
  readonly network = 'peya-testnet';
  private chain: Block[] = [];
  private txs = new Map<string, ChainTx>();
  private nonce = 0;

  constructor(private readonly now: () => Date = () => new Date()) {
    const genesis = { height: 0, timestamp: new Date(0).toISOString(), prevHash: GENESIS_PREV, txHashes: [] };
    this.chain.push({ ...genesis, hash: blockHash(genesis) });
  }

  submit(input: Omit<ChainTx, 'hash' | 'blockHeight' | 'timestamp'>): ChainTx {
    if (!isTestnetAddress(input.from) || !isTestnetAddress(input.to)) throw new RangeError('Invalid testnet address');
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new RangeError('Amount must be positive');
    const timestamp = this.now().toISOString();
    const prev = this.chain[this.chain.length - 1]!;
    const hash = txHash({ ...input, timestamp }, this.nonce++);
    const tx: ChainTx = { ...input, timestamp, hash, blockHeight: prev.height + 1 };
    const header = { height: prev.height + 1, timestamp, prevHash: prev.hash, txHashes: [hash] };
    this.chain.push({ ...header, hash: blockHash(header) });
    this.txs.set(hash, tx);
    return tx;
  }

  getTx(hash: string): ChainTx | undefined {
    return this.txs.get(hash);
  }

  blocks(limit = 20): Block[] {
    return this.chain.slice(-limit).reverse();
  }

  txsFor(address: string): ChainTx[] {
    return [...this.txs.values()].filter((t) => t.from === address || t.to === address).reverse();
  }

  verify(): boolean {
    return this.chain.every((b, i) => {
      const { hash, ...header } = b;
      if (blockHash(header) !== hash) return false;
      return i === 0 ? b.prevHash === GENESIS_PREV : b.prevHash === this.chain[i - 1]!.hash;
    });
  }

  /** Test hook: tamper with a stored block to show verify() catches it. */
  _tamper(height: number, txHashes: string[]): void {
    const b = this.chain[height];
    if (b) b.txHashes = txHashes;
  }
}
