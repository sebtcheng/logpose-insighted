import { describe, expect, it } from "vitest";
import { isLocalDatabase } from "./isLocalDatabase";

describe("isLocalDatabase", () => {
  it.each(["localhost", "127.0.0.1", "[::1]"])("accepts %s", (host) => {
    expect(isLocalDatabase(`postgres://u:p@${host}:5432/db`)).toBe(true);
  });

  it.each([
    "postgres://u:p@db.example.com:5432/db",
    "postgres://u:p@localhost.example.com:5432/db",
    "postgres://u:p@localhost:5432/db?host=db.example.com",
  ])("rejects %s", (connectionString) => {
    expect(isLocalDatabase(connectionString)).toBe(false);
  });
});
