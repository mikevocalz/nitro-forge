import { configDefaults } from "vitest/config";
import sourceCondition from "../../tooling/source-condition.mjs";

// The standalone QNX probe uses node:test; the package script runs it separately.
export default {
  ...sourceCondition,
  test: {
    ...sourceCondition.test,
    exclude: [...(sourceCondition.test?.exclude ?? configDefaults.exclude), "qnx/probe.test.mjs"],
  },
};
