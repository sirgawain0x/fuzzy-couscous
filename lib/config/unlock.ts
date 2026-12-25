import { isAddress } from "viem";

const DEFAULT_UNLOCK_CLIENT_ID = "creative-bank";
const BASE_MAINNET_CHAIN_ID = 8453;
const DEFAULT_UNLOCK_ADDRESS = "0xa2cd07099ec07C39be741DCF5Cac5C19f33cD3C4";
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const COMPROMISED_LEGACY_UNLOCK_ADDRESS = "0xd0b14797b9d08493392865647384974470202a78";
const DEFAULT_UNLOCK_PROVIDER_URL = "https://mainnet.base.org";

const configuredChainId = Number(process.env.NEXT_PUBLIC_UNLOCK_CHAIN_ID ?? BASE_MAINNET_CHAIN_ID);

const resolveChainLabel = (chainId: number) => {
  if (chainId === BASE_MAINNET_CHAIN_ID) {
    return "Base";
  }

  return `Chain ${chainId}`;
};

const resolveUnlockAddress = (): string => {
  const candidates = [
    process.env.NEXT_PUBLIC_BASE_UNLOCK_FACTORY_ADDRESS,
    process.env.NEXT_PUBLIC_UNLOCK_ADDRESS,
  ];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (!trimmed || !isAddress(trimmed)) continue;
    const lower = trimmed.toLowerCase();
    if (lower !== ZERO_ADDRESS && lower !== COMPROMISED_LEGACY_UNLOCK_ADDRESS) {
      return trimmed;
    }
  }
  return DEFAULT_UNLOCK_ADDRESS;
};

const resolveUnlockProviderUrl = (): string => {
  const configured = process.env.NEXT_PUBLIC_UNLOCK_PROVIDER_URL?.trim();
  if (configured && !configured.includes("unlock-protocol.com")) {
    return configured;
  }
  return DEFAULT_UNLOCK_PROVIDER_URL;
};

export const unlockClientId = process.env.NEXT_PUBLIC_UNLOCK_CLIENT_ID ?? DEFAULT_UNLOCK_CLIENT_ID;

export const unlockChainId = Number.isNaN(configuredChainId)
  ? BASE_MAINNET_CHAIN_ID
  : configuredChainId;

export const unlockChainLabel = resolveChainLabel(unlockChainId);

export const unlockAddress = resolveUnlockAddress();

export const unlockProviderUrl = resolveUnlockProviderUrl();
