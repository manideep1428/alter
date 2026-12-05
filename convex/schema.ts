import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  waitlist: defineTable({
    name: v.string(),
    email: v.string(),
    country: v.string(),
    createdAt: v.number(),
    emailVerified: v.optional(v.boolean()),
    ipAddress: v.optional(v.string()),
    referralToken: v.optional(v.string()),
  })
    .index("by_email", ["email"])
    .index("by_referral_token", ["referralToken"]),

  waitlistOtps: defineTable({
    email: v.string(),
    codeHash: v.string(),
    name: v.string(),
    country: v.string(),
    ipAddress: v.string(),
    referralToken: v.optional(v.string()),
    expiresAt: v.number(),
    attempts: v.number(),
    consumedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_email", ["email"]),

  shares: defineTable({
    token: v.string(),
    ipAddress: v.string(),
    userAgent: v.optional(v.string()),
    origin: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_ip", ["ipAddress"]),

  shareVisits: defineTable({
    token: v.string(),
    ipAddress: v.string(),
    queryString: v.string(),
    referrer: v.optional(v.string()),
    userAgent: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_ip", ["ipAddress"]),
});
