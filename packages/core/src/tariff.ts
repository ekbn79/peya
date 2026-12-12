import { bps, type CurrencyCode } from './money';

/** What kind of movement is being priced. */
export type PaymentKind = 'merchant' | 'p2p' | 'cash_out' | 'cash_in';
/** Where the payer's money comes from. */
export type FundingSource = 'wallet' | 'airtel' | 'tnm' | 'mpesa' | 'mtn' | 'card';

export interface FeeRule {
  /** Flat fee in minor units. */
  flat?: number;
  /** Percentage fee in basis points (100 = 1%). */
  bps?: number;
  min?: number;
  max?: number;
}

export interface Tariff {
  currency: CurrencyCode;
  /** Charged to the sender, per payment kind. */
  sender: Record<PaymentKind, FeeRule>;
  /** Extra charge to the sender for pulling money from a linked source. */
  funding: Record<FundingSource, FeeRule>;
  /** Charged to the receiving merchant (merchant discount rate). */
  merchantDiscount: FeeRule;
  /** Commission paid to an agent for cash-in or cash-out, out of the fee. */
  agentCommissionBps: number;
  /** Cross-network P2P (to a wallet on another operator). */
  crossNetwork: FeeRule;
}

export interface FeeLine {
  label: string;
  amount: number;
  payer: 'sender' | 'receiver';
}

export interface Quote {
  currency: CurrencyCode;
  amount: number;
  lines: FeeLine[];
  senderFee: number;
  receiverFee: number;
  /** What leaves the payer's funding source. */
  totalDebit: number;
  /** What lands with the receiver after their fees. */
  netCredit: number;
}

export interface QuoteInput {
  kind: PaymentKind;
  amount: number;
  source?: FundingSource;
  crossNetwork?: boolean;
}

/**
 * Sample Malawi tariff used by the demo. Real tariffs are configuration
 * owned by the operator back office, never hard-coded in clients.
 */
export const SAMPLE_TARIFF_MWK: Tariff = {
  currency: 'MWK',
  sender: {
    merchant: {},
    p2p: {},
    cash_out: { bps: 150, min: 10000 },
    cash_in: {},
  },
  funding: {
    wallet: {},
    airtel: { bps: 100 },
    tnm: { bps: 100 },
    mpesa: { bps: 100 },
    mtn: { bps: 100 },
    card: { bps: 150 },
  },
  merchantDiscount: { bps: 80, max: 150000 },
  agentCommissionBps: 4000,
  crossNetwork: { flat: 15000 },
};

export function applyRule(rule: FeeRule, amount: number): number {
  let fee = (rule.flat ?? 0) + (rule.bps ? bps(amount, rule.bps) : 0);
  if (rule.min !== undefined) fee = Math.max(fee, rule.min);
  if (rule.max !== undefined) fee = Math.min(fee, rule.max);
  return fee;
}

const FUNDING_LABEL: Record<FundingSource, string> = {
  wallet: 'MobiPeya wallet',
  airtel: 'Airtel Money',
  tnm: 'TNM Mpamba',
  mpesa: 'M-Pesa',
  mtn: 'MTN MoMo',
  card: 'Bank card',
};

export function fundingLabel(source: FundingSource): string {
  return FUNDING_LABEL[source];
}

/** Price a payment before the user confirms it. Pure and deterministic. */
export function quote(tariff: Tariff, input: QuoteInput): Quote {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new RangeError('Amount must be a positive whole number of minor units');
  }
  const source = input.source ?? 'wallet';
  const lines: FeeLine[] = [];
  const add = (label: string, amount: number, payer: FeeLine['payer']) => {
    if (amount > 0) lines.push({ label, amount, payer });
  };

  add(`${kindLabel(input.kind)} fee`, applyRule(tariff.sender[input.kind], input.amount), 'sender');
  if (input.kind !== 'cash_in') {
    add(`${fundingLabel(source)} charge`, applyRule(tariff.funding[source], input.amount), 'sender');
  }
  if (input.kind === 'p2p' && input.crossNetwork) {
    add('Cross-network charge', applyRule(tariff.crossNetwork, input.amount), 'sender');
  }
  if (input.kind === 'merchant') {
    add('Merchant discount rate', applyRule(tariff.merchantDiscount, input.amount), 'receiver');
  }

  const senderFee = sum(lines.filter((l) => l.payer === 'sender'));
  const receiverFee = sum(lines.filter((l) => l.payer === 'receiver'));
  return {
    currency: tariff.currency,
    amount: input.amount,
    lines,
    senderFee,
    receiverFee,
    totalDebit: input.amount + senderFee,
    netCredit: input.amount - receiverFee,
  };
}

function sum(lines: FeeLine[]): number {
  return lines.reduce((acc, l) => acc + l.amount, 0);
}

function kindLabel(kind: PaymentKind): string {
  return { merchant: 'Payment', p2p: 'Send', cash_out: 'Cash out', cash_in: 'Cash in' }[kind];
}
