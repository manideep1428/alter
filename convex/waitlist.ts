import { mutation } from "./_generated/server";
import { ConvexError, v } from "convex/values";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const join = mutation({
  args: {
    name: v.string(),
    email: v.string(),
    country: v.string(),
  },
  returns: v.object({
    status: v.union(v.literal("joined"), v.literal("already_joined")),
    id: v.id("waitlist"),
  }),
  handler: async (ctx, args) => {
    const name = args.name.trim();
    const email = args.email.trim().toLowerCase();
    const country = args.country.trim();

    if (!name || name.length > 120) {
      throw new ConvexError("Please enter a valid name.");
    }
    if (!EMAIL_REGEX.test(email) || email.length > 254) {
      throw new ConvexError("Please enter a valid email address.");
    }
    if (!country || country.length > 100) {
      throw new ConvexError("Please select your country.");
    }

    const existing = await ctx.db
      .query("waitlist")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    if (existing) {
      return { status: "already_joined" as const, id: existing._id };
    }

    const id = await ctx.db.insert("waitlist", {
      name,
      email,
      country,
      createdAt: Date.now(),
    });

    return { status: "joined" as const, id };
  },
});
