import type { DummyRuleMap } from 'oxlint'

import { mapRules, normalizeRuleName } from '../configs.ts'
import type { Operation } from '../configs.ts'

// Only updates rules a config already has, so it doesn't turn rules on in configs that never mentioned them.
export function overrideRules(rules: DummyRuleMap): Operation {
  const updates = new Map(
    Object.entries(rules).map(([name, entry]) => [normalizeRuleName(name), entry])
  )
  return configs =>
    mapRules(configs, current =>
      Object.fromEntries(
        Object.entries(current).map(([name, entry]) => [
          name,
          updates.get(normalizeRuleName(name)) ?? entry
        ])
      )
    )
}
