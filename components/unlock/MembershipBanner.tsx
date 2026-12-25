"use client";

import { useState } from "react";
import { useMembership } from "@/context/MembershipContext";
import { MEMBERSHIP_CLOSED_NOTICE, MEMBERSHIP_PURCHASES_OPEN } from "@/lib/config/memberships";
import { MembershipCheckout } from "./MembershipCheckout";
import { Modal } from "@/components/common/Modal";

/**
 * Persistent dashboard banner for non-members.
 * Soft nudge to upgrade — appears after the onboarding modal is dismissed.
 */
export function MembershipBanner() {
  const { tier, isLoading, refresh } = useMembership();
  const [showCheckout, setShowCheckout] = useState(false);

  // Don't show for members or while loading unless the checkout modal is currently open
  if (!showCheckout && (isLoading || tier !== null)) return null;

  return (
    <>
      {!isLoading && tier === null && (
        <div className="mx-auto mb-4 flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-amber-800">
              You&apos;re on the standard <strong>20% fee</strong> tier.
            </span>
            {MEMBERSHIP_PURCHASES_OPEN ? (
              <button
                type="button"
                onClick={() => setShowCheckout(true)}
                className="text-sm font-semibold text-emerald-700 underline hover:text-emerald-800"
              >
                Upgrade to save 50% on fees
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title={MEMBERSHIP_CLOSED_NOTICE}
                  className="cursor-not-allowed rounded-md border border-amber-300 bg-amber-100/70 px-2.5 py-0.5 text-xs font-semibold text-amber-700 opacity-75"
                >
                  Memberships closed
                </button>
                <span className="text-xs text-amber-700">{MEMBERSHIP_CLOSED_NOTICE}</span>
              </>
            )}
          </div>
        </div>
      )}

      {MEMBERSHIP_PURCHASES_OPEN && showCheckout && (
        <Modal
          open={showCheckout}
          onClose={() => setShowCheckout(false)}
          showCloseButton
          title="Get Membership"
          className="max-w-lg bg-white text-slate-900"
        >
          <MembershipCheckout
            onClose={() => setShowCheckout(false)}
            onPurchaseSuccess={() => {
              void refresh();
            }}
          />
        </Modal>
      )}
    </>
  );
}
