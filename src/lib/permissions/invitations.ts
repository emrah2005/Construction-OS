import crypto from "node:crypto";

export function generateInviteToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashInviteToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
}

export function isInvitationValid(inv: {
  expires_at: string;
  used_at: string | null;
  revoked_at?: string | null;
}, now: Date = new Date()): { valid: boolean; reason?: string } {
  if (inv.used_at) {
    return { valid: false, reason: "INVITATION_USED" };
  }
  if (inv.revoked_at) {
    return { valid: false, reason: "INVITATION_REVOKED" };
  }
  if (new Date(inv.expires_at).getTime() <= now.getTime()) {
    return { valid: false, reason: "INVITATION_EXPIRED" };
  }
  return { valid: true };
}
