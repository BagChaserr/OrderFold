import { mergeConfig } from "vitest/config";
import base from "./vitest.config";

const config = mergeConfig(base, {});
config.test = {
  ...config.test,
  include: ["tests/db/**/*.test.ts"],
  testTimeout: 20_000,
  fileParallelism: false,
};
export default config;
