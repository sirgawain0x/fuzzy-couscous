import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const hook = readFileSync(new URL("../hooks/useMembershipPurchase.ts", import.meta.url), "utf8");
const checkout = readFileSync(
  new URL("../components/unlock/MembershipCheckout.tsx", import.meta.url),
  "utf8"
);

test("checkout does not collect or pass an email to purchase", () => {
  assert.doesNotMatch(checkout, /name="email"|type="email"|user\?\.email|name@example/);
  assert.match(checkout, /await purchase\(\)/);
  assert.match(hook, /async \(\): Promise<boolean>/);
  assert.doesNotMatch(hook, /encodeAbiParameters|encodedEmail|trimmedEmail/);
});

test("purchase sends only price, recipient, referrer, manager, and empty hook data", () => {
  const match = hook.match(/functionName: "purchase",\s*args: (\[[\s\S]*?\]),\s*chainId:/);
  assert.ok(match, "purchase argument tuple must be present");
  const buyerAddress = "0x1111111111111111111111111111111111111111";
  const MEMBERSHIP_REFERRER_ADDRESS = "0x2222222222222222222222222222222222222222";
  for (const latestKeyPrice of [10_000_000n, 100_000_000n, 1_000_000_000n]) {
    const args = runInNewContext(match[1], {
      latestKeyPrice,
      buyerAddress,
      MEMBERSHIP_REFERRER_ADDRESS,
      email: "synthetic@example.invalid",
    });
    assert.deepEqual(
      Array.from(args, (entry) => Array.from(entry)),
      [[latestKeyPrice], [buyerAddress], [MEMBERSHIP_REFERRER_ADDRESS], [buyerAddress], ["0x"]]
    );
  }
});
