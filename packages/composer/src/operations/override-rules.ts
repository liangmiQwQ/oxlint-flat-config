import type { DummyRuleMap } from 'oxlint'

import { mapRules } from '../configs.ts'
import type { Operation } from '../configs.ts'

// Only removeRules uses null. An explicit undefined is still a rule override.
type RuleUpdates = Record<string, DummyRuleMap[string] | null>

export function overrideRules(rules: RuleUpdates): Operation {
  return configs =>
    mapRules(configs, current =>
      Object.fromEntries(
        Object.entries(current).flatMap(([name, entry]) => {
          const value = Object.hasOwn(rules, name) ? rules[name] : entry
          return value === null ? [] : [[name, value]]
        })
      )
    )
}
