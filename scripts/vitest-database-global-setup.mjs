import { assertTestDatabase } from "./test-database-guard.mjs";

export default function setup() {
  assertTestDatabase();
}
