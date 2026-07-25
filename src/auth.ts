import jwt, { JwtPayload } from "jsonwebtoken";
import argon2 from "argon2"; 
import { Request } from "express";
import crypto from "crypto";


type Payload = Pick<JwtPayload, "iss" | "sub" | "iat" | "exp">;

export function getBearerToken(req: Request): string {
  const authHeader = req.get("Authorization");

  if (!authHeader) {
    throw new Error("No authorization header");
  }

  const [prefix, token] = authHeader.split(" ");

  if (prefix !== "Bearer" || !token) {
    throw new Error("Invalid authorization header");
  }

  return token.trim();
}


export async function hashPassword(password: string):Promise<string> {
  return await argon2.hash(password);
}

export async function checkPasswordHash(password: string, hash: string) : Promise<boolean> {
   return await argon2.verify(hash, password);
}

export function makeJWT(userID: string, expiresIn: number, secret: string): string {
  const issuedAt = Math.floor(Date.now() / 1000);

  const payload: Payload = {
    iss: "chirpy",
    sub: userID,
    iat: issuedAt,
    exp: issuedAt + expiresIn,
  };

  return jwt.sign(payload, secret);

}


export function validateJWT(tokenString: string, secret: string): string {
  let decoded: JwtPayload;

  try {
    decoded = jwt.verify(tokenString, secret) as JwtPayload;
  } catch {
    throw new Error("Invalid token");
  }

  if (!decoded.sub) {
    throw new Error("No user ID");
  }

  return decoded.sub;
}

export function makeRefreshToken():string {
  return crypto.randomBytes(32).toString("hex");
}


export function getAPIKey(req: Request): string {
  const auth = req.get("Authorization");

  if (!auth) {
    throw new Error("missing authorization header");
  }

  const parts = auth.split(" ");

  if (parts.length !== 2) {
    throw new Error("malformed authorization header");
  }

  if (parts[0] !== "ApiKey") {
    throw new Error("malformed authorization header");
  }

  return parts[1];
}
