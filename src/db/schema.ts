import { pgTable, uuid, varchar, timestamp, boolean } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const users = pgTable("users", {
  id        : uuid("id").primaryKey().defaultRandom(),
  createdAt : timestamp("created_at").defaultNow().notNull(),
  updatedAt : timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
  email     : varchar("email" , {length: 256 }).unique().notNull(),
  hashedPassword : varchar("hashed_password", { length: 256}).notNull().default("unset"),
  isChirpyRed  :boolean("is_chirpy_red").notNull().default(false),
 });

 export type NewUser = typeof users.$inferInsert;

export const chirps = pgTable("chirps", {
  id        : uuid("id").primaryKey().defaultRandom(),
  createdAt : timestamp("created_at").defaultNow().notNull(),
  updatedAt : timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
  body      : varchar("body", {length : 140}).notNull(),
  userId    : uuid("user_id").notNull().references(() => users.id , { onDelete: "cascade"})
});

export type NewChirp = typeof chirps.$inferInsert;

export const refreshTokens = pgTable("refresh_tokens" , {
  token     : varchar("token", {length: 256}).primaryKey(),
  createdAt : timestamp("created_at").defaultNow().notNull(),
  updatedAt : timestamp("updated_at").defaultNow().$onUpdate(() => new Date()).notNull(),
  userId    : uuid("user_id").notNull().references(() => users.id, {onDelete: "cascade"} ),
  expiresAt : timestamp("expires_at").notNull(),
  revokedAt : timestamp("revoked_at")
});

export type NewRefreshTokens = typeof refreshTokens.$inferInsert;
