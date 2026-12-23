import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
	checkReferences,
	loadReference,
	migrateReferences,
	referenceImplementations,
	referenceLayers,
} from 'cyber-agentkit'
import { afterAll, describe, expect, it } from 'vitest'

// The shipped references as cyber-agentkit 2 resolves them: the plugin's `references/` and each
// skill's defaults, in an empty repository with no harness, so nothing installed on the machine joins.
const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const skillsDir = join(pluginRoot, 'skills')
const root = mkdtempSync(join(tmpdir(), 'project-tracker-references-'))
const home = mkdtempSync(join(tmpdir(), 'project-tracker-references-home-'))
const base = { root, home, env: {} }
const plugin = { name: 'project-tracker', root: pluginRoot }

afterAll(() => {
	rmSync(root, { recursive: true, force: true })
	rmSync(home, { recursive: true, force: true })
})

const defaults = readdirSync(skillsDir).flatMap((skill) => {
	let files: string[]
	try {
		files = readdirSync(join(skillsDir, skill, 'references'))
	} catch {
		return []
	}
	return files
		.filter((file) => file.endsWith('.default.md'))
		.map((file) => [skill, file.slice(0, -'.default.md'.length)])
})

describe('each skill default', () => {
	it.each(defaults)('%s loads %s with no warning, with the plugin and without it', async (skill, name) => {
		for (const options of [{ ...base, plugin }, base]) {
			const resolved = await loadReference(name, { ...options, defaultSkill: join(skillsDir, skill) })
			expect({ status: resolved.status, warnings: resolved.warnings }).toEqual({ status: 'found', warnings: [] })
		}
	})
})

// The body of a reference: everything after the front matter, whether or not a blank line follows
// the closing `---`. The copies drop `extends: [default]`, so only the bodies are compared.
const body = (text: string) => text.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/^\n+/, '')

describe('each skill default, against its canonical reference', () => {
	it.each(defaults)('%s: %s matches the canonical reference body', (skill, name) => {
		const copy = readFileSync(join(skillsDir, skill, 'references', `${name}.default.md`), 'utf8')
		const canonical = readFileSync(join(pluginRoot, 'references', `${name}.md`), 'utf8')
		expect(body(copy)).toBe(body(canonical))
	})
})

describe('project-tracker.blueprints.interface', () => {
	const name = 'project-tracker.blueprints.interface'

	it('loads from the plugin with no warning', async () => {
		const resolved = await loadReference(name, { ...base, plugin })
		expect({ status: resolved.status, warnings: resolved.warnings }).toEqual({ status: 'found', warnings: [] })
	})

	it('lists the same sections, in order, as its Sections table', async () => {
		const resolved = await loadReference(name, { ...base, plugin })
		const iface = resolved.metadata?.['interface'] as { sections: { heading: string }[] } | undefined
		const declared = iface?.sections.map(({ heading }) => heading)
		const table = (resolved.content ?? '')
			.split('\n## Sections\n')[1]
			?.split('\n## ')[0]
			?.split('\n')
			.flatMap((line) => /^\| `([^`]+)` \|/.exec(line)?.[1] ?? [])
		expect(declared).toEqual(table)
	})

	it('is implemented by the GitHub, GitLab, and Jira blueprints references, and every shipped reference checks clean', async () => {
		const layers = await referenceLayers({ ...base, plugin, platform: process.platform })
		const entries = checkReferences(layers)
		expect(
			entries
				.filter((entry) => entry.kind === 'implementation' && entry.name.startsWith('project-tracker.blueprints.'))
				.map((entry) => entry.name),
		).toEqual([
			'project-tracker.blueprints.github',
			'project-tracker.blueprints.gitlab',
			'project-tracker.blueprints.jira',
		])
		expect(entries.filter((entry) => entry.status !== 'passed' || entry.warnings.length > 0)).toEqual([])
		expect(
			referenceImplementations('project-tracker.blueprints', layers).implementations.map(({ pin }) => pin),
		).toEqual([
			'project-tracker/project-tracker.blueprints.github',
			'project-tracker/project-tracker.blueprints.gitlab',
			'project-tracker/project-tracker.blueprints.jira',
		])
	})

	it.each([
		['project-tracker.contract', name],
		['project-tracker.capabilities.interface', name],
		['project-tracker.capabilities.github', 'project-tracker.blueprints.github'],
		['project-tracker.capabilities.gitlab', 'project-tracker.blueprints.gitlab'],
		['project-tracker.capabilities.jira', 'project-tracker.blueprints.jira'],
	])('still loads %s as %s, with a reference-renamed warning', async (old, current) => {
		const resolved = await loadReference(old, { ...base, plugin })
		const target = await loadReference(current, { ...base, plugin })
		expect(resolved.status).toBe('found')
		expect(resolved.content).toBe(target.content)
		expect(resolved.warnings.map(({ code }) => code)).toEqual(['reference-renamed'])
	})
})

describe('a feature a repository marks Unsupported', () => {
	// A repository's own capability reference patches one feature section; the blueprints that
	// need the feature then warn on check, one warning per section that names it. A warning never fails.
	const unsupported = async (system: string, feature: string, sentence: string, kind = 'blueprints') => {
		const repo = mkdtempSync(join(tmpdir(), 'project-tracker-references-repo-'))
		try {
			mkdirSync(join(repo, '.agents', 'references'), { recursive: true })
			writeFileSync(
				join(repo, '.agents', 'references', `${system}.capabilities.md`),
				`---\ndescription: ${system} in this repository.\nextends: [project-tracker]\n---\n\n## ${feature}\n\n**Unsupported.** ${sentence}\n`,
			)
			const layers = await referenceLayers({ ...base, root: repo, plugin, platform: process.platform })
			const entry = checkReferences(layers).find(({ name }) => name === `project-tracker.${kind}.${system}`)
			return { status: entry?.status, warnings: entry?.warnings ?? [] }
		} finally {
			rmSync(repo, { recursive: true, force: true })
		}
	}

	it.each([
		['github', 'Sub-issues', ['Create', 'Link', 'Retype', 'Sync body']],
		['github', 'Issue dependencies', ['Link', 'Depend']],
		['gitlab', 'Group epics', ['Kinds', 'Search', 'Create', 'Link', 'Retype', 'Close']],
		['jira', 'Custom hierarchy', ['Retype']],
	])('warns %s blueprints that need %s, in %j', async (system, feature, sections) => {
		const resolved = await unsupported(system, feature, 'This repository has none.')
		expect(resolved.status).toBe('passed')
		const warnings = resolved.warnings.filter(({ code }) => code === 'feature-unsupported')
		for (const section of sections) {
			expect(warnings.some(({ message }) => message.includes(section) && message.includes(feature))).toBe(true)
		}
		expect(warnings).toHaveLength(sections.length)
	})

	it.each([
		['github', 'Pull requests', ['Find review', 'Publish', 'Checks', 'Auto-merge']],
		['gitlab', 'Merge requests', ['Find review', 'Publish', 'Auto-merge']],
		['gitlab', 'Pipelines', ['Checks']],
	])('warns %s review references that need %s, in %j', async (system, feature, sections) => {
		const resolved = await unsupported(system, feature, 'This repository has none.', 'review.blueprints')
		expect(resolved.status).toBe('passed')
		const warnings = resolved.warnings.filter(({ code }) => code === 'feature-unsupported')
		for (const section of sections) {
			expect(warnings.some(({ message }) => message.includes(section) && message.includes(feature))).toBe(true)
		}
		expect(warnings).toHaveLength(sections.length)
	})
})

describe('project-tracker.review.blueprints.interface', () => {
	const name = 'project-tracker.review.blueprints.interface'

	it('loads from the plugin with no warning', async () => {
		const resolved = await loadReference(name, { ...base, plugin })
		expect({ status: resolved.status, warnings: resolved.warnings }).toEqual({ status: 'found', warnings: [] })
	})

	it('lists the same sections, in order, as its Sections table', async () => {
		const resolved = await loadReference(name, { ...base, plugin })
		const iface = resolved.metadata?.['interface'] as { sections: { heading: string }[] } | undefined
		const declared = iface?.sections.map(({ heading }) => heading)
		const table = (resolved.content ?? '')
			.split('\n## Sections\n')[1]
			?.split('\n## ')[0]
			?.split('\n')
			.flatMap((line) => /^\| `([^`]+)` \|/.exec(line)?.[1] ?? [])
		expect(declared).toEqual(table)
	})

	it('is implemented by the GitHub and GitLab review references, and both check clean', async () => {
		const layers = await referenceLayers({ ...base, plugin, platform: process.platform })
		const entries = checkReferences(layers).filter(({ name }) => name.startsWith('project-tracker.review.blueprints.'))
		expect(entries.filter((entry) => entry.kind === 'implementation').map((entry) => entry.name)).toEqual([
			'project-tracker.review.blueprints.github',
			'project-tracker.review.blueprints.gitlab',
		])
		expect(entries.filter((entry) => entry.status !== 'passed' || entry.warnings.length > 0)).toEqual([])
		expect(
			referenceImplementations('project-tracker.review.blueprints', layers).implementations.map(({ pin }) => pin),
		).toEqual([
			'project-tracker/project-tracker.review.blueprints.github',
			'project-tracker/project-tracker.review.blueprints.gitlab',
		])
	})
})

describe('project-tracker.intake.interface', () => {
	const name = 'project-tracker.intake.interface'

	it('loads from the plugin with no warning', async () => {
		const resolved = await loadReference(name, { ...base, plugin })
		expect({ status: resolved.status, warnings: resolved.warnings }).toEqual({ status: 'found', warnings: [] })
	})

	it('lists the same sections, in order, as its Sections table', async () => {
		const resolved = await loadReference(name, { ...base, plugin })
		const iface = resolved.metadata?.['interface'] as { sections: { heading: string }[] } | undefined
		const declared = iface?.sections.map(({ heading }) => heading)
		const table = (resolved.content ?? '')
			.split('\n## Sections\n')[1]
			?.split('\n## ')[0]
			?.split('\n')
			.flatMap((line) => /^\| `([^`]+)` \|/.exec(line)?.[1] ?? [])
		expect(declared).toEqual(table)
	})
})

describe('the work references, renamed from repobuddy.work-*', () => {
	it.each([
		['repobuddy.work-levels', 'project-tracker.levels'],
		['repobuddy.work-template.bug', 'project-tracker.template.bug'],
		['repobuddy.work-template.epic', 'project-tracker.template.epic'],
		['repobuddy.work-template.feature', 'project-tracker.template.feature'],
		['repobuddy.work-template.initiative', 'project-tracker.template.initiative'],
		['repobuddy.work-template.task', 'project-tracker.template.task'],
	])('still loads %s as %s, with a reference-renamed warning', async (old, name) => {
		const resolved = await loadReference(old, { ...base, plugin })
		const current = await loadReference(name, { ...base, plugin })
		expect(resolved.status).toBe('found')
		expect(resolved.content).toBe(current.content)
		expect(resolved.warnings.map(({ code }) => code)).toEqual(['reference-renamed'])
	})
})

describe('reference migrate', () => {
	it('plans the cyber-agentkit 1 overrides of an upgrading repository, renaming project-tracker.contract by the interface aliases', async () => {
		const repo = mkdtempSync(join(tmpdir(), 'project-tracker-migrate-'))
		try {
			mkdirSync(join(repo, '.git'))
			const dir = join(repo, '.agents', 'references')
			mkdirSync(dir, { recursive: true })
			const override = '---\nmerge: merge-sections\n---\n\n## Routing\n\nTeam text.\n'
			writeFileSync(join(dir, 'project-tracker.levels.md'), override)
			writeFileSync(join(dir, 'project-tracker.contract.md'), override)

			const layers = await referenceLayers({ root: repo, home, env: {}, plugin, platform: process.platform })
			const plan = migrateReferences(layers, { root: repo, home })

			expect(plan.written).toBe(false)
			expect(plan.warnings).toEqual([])
			expect(plan.rows.map(({ name, tier, form, to, by }) => ({ name, tier, form, to, by }))).toEqual([
				{
					name: 'project-tracker.contract',
					tier: 'repo',
					form: 'merge-sections',
					to: 'no merge: patch is the default',
					by: undefined,
				},
				{
					name: 'project-tracker.contract',
					tier: 'repo',
					form: 'renamed',
					to: 'project-tracker.blueprints.interface.md',
					by: 'the aliases of plugin project-tracker',
				},
				{
					name: 'project-tracker.levels',
					tier: 'repo',
					form: 'merge-sections',
					to: 'no merge: patch is the default',
					by: undefined,
				},
			])
			expect(readFileSync(join(dir, 'project-tracker.contract.md'), 'utf8')).toBe(override)
		} finally {
			rmSync(repo, { recursive: true, force: true })
		}
	})
})
