import { internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { rateLimiter } from "./rateLimits";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

export const checkEmailExists = internalQuery({
  args: {
    email: v.string(),
  },
  returns: v.object({
    exists: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      return { exists: false };
    }
    const existing = await ctx.db
      .query("waitlist")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
    return { exists: Boolean(existing) };
  },
});

export const checkRateLimitOnly = internalMutation({
  args: {
    ipAddress: v.string(),
  },
  returns: v.union(
    v.object({ ok: v.literal(true) }),
    v.object({
      ok: v.literal(false),
      retryAfterMs: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const burstLimit = await rateLimiter.limit(ctx, "apiByIp", {
      key: args.ipAddress,
    });
    if (!burstLimit.ok) {
      return { ok: false as const, retryAfterMs: burstLimit.retryAfter };
    }
    return { ok: true as const };
  },
});

export const invalidatePendingOtp = internalMutation({
  args: {
    email: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const pending = await ctx.db
      .query("waitlistOtps")
      .withIndex("by_email", (q) => q.eq("email", email))
      .order("desc")
      .take(5);
    const now = Date.now();
    for (const row of pending) {
      if (row.consumedAt === undefined) {
        await ctx.db.patch("waitlistOtps", row._id, { consumedAt: now });
      }
    }
    return null;
  },
});

export async function hashOtp(email: string, code: string): Promise<string> {
  const data = new TextEncoder().encode(`${email.toLowerCase()}:${code}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateSixDigitOtp(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(6, "0");
}

export const prepareOtp = internalMutation({
  args: {
    name: v.string(),
    email: v.string(),
    country: v.string(),
    ipAddress: v.string(),
    codeHash: v.string(),
    referralToken: v.optional(v.string()),
  },
  returns: v.union(
    v.object({
      kind: v.literal("rate_limited"),
      retryAfterMs: v.number(),
      message: v.string(),
    }),
    v.object({
      kind: v.literal("invalid"),
      message: v.string(),
    }),
    v.object({
      kind: v.literal("already_joined"),
      id: v.id("waitlist"),
    }),
    v.object({
      kind: v.literal("ready"),
    }),
  ),
  handler: async (ctx, args) => {
    const burstLimit = await rateLimiter.limit(ctx, "apiByIp", {
      key: args.ipAddress,
    });
    if (!burstLimit.ok) {
      return {
        kind: "rate_limited" as const,
        retryAfterMs: burstLimit.retryAfter,
        message: "Too many requests from your IP. Please slow down.",
      };
    }

    const name = args.name.trim();
    const email = args.email.trim().toLowerCase();
    const country = args.country.trim();

    if (!name || name.length > 120) {
      return { kind: "invalid" as const, message: "Please enter a valid name." };
    }
    if (!EMAIL_REGEX.test(email) || email.length > 254) {
      return {
        kind: "invalid" as const,
        message: "Please enter a valid email address.",
      };
    }
    if (!country || country.length > 100) {
      return {
        kind: "invalid" as const,
        message: "Please select your country.",
      };
    }

    const existing = await ctx.db
      .query("waitlist")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    if (existing) {
      return { kind: "already_joined" as const, id: existing._id };
    }

    const ipLimit = await rateLimiter.limit(ctx, "otpSendByIp", {
      key: args.ipAddress,
    });
    if (!ipLimit.ok) {
      return {
        kind: "rate_limited" as const,
        retryAfterMs: ipLimit.retryAfter,
        message: "Too many verification codes requested. Please wait a minute.",
      };
    }

    const emailLimit = await rateLimiter.limit(ctx, "otpSendByEmail", {
      key: email,
    });
    if (!emailLimit.ok) {
      return {
        kind: "rate_limited" as const,
        retryAfterMs: emailLimit.retryAfter,
        message: "Too many codes sent to this email. Please wait a few minutes.",
      };
    }

    // Mark any prior unconsumed OTPs for this email as consumed
    const oldOtps = await ctx.db
      .query("waitlistOtps")
      .withIndex("by_email", (q) => q.eq("email", email))
      .order("desc")
      .take(10);

    const now = Date.now();
    for (const old of oldOtps) {
      if (old.consumedAt === undefined) {
        await ctx.db.patch("waitlistOtps", old._id, { consumedAt: now });
      }
    }

    await ctx.db.insert("waitlistOtps", {
      email,
      codeHash: args.codeHash,
      name,
      country,
      ipAddress: args.ipAddress,
      referralToken: args.referralToken?.trim() || undefined,
      expiresAt: now + OTP_TTL_MS,
      attempts: 0,
      createdAt: now,
    });

    return { kind: "ready" as const };
  },
});

export const verifyAndJoin = internalMutation({
  args: {
    email: v.string(),
    codeHash: v.string(),
    ipAddress: v.string(),
  },
  returns: v.union(
    v.object({
      kind: v.literal("rate_limited"),
      retryAfterMs: v.number(),
      message: v.string(),
    }),
    v.object({
      kind: v.literal("invalid"),
      message: v.string(),
    }),
    v.object({
      kind: v.literal("joined"),
      id: v.id("waitlist"),
      name: v.string(),
      country: v.string(),
    }),
    v.object({
      kind: v.literal("already_joined"),
      id: v.id("waitlist"),
      name: v.string(),
      country: v.string(),
    }),
  ),
  handler: async (ctx, args) => {
    const burstLimit = await rateLimiter.limit(ctx, "apiByIp", {
      key: args.ipAddress,
    });
    if (!burstLimit.ok) {
      return {
        kind: "rate_limited" as const,
        retryAfterMs: burstLimit.retryAfter,
        message: "Too many requests from your IP. Please slow down.",
      };
    }

    const verifyLimit = await rateLimiter.limit(ctx, "otpVerifyByIp", {
      key: args.ipAddress,
    });
    if (!verifyLimit.ok) {
      return {
        kind: "rate_limited" as const,
        retryAfterMs: verifyLimit.retryAfter,
        message: "Too many verification attempts. Please wait a minute.",
      };
    }

    const email = args.email.trim().toLowerCase();
    const existing = await ctx.db
      .query("waitlist")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    if (existing) {
      return {
        kind: "already_joined" as const,
        id: existing._id,
        name: existing.name,
        country: existing.country,
      };
    }

    const candidates = await ctx.db
      .query("waitlistOtps")
      .withIndex("by_email", (q) => q.eq("email", email))
      .order("desc")
      .take(1);

    const otpDoc = candidates[0];
    const now = Date.now();

    if (!otpDoc || otpDoc.consumedAt !== undefined) {
      return {
        kind: "invalid" as const,
        message: "Verification code not found. Please request a new code.",
      };
    }

    if (now > otpDoc.expiresAt) {
      await ctx.db.patch("waitlistOtps", otpDoc._id, { consumedAt: now });
      return {
        kind: "invalid" as const,
        message: "This code has expired. Please request a new code.",
      };
    }

    if (otpDoc.attempts >= MAX_OTP_ATTEMPTS) {
      await ctx.db.patch("waitlistOtps", otpDoc._id, { consumedAt: now });
      return {
        kind: "invalid" as const,
        message: "Too many incorrect codes. Please request a new code.",
      };
    }

    if (otpDoc.codeHash !== args.codeHash) {
      await ctx.db.patch("waitlistOtps", otpDoc._id, {
        attempts: otpDoc.attempts + 1,
      });
      return {
        kind: "invalid" as const,
        message: "Incorrect verification code. Please check and try again.",
      };
    }

    await ctx.db.patch("waitlistOtps", otpDoc._id, { consumedAt: now });

    const id = await ctx.db.insert("waitlist", {
      name: otpDoc.name,
      email,
      country: otpDoc.country,
      createdAt: now,
      emailVerified: true,
      ipAddress: args.ipAddress,
      referralToken: otpDoc.referralToken,
    });

    return {
      kind: "joined" as const,
      id,
      name: otpDoc.name,
      country: otpDoc.country,
    };
  },
});
