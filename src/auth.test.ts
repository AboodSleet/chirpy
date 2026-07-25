import { describe, it, expect } from "vitest";
import { makeJWT, validateJWT } from "./auth.js";

describe("JWT", () => {

  const secret = "mysecret";
  const userID = "12345";

  it("creates and validates token", () => {

    const token = makeJWT(userID, 60, secret);

    const result = validateJWT(token, secret);

    expect(result).toBe(userID);

  });

  it("fails with wrong secret", () => {

  const token = makeJWT(userID, 60, secret);

  expect(() => {
    validateJWT(token, "wrong-secret");
  }).toThrow();

  });

  it("fails when expired", () => {

  const token = makeJWT(userID, -10, secret);

  expect(() => {
    validateJWT(token, secret);
  }).toThrow();

});
});
 
