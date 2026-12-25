import { type Address, isAddress } from "viem";

export type MembershipTier = "Creative Brand" | "Creative Professional" | "Creative Creator";

export type MembershipLock = {
  tier: MembershipTier;
  address: Address;
  priority: number;
};

export const MEMBERSHIP_PURCHASES_OPEN = true;

export const MEMBERSHIP_CLOSED_NOTICE =
  "New membership purchases are temporarily paused while we upgrade to our new membership contract on Base. Existing members retain full access.";

/**
 * Legacy Unlock DAO Base locks deployed under the compromised Dec 2026 Base ProxyAdmin.
 * Purchases and lookups to these locks must always be refused.
 */
export const COMPROMISED_LEGACY_LOCKS = new Set<string>([
  "0xf7c4cd399395d80f9d61fde833849106775269c6",
  "0x13b818daf7016b302383737ba60c3a39fef231cf",
  "0x9c3744c96200a52d05a630d4aec0db707d7509be",
]);

export function isCompromisedLegacyLock(address?: string | null): boolean {
  if (!address) return false;
  return COMPROMISED_LEGACY_LOCKS.has(address.trim().toLowerCase());
}

/**
 * Creative TV sovereign Base Mainnet (8453) Unlock Protocol lock addresses
 * (see `crtv3/deployments/base-unlock-8453.json`). Env-overridable.
 */
const DEFAULT_BRAND_LOCK_ADDRESS: Address = "0x0CDb3E2F98a5347614d3590F9aF5A6411FdDd647";
const DEFAULT_PRO_LOCK_ADDRESS: Address = "0x0D2993747cAca6456129551d798499B643348020";
const DEFAULT_CREATOR_LOCK_ADDRESS: Address = "0xab0401164288e1F00a795cfCC5AbE51c35235686";

function resolveSovereignLockAddress(raw: string | undefined, fallback: Address): Address {
  const trimmed = raw?.trim();
  if (!trimmed || !isAddress(trimmed)) return fallback;
  if (isCompromisedLegacyLock(trimmed)) return fallback;
  return trimmed as Address;
}

export const MEMBERSHIP_LOCKS: MembershipLock[] = [
  {
    tier: "Creative Brand",
    address: resolveSovereignLockAddress(
      process.env.NEXT_PUBLIC_BASE_BRAND_LOCK_ADDRESS,
      DEFAULT_BRAND_LOCK_ADDRESS
    ),
    priority: 3,
  },
  {
    tier: "Creative Professional",
    address: resolveSovereignLockAddress(
      process.env.NEXT_PUBLIC_BASE_PRO_LOCK_ADDRESS,
      DEFAULT_PRO_LOCK_ADDRESS
    ),
    priority: 2,
  },
  {
    tier: "Creative Creator",
    address: resolveSovereignLockAddress(
      process.env.NEXT_PUBLIC_BASE_CREATOR_LOCK_ADDRESS,
      DEFAULT_CREATOR_LOCK_ADDRESS
    ),
    priority: 1,
  },
];

// Tier priority for access control — higher number = more access
export const TIER_PRIORITY: Record<MembershipTier | "None", number> = {
  None: 0,
  "Creative Creator": 1,
  "Creative Professional": 2,
  "Creative Brand": 3,
};

// Tier pricing for display and on-chain Base USDC purchase fallback
export const TIER_PRICING: Record<
  MembershipTier,
  { price: string; priceUsdc: string; duration: string; features: string[] }
> = {
  "Creative Creator": {
    price: "$10",
    priceUsdc: "10",
    duration: "1 month",
    features: [
      "10% performance fee floor (save 50%)",
      "Premium yield strategies",
      "Priority transaction processing",
    ],
  },
  "Creative Professional": {
    price: "$100",
    priceUsdc: "100",
    duration: "1 month",
    features: ["All Creative features", "Higher deposit limits", "Advanced analytics"],
  },
  "Creative Brand": {
    price: "$1,000",
    priceUsdc: "1000",
    duration: "1 month",
    features: [
      "All Professional features",
      "Vault Factory access",
      "Custom Fee Receiver address",
      "White-label treasury tools",
    ],
  },
};

/** Base Mainnet USDC contract used by the sovereign PublicLockV15 membership locks. */
export const BASE_MAINNET_USDC_ADDRESS: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

/** Default referrer passed to PublicLockV15.purchase (matches Creative TV). */
export const MEMBERSHIP_REFERRER_ADDRESS: Address = "0x1Fde40a4046Eda0cA0539Dd6c77ABF8933B94260";

/** Minimal ABI for sovereign Unlock PublicLockV15 membership reads and purchases. */
export const PUBLIC_LOCK_V15_ABI = [
  {
    name: "getHasValidKey",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "_user", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    name: "balanceOf",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "_keyOwner", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "tokenOfOwnerByIndex",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "_keyOwner", type: "address" },
      { name: "_index", type: "uint256" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "keyExpirationTimestampFor",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "_tokenId", type: "uint256" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "keyPrice",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "tokenAddress",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    name: "purchase",
    type: "function",
    stateMutability: "payable",
    inputs: [
      { name: "_values", type: "uint256[]" },
      { name: "_recipients", type: "address[]" },
      { name: "_referrers", type: "address[]" },
      { name: "_keyManagers", type: "address[]" },
      { name: "_data", type: "bytes[]" },
    ],
    outputs: [{ name: "tokenIds", type: "uint256[]" }],
  },
] as const;

// Fee infrastructure addresses (Base Mainnet)
export const CREATIVE_TREASURY_ADDRESS: Address = "0xf46F1BA19A9280F752a451d0973b047D81c63D70";

export const YEARN_ACCOUNTANT_ADDRESS: Address = "0x1f399808fE52d0E960CAB84b6b54d5707ab27c8a";

// Tiers that can set a custom Fee Receiver Address
export const FEE_RECEIVER_TIERS: MembershipTier[] = ["Creative Brand", "Creative Creator"];

export const MEMBERSHIP_CHECKSUM = MEMBERSHIP_LOCKS.reduce<Record<Address, MembershipTier>>(
  (accumulator, lock) => {
    accumulator[lock.address] = lock.tier;
    return accumulator;
  },
  {}
);
