import { type Address, createPublicClient, fallback, http } from "viem";
import { base } from "viem/chains";

import {
  MEMBERSHIP_LOCKS,
  type MembershipTier,
  PUBLIC_LOCK_V15_ABI,
} from "@/lib/config/memberships";
import { unlockChainId, unlockProviderUrl } from "@/lib/config/unlock";

export type UnlockMembershipState = {
  hasValidKey: boolean;
  expiresAtMs: number | null;
  error?: string;
};

const MAX_KEYS_TO_INSPECT = 4;
const MAX_SAFE_EXPIRATION_SECONDS = 32_503_680_000n; // Year 3000

const createBaseMembershipClient = () => {
  const transports = [];

  if (typeof window !== "undefined") {
    transports.push(
      http("/api/rpc/base", {
        batch: { wait: 50 },
        retryCount: 2,
        retryDelay: 500,
      })
    );
  }

  transports.push(
    http(unlockProviderUrl, {
      batch: { wait: 50 },
      retryCount: 2,
      retryDelay: 500,
    })
  );

  if (unlockProviderUrl !== "https://mainnet.base.org") {
    transports.push(
      http("https://mainnet.base.org", {
        batch: { wait: 50 },
        retryCount: 1,
      })
    );
  }

  return createPublicClient({
    chain: base,
    transport: fallback(transports),
  });
};

let cachedClient: ReturnType<typeof createBaseMembershipClient> | null = null;

const getBaseMembershipClient = () => {
  if (!cachedClient) {
    cachedClient = createBaseMembershipClient();
  }
  return cachedClient;
};

const createEmptyState = () =>
  MEMBERSHIP_LOCKS.reduce<Record<MembershipTier, UnlockMembershipState>>(
    (accumulator, membershipLock) => {
      accumulator[membershipLock.tier] = {
        hasValidKey: false,
        expiresAtMs: null,
      };
      return accumulator;
    },
    {} as Record<MembershipTier, UnlockMembershipState>
  );

async function fetchLatestKeyExpirationMs(
  client: ReturnType<typeof createBaseMembershipClient>,
  lockAddress: Address,
  walletAddress: Address
): Promise<number | null> {
  try {
    const balance = await client.readContract({
      address: lockAddress,
      abi: PUBLIC_LOCK_V15_ABI,
      functionName: "balanceOf",
      args: [walletAddress],
    });

    const count = Math.min(Number(balance), MAX_KEYS_TO_INSPECT);
    if (!Number.isFinite(count) || count <= 0) {
      return null;
    }

    let maxExpirationSeconds = 0n;
    for (let index = 0; index < count; index++) {
      const tokenId = await client.readContract({
        address: lockAddress,
        abi: PUBLIC_LOCK_V15_ABI,
        functionName: "tokenOfOwnerByIndex",
        args: [walletAddress, BigInt(index)],
      });

      const expiration = await client.readContract({
        address: lockAddress,
        abi: PUBLIC_LOCK_V15_ABI,
        functionName: "keyExpirationTimestampFor",
        args: [tokenId],
      });

      if (expiration > maxExpirationSeconds) {
        maxExpirationSeconds = expiration;
      }
    }

    if (maxExpirationSeconds <= 0n || maxExpirationSeconds > MAX_SAFE_EXPIRATION_SECONDS) {
      return null;
    }

    return Number(maxExpirationSeconds) * 1000;
  } catch {
    return null;
  }
}

export const fetchUnlockMembershipStates = async (walletAddress: Address) => {
  const BASE_MAINNET_CHAIN_ID = 8453;
  if (unlockChainId !== BASE_MAINNET_CHAIN_ID) {
    console.warn(
      "[unlockMemberships] Unlock chain ID mismatch:",
      unlockChainId,
      "Expected Base Mainnet (8453). Reading sovereign Base Mainnet locks directly."
    );
  }

  const client = getBaseMembershipClient();

  const results = await Promise.all(
    MEMBERSHIP_LOCKS.map(async (lock) => {
      try {
        const hasValidKey = await client.readContract({
          address: lock.address,
          abi: PUBLIC_LOCK_V15_ABI,
          functionName: "getHasValidKey",
          args: [walletAddress],
        });

        const expiresAtMs = hasValidKey
          ? await fetchLatestKeyExpirationMs(client, lock.address, walletAddress)
          : null;

        return {
          lock,
          state: {
            hasValidKey: Boolean(hasValidKey),
            expiresAtMs,
          } satisfies UnlockMembershipState,
        };
      } catch (error) {
        console.error(`[unlockMemberships] Failed to fetch ${lock.tier} membership:`, {
          lockAddress: lock.address,
          walletAddress,
          error: error instanceof Error ? error.message : String(error),
        });

        return {
          lock,
          state: {
            hasValidKey: false,
            expiresAtMs: null,
            error: error instanceof Error ? error.message : "Failed to fetch membership",
          } satisfies UnlockMembershipState,
        };
      }
    })
  );

  return results.reduce<Record<MembershipTier, UnlockMembershipState>>((accumulator, result) => {
    accumulator[result.lock.tier] = result.state;
    return accumulator;
  }, createEmptyState());
};
