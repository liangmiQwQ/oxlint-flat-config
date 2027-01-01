import type { OxlintConfig, OxlintOverride } from 'oxlint'

import type { ExpandedConfigItem } from './extends.ts'
import { isGlobalIgnores } from './global-ignores.ts'
import { toIgnorePatterns, toOverridePaths } from './paths.ts'
import type { ConfigFields, GlobalIgnoresItem } from './types.ts'

type ConfigItem = Exclude<ExpandedConfigItem, GlobalIgnoresItem>
type RootFields = Pick<OxlintConfig, 'settings' | 'options'>
type OverrideFields = Omit<OxlintOverride, 'files' | 'excludeFiles'>
export type Plugins = NonNullable<OxlintConfig['plugins']>

// Oxlint only reads these fields in the root config, not in `overrides`.
const ROOT_ONLY_KEYS = new Set(['settings', 'options'])

const CONFIG_KEYS = new Set<string>([
  'name',
  'files',
  'ignores',
  'basePath',
  'extends',
  'settings',
  'options',
  'jsPlugins',
  'rules',
  'env',
  'globals'
] satisfies (keyof ConfigFields)[])

/** Builds an Oxlint config from flat config items, following their order. */
export function buildOxlintConfig(items: ExpandedConfigItem[], plugins: Plugins): OxlintConfig {
  // To clear Oxlint's default rules
  let config: OxlintConfig = { categories: { correctness: 'off' } }

  for (const item of items) {
    config = addItem(config, item)
  }

  // Oxlint only runs an override's rules when their plugin is enabled in the root or the same override, and some `import` rules need it in the root.
  // Every plugin is enabled, because Oxlint resolves an unprefixed rule name to a plugin before checking which plugins are enabled. A plugin without enabled rules does almost nothing.
  return { ...config, plugins: [...plugins] }
}

function addItem(config: OxlintConfig, item: ExpandedConfigItem): OxlintConfig {
  if (isGlobalIgnores(item)) {
    return {
      ...config,
      ignorePatterns: [...(config.ignorePatterns ?? []), ...toIgnorePatterns(item)]
    }
  }

  assertValidItem(item)
  return addOverrides(mergeIntoRoot(config, item), item)
}

// Same as ESLint, mistakes that would silently drop rules throw instead.
function assertValidItem(item: ConfigItem): void {
  const name = item.name ?? 'unnamed config'

  // Oxlint applies `categories` before every rule, which would break the array order, so `category()` expands them into rules instead.
  if ('categories' in item) {
    throw new TypeError(`'categories' is not allowed in "${name}", use category() instead.`)
  }

  // `plugins` is ignored instead, because every built-in plugin is already enabled.
  const unknownKey = Object.keys(item).find(key => key !== 'plugins' && !CONFIG_KEYS.has(key))
  if (unknownKey) {
    throw new TypeError(`Unknown field '${unknownKey}' in "${name}".`)
  }

  if (item.files?.length === 0) {
    throw new TypeError(`'files' in "${name}" must contain at least one pattern.`)
  }
}

function mergeIntoRoot(config: OxlintConfig, item: ConfigItem): OxlintConfig {
  const { settings, options } = toRootFields(item)
  return withoutUndefined({
    ...config,
    settings: mergeDeep(config.settings, settings),
    options: mergeDeep(config.options, options)
  })
}

// Oxlint applies every override after the root config, so other fields go into `overrides` to keep the item order.
function addOverrides(config: OxlintConfig, item: ConfigItem): OxlintConfig {
  const fields = toOverrideFields(item)
  if (Object.keys(fields).length === 0) {
    return config
  }

  // oxlint-disable-next-line oxc/no-map-spread -- An item usually makes one override, and each override needs its own object.
  const overrides = toOverridePaths(item).map(paths => ({ ...paths, ...fields }))
  return { ...config, overrides: [...(config.overrides ?? []), ...overrides] }
}

function toRootFields(item: ConfigItem): RootFields {
  const isScoped = [item.files, item.basePath, item.ignores].some(field => field !== undefined)
  if (!isScoped) {
    const { settings, options } = item
    return { settings, options }
  }

  const rootOnlyKey = Object.keys(item).find(key => ROOT_ONLY_KEYS.has(key))
  if (rootOnlyKey) {
    throw new TypeError(
      `'${rootOnlyKey}' is not allowed in "${item.name ?? 'unnamed config'}" with 'files', 'basePath' or 'ignores', Oxlint only reads it in the root config.`
    )
  }
  return {}
}

function toOverrideFields(item: ConfigItem): OverrideFields {
  const { jsPlugins, rules, env, globals } = item
  return withoutUndefined({ jsPlugins, rules, env, globals })
}

// Like ESLint's `settings`, an undefined value preserves the earlier value and arrays replace earlier arrays.
function mergeDeep<T>(base: T, next: T): T {
  if (next === undefined) {
    return base
  }
  if (!isRecord(base) || !isRecord(next)) {
    return next
  }

  const merged: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(next)) {
    merged[key] = mergeDeep(base[key], value)
  }
  return merged as T
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function withoutUndefined<T extends object>(object: T): T {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined)) as T
}
