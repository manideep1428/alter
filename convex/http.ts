import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { sendWaitlistOtpEmail } from "./email";
import { generateSixDigitOtp, hashOtp } from "./waitlist";

const http = httpRouter();

function getClientIp(req: Request): string {
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();

  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();

  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  return "unknown";
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") || "*";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

function jsonResponse(
  req: Request,
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(req),
      ...extraHeaders,
    },
  });
}

async function parseJsonObject(
  req: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function addOptionsRoute(path: string) {
  http.route({
    path,
    method: "OPTIONS",
    handler: httpAction(async (_ctx, req) => {
      return new Response(null, { status: 204, headers: corsHeaders(req) });
    }),
  });
}

addOptionsRoute("/api/waitlist/check-email");
addOptionsRoute("/api/waitlist/request-otp");
addOptionsRoute("/api/waitlist/verify-otp");
addOptionsRoute("/api/share/create");
addOptionsRoute("/api/share/track");

http.route({
  path: "/api/waitlist/check-email",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    try {
      const body = await parseJsonObject(req);
      if (!body) {
        return jsonResponse(req, { error: "Invalid JSON body." }, 400);
      }

      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!email) {
        return jsonResponse(req, { exists: false });
      }

      const ipAddress = getClientIp(req);
      const rateCheck = await ctx.runMutation(
        internal.waitlist.checkRateLimitOnly,
        { ipAddress },
      );

      if (!rateCheck.ok) {
        return jsonResponse(
          req,
          {
            error: "Too many requests from your IP. Please slow down.",
            retryAfterMs: rateCheck.retryAfterMs,
          },
          429,
          { "Retry-After": String(Math.ceil(rateCheck.retryAfterMs / 1000)) },
        );
      }

      const result = await ctx.runQuery(internal.waitlist.checkEmailExists, {
        email,
      });

      return jsonResponse(req, { exists: result.exists });
    } catch (err) {
      console.error("check-email error", err);
      return jsonResponse(
        req,
        { error: "Unable to check email right now." },
        500,
      );
    }
  }),
});

http.route({
  path: "/api/waitlist/request-otp",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    try {
      const body = await parseJsonObject(req);
      if (!body) {
        return jsonResponse(req, { error: "Invalid JSON body." }, 400);
      }

      const name = typeof body.name === "string" ? body.name : "";
      const email = typeof body.email === "string" ? body.email : "";
      const country = typeof body.country === "string" ? body.country : "";
      const referralToken =
        typeof body.referralToken === "string" ? body.referralToken : undefined;

      const ipAddress = getClientIp(req);
      const code = generateSixDigitOtp();
      const normalizedEmail = email.trim().toLowerCase();
      const codeHash = await hashOtp(normalizedEmail, code);

      const prepared = await ctx.runMutation(internal.waitlist.prepareOtp, {
        name,
        email: normalizedEmail,
        country,
        ipAddress,
        codeHash,
        referralToken,
      });

      if (prepared.kind === "rate_limited") {
        return jsonResponse(
          req,
          { error: prepared.message, retryAfterMs: prepared.retryAfterMs },
          429,
          { "Retry-After": String(Math.ceil(prepared.retryAfterMs / 1000)) },
        );
      }

      if (prepared.kind === "invalid") {
        return jsonResponse(req, { error: prepared.message }, 400);
      }

      if (prepared.kind === "already_joined") {
        return jsonResponse(req, {
          status: "already_joined",
          id: prepared.id,
        });
      }

      const sent = await sendWaitlistOtpEmail({
        to: normalizedEmail,
        name: name.trim(),
        code,
      });

      if (!sent.ok) {
        await ctx.runMutation(internal.waitlist.invalidatePendingOtp, {
          email: normalizedEmail,
        });
        return jsonResponse(req, { error: sent.error }, 502);
      }

      return jsonResponse(req, { status: "otp_sent" });
    } catch (err) {
      console.error("request-otp error", err);
      return jsonResponse(
        req,
        { error: "Could not send verification email. Please try again." },
        500,
      );
    }
  }),
});

http.route({
  path: "/api/waitlist/verify-otp",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    try {
      const body = await parseJsonObject(req);
      if (!body) {
        return jsonResponse(req, { error: "Invalid JSON body." }, 400);
      }

      const email = typeof body.email === "string" ? body.email : "";
      const code = typeof body.code === "string" ? body.code.trim() : "";

      if (!/^\d{6}$/.test(code)) {
        return jsonResponse(
          req,
          { error: "Please enter the 6-digit verification code." },
          400,
        );
      }

      const ipAddress = getClientIp(req);
      const normalizedEmail = email.trim().toLowerCase();
      const codeHash = await hashOtp(normalizedEmail, code);

      const result = await ctx.runMutation(internal.waitlist.verifyAndJoin, {
        email: normalizedEmail,
        codeHash,
        ipAddress,
      });

      if (result.kind === "rate_limited") {
        return jsonResponse(
          req,
          { error: result.message, retryAfterMs: result.retryAfterMs },
          429,
          { "Retry-After": String(Math.ceil(result.retryAfterMs / 1000)) },
        );
      }

      if (result.kind === "invalid") {
        return jsonResponse(req, { error: result.message }, 400);
      }

      return jsonResponse(req, {
        status: result.kind,
        id: result.id,
        name: result.name,
        country: result.country,
      });
    } catch (err) {
      console.error("verify-otp error", err);
      return jsonResponse(
        req,
        { error: "Could not verify code right now. Please try again." },
        500,
      );
    }
  }),
});

http.route({
  path: "/api/share/create",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    try {
      const ipAddress = getClientIp(req);
      const userAgent =
        req.headers.get("user-agent")?.slice(0, 300) || undefined;
      const origin = req.headers.get("origin") || undefined;

      const result = await ctx.runMutation(internal.shares.createShare, {
        ipAddress,
        userAgent,
        origin,
      });

      if (result.kind === "rate_limited") {
        return jsonResponse(
          req,
          { error: result.message, retryAfterMs: result.retryAfterMs },
          429,
          { "Retry-After": String(Math.ceil(result.retryAfterMs / 1000)) },
        );
      }

      return jsonResponse(req, {
        token: result.token,
        shareUrl: `https://myalter.dev/?ref=${result.token}`,
      });
    } catch (err) {
      console.error("share/create error", err);
      return jsonResponse(
        req,
        { error: "Could not create share link right now. Please try again." },
        500,
      );
    }
  }),
});

http.route({
  path: "/api/share/track",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    try {
      const body = await parseJsonObject(req);
      if (!body) {
        return jsonResponse(req, { error: "Invalid JSON body." }, 400);
      }

      const token = typeof body.token === "string" ? body.token : "";
      const queryString =
        typeof body.queryString === "string" ? body.queryString : "";
      const referrer =
        typeof body.referrer === "string" ? body.referrer : undefined;

      const ipAddress = getClientIp(req);
      const userAgent =
        req.headers.get("user-agent")?.slice(0, 300) || undefined;

      const result = await ctx.runMutation(internal.shares.trackVisit, {
        token,
        ipAddress,
        queryString,
        referrer,
        userAgent,
      });

      if (result.kind === "rate_limited") {
        return jsonResponse(
          req,
          { error: "Rate limit exceeded.", retryAfterMs: result.retryAfterMs },
          429,
          { "Retry-After": String(Math.ceil(result.retryAfterMs / 1000)) },
        );
      }

      return jsonResponse(req, { recorded: result.recorded });
    } catch (err) {
      console.error("share/track error", err);
      return jsonResponse(
        req,
        { error: "Could not track referral right now." },
        500,
      );
    }
  }),
});

export default http;
