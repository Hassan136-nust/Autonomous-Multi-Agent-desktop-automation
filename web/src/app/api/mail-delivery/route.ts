import { createHash } from "node:crypto";
import nodemailer from "nodemailer";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const origin = process.env.ORBII_BACKEND_ORIGIN;
  const ticket = request.headers.get("X-Approval");
  if (!origin?.startsWith("https://") || !ticket || !/^[\w-]{43}$/.test(ticket)) {
    return new Response(null, { status: 403 });
  }
  const body = await request.text();
  if (body.length > 1_000_000) return new Response(null, { status: 413 });
  // Render authorizes this exact envelope once. Never accept a client-specified SMTP server.
  const digest = createHash("sha256").update(body).digest("hex");
  const claim = await fetch(new URL("/api/v1/email-triage/delivery-claim", origin), {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ticket, digest }),
  });
  if (claim.status !== 204) return new Response(null, { status: 403 });
  const { username, password, to, raw } = JSON.parse(body);
  const mail = nodemailer.createTransport({
    host: "smtp.gmail.com", port: 465, secure: true,
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
    auth: { user: username, pass: password },
    disableFileAccess: true, disableUrlAccess: true,
  });
  try {
    const result = await mail.sendMail({
      envelope: { from: username, to: [to] }, raw: Buffer.from(raw, "base64"),
    });
    return Response.json({ sent: result.accepted.length === 1 });
  } catch (error) {
    const denied = (error as { code?: string }).code === "EAUTH";
    return new Response(null, { status: denied ? 422 : 502 });
  } finally {
    mail.close();
  }
}
