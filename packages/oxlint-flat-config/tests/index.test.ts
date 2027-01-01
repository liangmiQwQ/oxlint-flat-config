import { expect, it } from 'vite-plus/test'

import { defineConfig } from '../src/index.ts'

it('disables Oxlint default correctness rules when no config is given', () => {
  expect(defineConfig()).toEqual({ categories: { correctness: 'off' }, plugins: expect.any(Array) })
})

it('keeps a later unscoped rule after an earlier scoped one', () => {
  expect(
    defineConfig(
      { files: ['src/**'], rules: { 'no-console': 'error' } },
      { rules: { 'no-console': 'off' } }
    )
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    overrides: [
      { files: ['src/**'], excludeFiles: [], rules: { 'no-console': 'error' } },
      { files: ['**/*'], excludeFiles: [], rules: { 'no-console': 'off' } }
    ]
  })
})

it('flattens nested config arrays in order and skips falsy values', () => {
  const config = defineConfig(
    [{ files: ['a/**'], rules: { 'no-console': 'error' } }, [false, null]],
    undefined,
    [[{ files: ['b/**'], rules: { 'no-console': 'off' } }]]
  )

  expect(config.overrides).toEqual([
    { files: ['a/**'], excludeFiles: [], rules: { 'no-console': 'error' } },
    { files: ['b/**'], excludeFiles: [], rules: { 'no-console': 'off' } }
  ])
})

it('merges root-only fields of unscoped configs, a later one winning key by key', () => {
  expect(
    defineConfig(
      {
        settings: { react: { version: '18' } }
      },
      { settings: { react: { version: '19' } }, options: { typeAware: true } }
    )
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    settings: { react: { version: '19' } },
    options: { typeAware: true }
  })
})

it('merges nested `settings` and replaces arrays in them', () => {
  const config = defineConfig(
    { settings: { react: { version: '18', linkComponents: ['Link'] } } },
    { settings: { react: { linkComponents: ['NavLink'] } } }
  )

  expect(config.settings).toEqual({ react: { version: '18', linkComponents: ['NavLink'] } })
})

it('preserves existing options when the new value is undefined but accepts false', () => {
  const config = defineConfig(
    { options: { typeAware: true, denyWarnings: true } },
    { options: { typeAware: undefined, denyWarnings: false } }
  )

  expect(config.options).toEqual({ typeAware: true, denyWarnings: false })
})

it('rejects root-only fields in a scoped config', () => {
  expect(() =>
    // @ts-expect-error -- root-only fields cannot be scoped
    defineConfig({ name: 'scoped', files: ['src/**'], settings: {} })
  ).toThrow(`'settings' is not allowed in "scoped" with 'files', 'basePath' or 'ignores'`)
})

it('rejects root-only fields in a config with `ignores` but no `files`', () => {
  expect(() =>
    // @ts-expect-error -- ignores cannot limit root-only settings
    defineConfig({ name: 'partial', ignores: ['legacy/**'], settings: {} })
  ).toThrow(`'settings' is not allowed in "partial"`)
})

it('rejects the removed `categories` field', () => {
  expect(() =>
    // @ts-expect-error -- categories are written with category() instead
    defineConfig({ name: 'base', categories: { correctness: 'error' } })
  ).toThrow(`'categories' is not allowed in "base", use category() instead.`)
})

it('rejects unknown fields, also in extended configs', () => {
  expect(() =>
    // @ts-expect-error -- a typo of `rules`
    defineConfig({ name: 'base', rule: { 'no-console': 'error' } })
  ).toThrow(`Unknown field 'rule' in "base".`)
  expect(() =>
    // @ts-expect-error -- ESLint's `languageOptions` has no Oxlint counterpart
    defineConfig({ name: 'base', extends: [{ name: 'preset', languageOptions: {} }] })
  ).toThrow(`Unknown field 'languageOptions' in "base > preset".`)
})

it('rejects empty `files`', () => {
  expect(() => defineConfig({ name: 'base', files: [], rules: { 'no-console': 'error' } })).toThrow(
    `'files' in "base" must contain at least one pattern.`
  )
})

it('turns global ignores into root-anchored `ignorePatterns`', () => {
  expect(
    defineConfig(
      { ignores: ['dist', 'src/gen/**'] },
      { basePath: 'packages/a', ignores: ['*.log'] }
    )
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    ignorePatterns: ['/dist', '/src/gen/**', '/packages/a/*.log']
  })
})

it('turns `files` and `ignores` into an override with `excludeFiles`', () => {
  expect(
    defineConfig({
      files: ['*.ts', 'src/**'],
      ignores: ['src/legacy/**'],
      rules: { 'no-console': 'error' }
    })
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    overrides: [
      {
        // Oxlint matches a pattern without `/` at any depth, so it is pinned to the base directory like ESLint.
        files: ['./*.ts', 'src/**'],
        excludeFiles: ['src/legacy/**'],
        rules: { 'no-console': 'error' }
      }
    ]
  })
})

it('resolves `files` and `ignores` against `basePath`', () => {
  expect(
    defineConfig({
      basePath: 'packages/a',
      files: ['*.ts'],
      ignores: ['dist'],
      rules: { 'no-console': 'error' }
    })
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    overrides: [
      {
        files: ['packages/a/*.ts'],
        excludeFiles: ['packages/a/dist'],
        rules: { 'no-console': 'error' }
      }
    ]
  })
})

it('splits an AND group in `files` into included and excluded patterns', () => {
  expect(
    defineConfig({ files: [['src/**', '!src/legacy/**']], rules: { 'no-console': 'error' } })
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    overrides: [
      { files: ['src/**'], excludeFiles: ['src/legacy/**'], rules: { 'no-console': 'error' } }
    ]
  })
})

it('rejects a `basePath` that is absolute or outside the config directory', () => {
  expect(() => defineConfig({ basePath: '/repo', ignores: ['dist'] })).toThrow('must be relative')
  expect(() => defineConfig({ basePath: 'a/../..', ignores: ['dist'] })).toThrow(
    "must stay inside the config file's directory"
  )
})

it('rejects negated patterns in scoped `ignores`', () => {
  expect(() =>
    defineConfig({ files: ['src/**'], ignores: ['!src/keep.ts'], rules: { 'no-console': 'error' } })
  ).toThrow('Negated pattern "!src/keep.ts"')
})

it('places extended configs before the config, inheriting its `files` and `ignores`', () => {
  expect(
    defineConfig({
      files: ['src/**'],
      ignores: ['src/legacy/**'],
      extends: [{ files: ['**/*.ts'], rules: { 'no-console': 'error' } }],
      rules: { 'no-debugger': 'warn' }
    })
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    overrides: [
      { files: ['src/**/*.ts'], excludeFiles: ['src/legacy/**'], rules: { 'no-console': 'error' } },
      { files: ['src/**'], excludeFiles: ['src/legacy/**'], rules: { 'no-debugger': 'warn' } }
    ]
  })
})

it('passes `basePath` down to extended configs', () => {
  expect(
    defineConfig({
      basePath: 'packages/a',
      extends: [{ files: ['*.ts'], rules: { 'no-console': 'error' } }]
    })
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    overrides: [{ files: ['packages/a/*.ts'], excludeFiles: [], rules: { 'no-console': 'error' } }]
  })
})

it('keeps global ignores in `extends` global', () => {
  expect(
    defineConfig({
      files: ['src/**'],
      extends: [{ ignores: ['tmp'] }],
      rules: { 'no-console': 'error' }
    })
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    ignorePatterns: ['/tmp'],
    overrides: [{ files: ['src/**'], excludeFiles: [], rules: { 'no-console': 'error' } }]
  })
})

it('does not turn a config with only `ignores` and `extends` into a global ignore', () => {
  expect(
    defineConfig({ ignores: ['src/legacy/**'], extends: [{ rules: { 'no-console': 'error' } }] })
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    overrides: [
      { files: ['**/*'], excludeFiles: ['src/legacy/**'], rules: { 'no-console': 'error' } }
    ]
  })
})

it('rejects `extends` and `basePath` in an extended config', () => {
  expect(() =>
    // @ts-expect-error -- extended configs can't have `extends`
    defineConfig({ extends: [{ extends: [] }] })
  ).toThrow(`Nested 'extends' is not allowed in "UserConfig[0] > ExtendedConfig[0]"`)
  expect(() =>
    // @ts-expect-error -- extended configs can't have `basePath`
    defineConfig({ name: 'base', extends: [{ name: 'preset', basePath: 'a' }] })
  ).toThrow(`'basePath' is not allowed in "base > preset"`)
})

it('inherits scope when files is explicitly undefined', () => {
  expect(
    defineConfig({
      basePath: 'packages/a',
      files: undefined,
      extends: [{ files: undefined, rules: { 'no-console': 'error' } }]
    })
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    overrides: [{ files: ['packages/a/**'], excludeFiles: [], rules: { 'no-console': 'error' } }]
  })
  expect(
    defineConfig({
      files: ['src/**'],
      extends: [{ files: undefined, rules: { 'no-console': 'error' } }]
    })
  ).toEqual({
    plugins: expect.any(Array),
    categories: { correctness: 'off' },
    overrides: [{ files: ['src/**'], excludeFiles: [], rules: { 'no-console': 'error' } }]
  })
})
