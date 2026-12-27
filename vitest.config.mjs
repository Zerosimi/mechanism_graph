// Vitest runs only the tests in tests/. verification/ holds evidence for human review, not tests.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/**/*.test.{ts,mjs}'] },
});
