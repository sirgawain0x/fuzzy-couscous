import { Address } from "viem";

export type MembershipTier = "Creative Brand" | "Creative Professional" | "Creative Creator";

export type MembershipLock = {
  tier: MembershipTier;
  address: Address;
  priority: number;
};

export const MEMBERSHIP_PURCHASES_OPEN = false;

export const MEMBERSHIP_CLOSED_NOTICE =
  "New membership purchases are temporarily paused while we upgrade to our new membership contract on Base. Existing members retain full access.";

/**
 * Creative TV sovereign Base Mainnet (8453) Unlock Protocol lock addresses
 * (see `crtv3/deployments/base-unlock-8453.json`). Env-overridable.
 */
const DEFAULT_BRAND_LOCK_ADDRESS = "0x0CDb3E2F98a5347614d3590F9aF5A6411FdDd647";
const DEFAULT_PRO_LOCK_ADDRESS = "0x0D2993747cAca6456129551d798499B643348020";
const DEFAULT_CREATOR_LOCK_ADDRESS = "0xab0401164288e1F00a795cfCC5AbE51c35235686";

export const MEMBERSHIP_LOCKS: MembershipLock[] = [
  {
    tier: "Creative Brand",
    address: (process.env.NEXT_PUBLIC_BASE_BRAND_LOCK_ADDRESS?.trim() ||
      DEFAULT_BRAND_LOCK_ADDRESS) as Address,
    priority: 3,
  },
  {
    tier: "Creative Professional",
    address: (process.env.NEXT_PUBLIC_BASE_PRO_LOCK_ADDRESS?.trim() ||
      DEFAULT_PRO_LOCK_ADDRESS) as Address,
    priority: 2,
  },
  {
    tier: "Creative Creator",
    address: (process.env.NEXT_PUBLIC_BASE_CREATOR_LOCK_ADDRESS?.trim() ||
      DEFAULT_CREATOR_LOCK_ADDRESS) as Address,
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

// Tier pricing for display
export const TIER_PRICING: Record<
  MembershipTier,
  { price: string; duration: string; features: string[] }
> = {
  "Creative Creator": {
    price: "$10",
    duration: "1 month",
    features: [
      "10% performance fee floor (save 50%)",
      "Premium yield strategies",
      "Priority transaction processing",
    ],
  },
  "Creative Professional": {
    price: "$100",
    duration: "1 month",
    features: ["All Creative features", "Higher deposit limits", "Advanced analytics"],
  },
  "Creative Brand": {
    price: "$1,000",
    duration: "1 month",
    features: [
      "All Professional features",
      "Vault Factory access",
      "Custom Fee Receiver address",
      "White-label treasury tools",
    ],
  },
};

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
