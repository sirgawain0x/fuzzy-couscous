import { NextResponse } from "next/server";
import { buildAdFreeSetCookieHeader, hasActiveCreativePass } from "@/lib/adFree";
import { getVerifiedPrivyUserWallets } from "@/lib/privyAuth";

export const dynamic = "force-dynamic";

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}

export async function POST(request: Request) {
  const token = extractBearerToken(request);
  if (!token) {
    return NextResponse.json(
      { error: "Missing authorization token" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  let walletAddresses: string[];
  try {
    ({ walletAddresses } = await getVerifiedPrivyUserWallets(token));
  } catch {
    return NextResponse.json(
      { error: "Invalid authorization token" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const result = await hasActiveCreativePass(walletAddresses);
  return NextResponse.json(result, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
      "Set-Cookie": buildAdFreeSetCookieHeader(request, result.adFree),
    },
  });
}

export async function DELETE(request: Request) {
  return NextResponse.json(
    { adFree: false, tier: null },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": buildAdFreeSetCookieHeader(request, false),
      },
    }
  );
}
