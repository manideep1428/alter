import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { rateLimiter } from "./rateLimits";

function generateRandomToken(length = 10): string {
  const alphabet =
    "abcdefghjkmnpqrstuvwxyz23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export const createShare = internalMutation({
  args: {
    ipAddress: v.string(),
    userAgent: v.optional(v.string()),
    origin: v.optional(v.string()),
  },
  returns: v.union(
    v.object({
      kind: v.literal("rate_limited"),
      retryAfterMs: v.number(),
      message: v.string(),
    }),
    v.object({
      kind: v.literal("ok"),
      token: v.string(),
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
        message: "Too many requests. Please slow down.",
      };
    }

    const shareLimit = await rateLimiter.limit(ctx, "shareCreateByIp", {
      key: args.ipAddress,
    });
    if (!shareLimit.ok) {
      return {
        kind: "rate_limited" as const,
        retryAfterMs: shareLimit.retryAfter,
        message: "Too many share links created. Please wait a moment.",
      };
    }

    // Reuse recent token for same IP if already generated, or issue a fresh random token
    const existingForIp = await ctx.db
      .query("shares")
      .withIndex("by_ip", (q) => q.eq("ipAddress", args.ipAddress))
      .order("desc")
      .take(1);

    if (existingForIp[0]) {
      return { kind: "ok" as const, token: existingForIp[0].token };
    }

    let token = generateRandomToken(10);
    const collision = await ctx.db
      .query("shares")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (collision) {
      token = generateRandomToken(12);
    }

    await ctx.db.insert("shares", {
      token,
      ipAddress: args.ipAddress,
      userAgent: args.userAgent,
      origin: args.origin,
      createdAt: Date.now(),
    });

    return { kind: "ok" as const, token };
  },
});

export const trackVisit = internalMutation({
  args: {
    token: v.string(),
    ipAddress: v.string(),
    queryString: v.string(),
    referrer: v.optional(v.string()),
    userAgent: v.optional(v.string()),
  },
  returns: v.union(
    v.object({
      kind: v.literal("rate_limited"),
      retryAfterMs: v.number(),
    }),
    v.object({
      kind: v.literal("ok"),
      recorded: v.boolean(),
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
      };
    }

    const trackLimit = await rateLimiter.limit(ctx, "shareTrackByIp", {
      key: args.ipAddress,
    });
    if (!trackLimit.ok) {
      return {
        kind: "rate_limited" as const,
        retryAfterMs: trackLimit.retryAfter,
      };
    }

    const token = args.token.trim().slice(0, 64);
    const queryString = args.queryString.trim().slice(0, 500);
    if (!token && !queryString) {
      return { kind: "ok" as const, recorded: false };
    }

    await ctx.db.insert("shareVisits", {
      token,
      ipAddress: args.ipAddress,
      queryString,
      referrer: args.referrer?.trim().slice(0, 500) || undefined,
      userAgent: args.userAgent?.trim().slice(0, 300) || undefined,
      createdAt: Date.now(),
    });

    return { kind: "ok" as const, recorded: true };
  },
});
