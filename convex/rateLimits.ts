import { RateLimiter, MINUTE, SECOND } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

export const rateLimiter = new RateLimiter(components.rateLimiter, {
  // General per-IP burst & sustained cap (10 req/sec, burst up to 15)
  apiByIp: { kind: "token bucket", rate: 10, period: SECOND, capacity: 15 },
  // Protect Resend quota from a single IP spamming OTP emails
  otpSendByIp: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 10 },
  // Prevent hammering the same email inbox while allowing reasonable retries
  otpSendByEmail: { kind: "token bucket", rate: 5, period: 5 * MINUTE, capacity: 5 },
  // Prevent brute-forcing 6-digit OTPs from an IP
  otpVerifyByIp: { kind: "token bucket", rate: 15, period: MINUTE, capacity: 15 },
  // Share link creation per IP
  shareCreateByIp: { kind: "token bucket", rate: 15, period: MINUTE, capacity: 15 },
  // Share visit tracking per IP
  shareTrackByIp: { kind: "token bucket", rate: 10, period: SECOND, capacity: 15 },
});
