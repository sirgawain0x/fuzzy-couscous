"use client";

import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";

import { useAuth } from "@/context/AuthContext";
import { useMembership } from "@/context/MembershipContext";
import { useMembershipPurchase } from "@/hooks/useMembershipPurchase";
import {
  MEMBERSHIP_CLOSED_NOTICE,
  MEMBERSHIP_LOCKS,
  MEMBERSHIP_PURCHASES_OPEN,
  TIER_PRICING,
  type MembershipTier,
} from "@/lib/config/memberships";
import { unlockChainLabel } from "@/lib/config/unlock";

export interface MembershipCheckoutProps {
  onClose: () => void;
  onPurchaseSuccess?: () => void;
  initialTier?: MembershipTier;
}

const formatUsdAmount = (raw: string): string => {
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  return num.toLocaleString(undefined, {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
};

/**
 * Self-hosted on-chain Base USDC checkout for Creative sovereign Unlock Protocol passes.
 * Replaces the deprecated Unlock Labs hosted checkout iframe.
 */
export function MembershipCheckout({
  onClose,
  onPurchaseSuccess,
  initialTier,
}: MembershipCheckoutProps) {
  const { user, status: authStatus, login } = useAuth();
  const { locks: membershipLocks } = useMembership();

  const sortedLocks = useMemo(
    () => [...MEMBERSHIP_LOCKS].sort((a, b) => a.priority - b.priority),
    []
  );

  const [selectedTier, setSelectedTier] = useState<MembershipTier>(
    initialTier ?? sortedLocks[0]?.tier ?? "Creative Creator"
  );
  const [email, setEmail] = useState<string>(user?.email ?? "");
  const [emailError, setEmailError] = useState<string | null>(null);
  const hasPrefilledEmailRef = useRef(Boolean(user?.email));
  const emailInputRef = useRef<HTMLInputElement>(null);
  const emailFieldId = useId();
  const emailHelpId = useId();
  const emailErrorId = useId();

  useEffect(() => {
    if (!hasPrefilledEmailRef.current && user?.email) {
      hasPrefilledEmailRef.current = true;
      setEmail(user.email);
    }
  }, [user?.email]);

  const selectedLock = useMemo(
    () => sortedLocks.find((lock) => lock.tier === selectedTier) ?? sortedLocks[0],
    [selectedTier, sortedLocks]
  );

  const {
    buyerAddress,
    isBalanceLoading,
    hasLoadedBalance,
    usdcBalanceFormatted,
    priceFormatted,
    hasSufficientBalance,
    state,
    purchase,
    reset,
  } = useMembershipPurchase(selectedLock);

  const isSubmitting =
    state.status === "switching-chain" ||
    state.status === "approving" ||
    state.status === "purchasing";

  if (!MEMBERSHIP_PURCHASES_OPEN) {
    return (
      <div className="flex w-full flex-col gap-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-slate-900">Memberships Closed</h4>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-500 hover:text-slate-700"
          >
            Close
          </button>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {MEMBERSHIP_CLOSED_NOTICE}
        </div>
      </div>
    );
  }

  if (state.status === "success") {
    return (
      <div className="flex w-full flex-col gap-4 pt-2 text-left" role="status" aria-live="polite">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
          <p className="text-base font-semibold">{selectedLock.tier} Active</p>
          <p className="mt-1 text-sm text-emerald-800">
            Your pass is now active on {unlockChainLabel}. Your account is upgraded to the 10%
            member performance fee floor.
          </p>
          {state.txHash && (
            <a
              href={`https://basescan.org/tx/${state.txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-xs font-medium text-emerald-700 underline hover:text-emerald-900"
            >
              View transaction on Basescan
            </a>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            onPurchaseSuccess?.();
            onClose();
          }}
          className="w-full rounded-lg bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
        >
          Done
        </button>
      </div>
    );
  }

  const validateEmail = (value: string): string | null => {
    const trimmed = value.trim();
    if (!trimmed) {
      return "Enter an email address for membership access and receipts.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return "Enter a valid email address (for example, name@example.com).";
    }
    return null;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const validationError = validateEmail(email);
    if (validationError) {
      setEmailError(validationError);
      emailInputRef.current?.focus();
      return;
    }

    setEmailError(null);
    await purchase(email);
  };

  const formattedUsdcBalance = Number.isFinite(Number(usdcBalanceFormatted))
    ? Number(usdcBalanceFormatted).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "0.00";

  const formattedPrice = formatUsdAmount(priceFormatted);

  const submitLabel = (() => {
    switch (state.status) {
      case "switching-chain":
        return "Switching to Base…";
      case "approving":
        return "Approving USDC…";
      case "purchasing":
        return "Confirming Membership…";
      default:
        return `Pay $${formattedPrice} USDC`;
    }
  })();

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="mt-3 flex w-full flex-col gap-4 text-left text-slate-900"
    >
      {/* Wallet Base USDC balance */}
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase">Base USDC Balance</p>
          <p className="text-lg font-bold text-slate-900">
            {!buyerAddress
              ? authStatus === "logged-out"
                ? "Wallet not connected"
                : "Preparing wallet…"
              : isBalanceLoading || !hasLoadedBalance
                ? "Loading…"
                : `$${formattedUsdcBalance} USDC`}
          </p>
        </div>
        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
          {unlockChainLabel} Mainnet
        </span>
      </div>

      {/* Tier selector */}
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-1 text-xs font-semibold tracking-wide text-slate-600 uppercase">
          Choose Membership Tier (30 days, paid in USDC)
        </legend>

        {sortedLocks.map((lock) => {
          const pricing = TIER_PRICING[lock.tier];
          const isSelected = lock.tier === selectedTier;
          const isActive = Boolean(membershipLocks[lock.tier]?.hasValidKey);

          return (
            <label
              key={lock.address}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                isSelected
                  ? "border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <input
                type="radio"
                name="membershipTier"
                value={lock.tier}
                checked={isSelected}
                disabled={isSubmitting}
                onChange={() => {
                  setSelectedTier(lock.tier);
                  if (state.status === "error") reset();
                }}
                className="mt-1 h-4 w-4 shrink-0 accent-emerald-700"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{lock.tier}</span>
                  <span className="text-sm font-bold text-slate-900">
                    {pricing.price}{" "}
                    <span className="text-xs font-normal text-slate-500">/ {pricing.duration}</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-600">{pricing.features[0]}</span>
                  {isActive && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      Active — renews +30d
                    </span>
                  )}
                </div>
              </div>
            </label>
          );
        })}
      </fieldset>

      {/* Email input */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={emailFieldId} className="text-xs font-semibold text-slate-700">
          Email Address <span aria-hidden="true">*</span>
        </label>
        <input
          ref={emailInputRef}
          id={emailFieldId}
          name="email"
          type="email"
          required
          autoComplete="email"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          disabled={isSubmitting}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (emailError) setEmailError(null);
            if (state.status === "error") reset();
          }}
          onBlur={() => {
            if (email.length > 0) {
              setEmailError(validateEmail(email));
            }
          }}
          aria-invalid={emailError ? "true" : undefined}
          aria-describedby={emailError ? `${emailErrorId} ${emailHelpId}` : emailHelpId}
          placeholder="you@example.com"
          className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        />
        {emailError && (
          <p id={emailErrorId} role="alert" className="text-xs font-medium text-red-600">
            {emailError}
          </p>
        )}
        <p id={emailHelpId} className="text-xs text-slate-500">
          Used for membership access and purchase receipts across Creative Finance &amp; Creative
          TV.
        </p>
      </div>

      {/* Disconnected / initializing wallet notice */}
      {!buyerAddress && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
        >
          {authStatus === "logged-out"
            ? "Sign in or connect your wallet to pay with USDC on Base and activate your membership."
            : "Preparing your Base wallet. You will be able to complete checkout as soon as it is ready."}
        </div>
      )}

      {/* Insufficient balance warning */}
      {buyerAddress && hasLoadedBalance && !hasSufficientBalance && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
        >
          Your Base wallet has <strong>${formattedUsdcBalance} USDC</strong>, which is below the{" "}
          <strong>${formattedPrice} USDC</strong> required for {selectedLock.tier}. Deposit USDC on
          Base first, then complete checkout.
        </div>
      )}

      {/* Progress / error status */}
      {isSubmitting && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
        >
          <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-emerald-300 border-t-emerald-700" />
          <span>
            {state.status === "switching-chain" && "Switching wallet to Base Mainnet…"}
            {state.status === "approving" &&
              `Step 1 of 2: Approve $${formattedPrice} USDC spend on Base…`}
            {state.status === "purchasing" &&
              `Step 2 of 2: Purchasing ${selectedLock.tier} pass on Base…`}
          </span>
        </div>
      )}

      {state.status === "error" && state.error && (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          {state.error}
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="min-h-12 flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancel
        </button>
        {!buyerAddress && authStatus === "logged-out" ? (
          <button
            type="button"
            onClick={login}
            className="min-h-12 flex-1 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
          >
            Sign In to Continue
          </button>
        ) : (
          <button
            type="submit"
            disabled={isSubmitting || !buyerAddress}
            className="min-h-12 flex-1 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
          >
            {!buyerAddress ? "Connecting Wallet…" : submitLabel}
          </button>
        )}
      </div>
    </form>
  );
}
