"use client";

import { useCallback, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import {
  useAccount,
  usePublicClient,
  useReadContract,
  useSwitchChain,
  useWriteContract,
} from "wagmi";
import { type Address, encodeAbiParameters, erc20Abi, formatUnits, parseUnits } from "viem";
import { base } from "viem/chains";

import { useMembership } from "@/context/MembershipContext";
import { useAppWallet } from "@/hooks/useAppWallet";
import {
  BASE_MAINNET_USDC_ADDRESS,
  MEMBERSHIP_PURCHASES_OPEN,
  MEMBERSHIP_REFERRER_ADDRESS,
  PUBLIC_LOCK_V15_ABI,
  TIER_PRICING,
  isCompromisedLegacyLock,
  type MembershipLock,
} from "@/lib/config/memberships";
import {
  normalizeTxErrorMessage,
  showTxErrorToast,
  showTxSuccessToast,
} from "@/lib/transactionToast";
import { USDC_DECIMALS } from "@/lib/usdc";

export type MembershipPurchaseStatus =
  | "idle"
  | "switching-chain"
  | "approving"
  | "purchasing"
  | "success"
  | "error";

export type MembershipPurchaseState = {
  status: MembershipPurchaseStatus;
  txHash?: `0x${string}`;
  error?: string;
};

const USER_REJECTION_PATTERNS = [
  "user rejected",
  "user denied",
  "user cancelled",
  "user canceled",
  "rejected the request",
  "request rejected",
  "denied transaction signature",
  "denied message signature",
  "cancelled by user",
  "canceled by user",
  "transaction was cancelled",
  "transaction was canceled",
  "transaction cancelled",
  "transaction canceled",
  "action_rejected",
];

function isUserRejectionError(error: unknown, normalizedLower: string): boolean {
  if (USER_REJECTION_PATTERNS.some((pattern) => normalizedLower.includes(pattern))) {
    return true;
  }

  let current: unknown = error;
  for (let depth = 0; depth < 6 && current && typeof current === "object"; depth++) {
    const rec = current as Record<string, unknown>;
    const code = rec.code;
    if (code === 4001 || code === "4001" || code === "ACTION_REJECTED") {
      return true;
    }
    if (rec.name === "UserRejectedRequestError") {
      return true;
    }
    if (typeof rec.shortMessage === "string") {
      const shortLower = rec.shortMessage.toLowerCase();
      if (USER_REJECTION_PATTERNS.some((pattern) => shortLower.includes(pattern))) {
        return true;
      }
    }
    if (typeof rec.message === "string") {
      const msgLower = rec.message.toLowerCase();
      if (USER_REJECTION_PATTERNS.some((pattern) => msgLower.includes(pattern))) {
        return true;
      }
    }
    current = rec.cause;
  }

  return false;
}

function formatPurchaseError(error: unknown): string {
  const baseMessage = normalizeTxErrorMessage(
    error,
    "Failed to complete membership purchase. Please try again."
  );
  const lower = baseMessage.toLowerCase();

  if (isUserRejectionError(error, lower)) {
    return "Transaction was cancelled";
  }

  if (
    lower.includes("insufficient funds for gas") ||
    lower.includes("insufficient funds for intrinsic transaction cost")
  ) {
    return "Insufficient ETH on Base to pay network gas fees. Add a small amount of ETH on Base and try again.";
  }

  if (lower.includes("transfer amount exceeds balance") || lower.includes("insufficient balance")) {
    return "Insufficient USDC balance on Base for this membership tier.";
  }

  if (lower.includes("max_keys") || lower.includes("max keys")) {
    return "You already hold the maximum number of keys (4) allowed for this pass.";
  }

  if (
    lower.includes("chain mismatch") ||
    lower.includes("wrong network") ||
    lower.includes("switch chain")
  ) {
    return "Please switch your wallet to Base Mainnet and try again.";
  }

  return baseMessage.length > 180 ? `${baseMessage.slice(0, 180)}…` : baseMessage;
}

export function useMembershipPurchase(selectedLock: MembershipLock) {
  const { address: appWalletAddress } = useAppWallet();
  const { address: wagmiAddress, chain } = useAccount();
  const { getAccessToken } = usePrivy();
  const { refresh: refreshMembership } = useMembership();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: base.id });

  const buyerAddress = (appWalletAddress ?? wagmiAddress) as Address | undefined;

  const [state, setState] = useState<MembershipPurchaseState>({ status: "idle" });

  // Always read USDC balance on Base Mainnet (8453) where the sovereign locks live.
  const {
    data: usdcBalanceRaw,
    isLoading: isBalanceLoading,
    refetch: refetchUsdcBalance,
  } = useReadContract({
    address: BASE_MAINNET_USDC_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: buyerAddress ? [buyerAddress] : undefined,
    chainId: base.id,
    query: {
      enabled: Boolean(buyerAddress),
    },
  });

  // Read live on-chain keyPrice from the selected sovereign PublicLockV15 contract.
  const { data: onChainKeyPrice } = useReadContract({
    address: selectedLock.address,
    abi: PUBLIC_LOCK_V15_ABI,
    functionName: "keyPrice",
    chainId: base.id,
    query: {
      enabled: !isCompromisedLegacyLock(selectedLock.address),
    },
  });

  const fallbackPrice = parseUnits(TIER_PRICING[selectedLock.tier].priceUsdc, USDC_DECIMALS);
  const priceRaw = onChainKeyPrice ?? fallbackPrice;
  const priceFormatted = formatUnits(priceRaw, USDC_DECIMALS);
  const hasLoadedBalance = usdcBalanceRaw !== undefined;
  const usdcBalanceFormatted = hasLoadedBalance ? formatUnits(usdcBalanceRaw, USDC_DECIMALS) : "0";
  const hasSufficientBalance = hasLoadedBalance && usdcBalanceRaw >= priceRaw;

  const reset = useCallback(() => {
    setState({ status: "idle" });
  }, []);

  const purchase = useCallback(
    async (email: string): Promise<boolean> => {
      if (!MEMBERSHIP_PURCHASES_OPEN) {
        setState({
          status: "error",
          error: "Membership purchases are currently paused.",
        });
        return false;
      }

      if (isCompromisedLegacyLock(selectedLock.address)) {
        setState({
          status: "error",
          error: "This membership lock is retired and cannot accept purchases.",
        });
        return false;
      }

      if (!buyerAddress) {
        setState({
          status: "error",
          error: "Connect or sign in to your wallet before purchasing a membership.",
        });
        return false;
      }

      const trimmedEmail = email.trim();
      if (!trimmedEmail || !trimmedEmail.includes("@")) {
        setState({
          status: "error",
          error: "Please enter a valid email address.",
        });
        return false;
      }

      if (!publicClient) {
        setState({
          status: "error",
          error: "Base network client is not ready. Please try again in a moment.",
        });
        return false;
      }

      try {
        // Check live on-chain Base balance, price, and allowance BEFORE prompting a chain switch
        // so users short on Base USDC see an immediate error without an unnecessary network prompt.
        const [latestBalance, latestKeyPrice, currentAllowance] = await Promise.all([
          publicClient.readContract({
            address: BASE_MAINNET_USDC_ADDRESS,
            abi: erc20Abi,
            functionName: "balanceOf",
            args: [buyerAddress],
          }),
          publicClient
            .readContract({
              address: selectedLock.address,
              abi: PUBLIC_LOCK_V15_ABI,
              functionName: "keyPrice",
            })
            .catch(() => priceRaw),
          publicClient.readContract({
            address: BASE_MAINNET_USDC_ADDRESS,
            abi: erc20Abi,
            functionName: "allowance",
            args: [buyerAddress, selectedLock.address],
          }),
        ]);

        if (latestBalance < latestKeyPrice) {
          const needed = Number(formatUnits(latestKeyPrice, USDC_DECIMALS)).toLocaleString(
            undefined,
            { maximumFractionDigits: 2 }
          );
          const available = Number(formatUnits(latestBalance, USDC_DECIMALS)).toLocaleString(
            undefined,
            { minimumFractionDigits: 2, maximumFractionDigits: 2 }
          );
          const insufficientMessage = `Insufficient USDC on Base. You have $${available} USDC and need $${needed} USDC.`;
          setState({ status: "error", error: insufficientMessage });
          showTxErrorToast({
            title: "Insufficient USDC balance",
            description: insufficientMessage,
          });
          return false;
        }

        // Ensure wallet is on Base Mainnet (8453) before submitting transactions
        if (chain?.id !== base.id) {
          setState({ status: "switching-chain" });
          await switchChainAsync({ chainId: base.id });
        }

        // Step 1: Approve USDC spend for the sovereign PublicLockV15 contract if needed
        if (currentAllowance < latestKeyPrice) {
          setState({ status: "approving" });
          const approveHash = await writeContractAsync({
            address: BASE_MAINNET_USDC_ADDRESS,
            abi: erc20Abi,
            functionName: "approve",
            args: [selectedLock.address, latestKeyPrice],
            chainId: base.id,
          });

          const approveReceipt = await publicClient.waitForTransactionReceipt({
            hash: approveHash,
            timeout: 120_000,
          });

          if (approveReceipt.status !== "success") {
            throw new Error("USDC approval transaction reverted on Base.");
          }
        }

        // Step 2: Purchase membership key on Base Mainnet
        setState({ status: "purchasing" });
        const encodedEmail = encodeAbiParameters(
          [{ type: "string", name: "email" }],
          [trimmedEmail]
        );

        const purchaseHash = await writeContractAsync({
          address: selectedLock.address,
          abi: PUBLIC_LOCK_V15_ABI,
          functionName: "purchase",
          args: [
            [latestKeyPrice],
            [buyerAddress],
            [MEMBERSHIP_REFERRER_ADDRESS],
            [buyerAddress],
            [encodedEmail],
          ],
          chainId: base.id,
        });

        const purchaseReceipt = await publicClient.waitForTransactionReceipt({
          hash: purchaseHash,
          timeout: 120_000,
        });

        if (purchaseReceipt.status !== "success") {
          throw new Error("Membership purchase transaction reverted on Base.");
        }

        setState({ status: "success", txHash: purchaseHash });

        showTxSuccessToast({
          title: `${selectedLock.tier} unlocked`,
          description: "Your membership pass is active on Base and 10% member fees are enabled.",
          txHash: purchaseHash,
          chainId: base.id,
        });

        // Refresh on-chain membership state, USDC balance, and shared ad-free cookie
        await Promise.allSettled([
          refreshMembership(),
          refetchUsdcBalance(),
          (async () => {
            const token = await getAccessToken().catch(() => null);
            if (!token) return;
            await fetch("/api/ad-free/sync", {
              method: "POST",
              headers: { Authorization: `Bearer ${token}` },
              credentials: "same-origin",
            });
          })(),
        ]);

        return true;
      } catch (error) {
        const message = formatPurchaseError(error);
        setState({ status: "error", error: message });
        showTxErrorToast({
          title: "Membership purchase failed",
          description: message,
        });
        return false;
      }
    },
    [
      buyerAddress,
      chain?.id,
      getAccessToken,
      priceRaw,
      publicClient,
      refetchUsdcBalance,
      refreshMembership,
      selectedLock.address,
      selectedLock.tier,
      switchChainAsync,
      writeContractAsync,
    ]
  );

  return {
    buyerAddress,
    chainId: chain?.id,
    isBalanceLoading,
    hasLoadedBalance,
    usdcBalanceFormatted,
    priceFormatted,
    priceRaw,
    hasSufficientBalance,
    state,
    purchase,
    reset,
  };
}
