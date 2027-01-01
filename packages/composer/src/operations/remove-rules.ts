import type { Operation } from '../configs.ts'
import { overrideRules } from './override-rules.ts'

export function removeRules(...ruleNames: string[]): Operation {
  return configs => {
    const removed = Object.fromEntries(ruleNames.map(name => [name, null]))
    return overrideRules(removed)(configs)
  }
}
