import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

type BlynkValue = string | number | boolean | null | undefined | Array<string | number>;

function numeric(value: BlynkValue): number | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (candidate === null || candidate === undefined || candidate === "") return null;
  const parsed = typeof candidate === "boolean" ? (candidate ? 1 : 0) : Number(candidate);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function GET() {
  const token = process.env.BLYNK_AUTH_TOKEN;
  const server = (process.env.BLYNK_SERVER || "blynk.cloud").replace(/^https?:\/\//, "").replace(/\/$/, "");

  if (!token || token.includes("PASTE_")) {
    return NextResponse.json(
      { ok: false, error: "Token Blynk belum diatur. Tambahkan BLYNK_AUTH_TOKEN pada Environment Variables Vercel." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const url = new URL(`https://${server}/external/api/getAll`);
    url.searchParams.set("token", token);

    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
      headers: { Accept: "application/json" },
    });

    const body = await response.json().catch(() => null) as Record<string, BlynkValue> | null;
    if (!response.ok || !body || typeof body !== "object" || "error" in body) {
      const blynkMessage = body && typeof body.error === "object" && body.error && "message" in body.error
        ? String((body.error as { message?: unknown }).message || "Blynk API error")
        : `Blynk API merespons HTTP ${response.status}`;
      return NextResponse.json(
        { ok: false, error: blynkMessage },
        { status: response.status >= 500 ? 502 : 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    const data = {
      distanceCm: numeric(body.v0),
      flowLpm: numeric(body.v1),
      totalLiters: numeric(body.v2),
      hcsr04Status: numeric(body.v3),
      flowPulseEver: numeric(body.v4),
      receivedAt: new Date().toISOString(),
    };

    return NextResponse.json(
      { ok: true, data },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "Permintaan ke Blynk melewati batas waktu. Periksa koneksi perangkat dan server Blynk."
      : "Tidak dapat mengambil data dari Blynk. Periksa token, server, dan koneksi internet.";
    return NextResponse.json(
      { ok: false, error: message },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
