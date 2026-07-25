import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "../index.js";
import { refreshTokens } from "../schema.js";

export async function createRefreshToken( refreshToken : typeof refreshTokens.$inferInsert ) {
  const [result] = await db.insert(refreshTokens).values(refreshToken).returning();
  return result;
}

export async function getUserFromRefreshToken(token: string) {
  const [result] = await db.select().from(refreshTokens)
    .where(
       and(
         eq(refreshTokens.token, token),
	 gt(refreshTokens.expiresAt, new Date()),
	 isNull(refreshTokens.revokedAt) 
       )
     );
  return result;     
}

export async function revokeRefreshToken(token: string) {
  await db.update(refreshTokens)
	.set({revokedAt: new Date(), updatedAt: new Date(), })
	.where(eq(refreshTokens.token, token));
}
