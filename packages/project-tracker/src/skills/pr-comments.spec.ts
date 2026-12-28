import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { type Item, mark, parseItems, report, run, type State } from './pr-comments.js'

const thread = (id: string, over: Partial<Item> = {}, bot = false): Item => ({
	id,
	kind: 'line',
	resolved: false,
	comments: [{ author: bot ? 'lint' : 'ann', bot, body: 'rename x', at: '2026-01-01T00:00:00Z' }],
	...over,
})
const reply = (to: string, at: string) => ({ author: 'me', body: `done\n\n<!-- pr-reply:${to} -->`, at })
const look = (items: Item[], state: State = {}, bots: string[] = []) => report(items, state, bots)
const review = (id: string, verdict: Item['verdict'], at: string, body = ''): Item => ({
	id,
	kind: 'review',
	verdict,
	comments: [{ author: 'ann', body, at }],
})

describe('new since the last look', () => {
	it('names a comment once, and again when it gets a reply', () => {
		const first = look([thread('t')])
		expect(first.report.new).toEqual(['t'])
		expect(look([thread('t')], first.state).report.new).toEqual([])
		const more = thread('t')
		more.comments.push({ author: 'ann', body: 'and y', at: '2026-01-02T00:00:00Z' })
		expect(look([more], first.state).report.new).toEqual(['t'])
	})
})

describe('open and dealt with', () => {
	it('keeps an unanswered comment open, new or not', () => {
		const first = look([thread('t')])
		expect(look([thread('t')], first.state).report).toMatchObject({ commentsClear: false, open: [{ id: 't' }] })
	})

	it('takes a resolved thread as dealt with, until someone adds to it', () => {
		const first = look([thread('t', { resolved: true })])
		expect(first.report.commentsClear).toBe(true)
		const more = thread('t', { resolved: true })
		more.comments.push({ author: 'ann', body: 'still wrong', at: '2026-01-02T00:00:00Z' })
		const second = look([more], first.state)
		expect(second.report.open).toHaveLength(1)
		expect(look([more], second.state).report.open).toHaveLength(1)
	})

	it('takes a marked reply as the answer, and does not list the reply', () => {
		const answer: Item = { id: 'mine', kind: 'general', comments: [reply('g', '2026-01-02T00:00:00Z')] }
		const out = look([thread('g', { kind: 'general' }), answer]).report
		expect(out.dealtWith).toMatchObject([{ id: 'g', status: 'answered' }])
		expect(out.open).toEqual([])
	})

	it('does not take a quoted marker, or a reply older than the comment, as the answer', () => {
		const quoted = thread('t')
		quoted.comments.push({ author: 'ann', body: '> <!-- pr-reply:t -->\nno', at: '2026-01-02T00:00:00Z' })
		expect(look([quoted]).report.open).toHaveLength(1)
		const old = thread('t')
		old.comments.push(reply('t', '2025-01-01T00:00:00Z'))
		expect(look([old]).report.open).toHaveLength(1)
	})

	it('holds a mark until the comment changes', () => {
		const state = mark(look([thread('t')]).state, 't', 'changed', 'abc123')
		expect(look([thread('t')], state).report.dealtWith).toMatchObject([{ status: 'changed', note: 'abc123' }])
		const edited = thread('t')
		edited.comments[0]!.at = '2026-01-03T00:00:00Z'
		expect(look([edited], state).report.open).toHaveLength(1)
	})

	it("turns down a bot's finding, and never a person's", () => {
		const bot = look([thread('b', {}, true)]).state
		expect(look([thread('b', {}, true)], mark(bot, 'b', 'declined', 'wrong')).report.commentsClear).toBe(true)
		const person = look([thread('t')]).state
		expect(() => mark(person, 't', 'declined', 'wrong')).toThrow(/person/)
	})

	it('takes a thread a person answered in as a person comment, and a --bot login as a bot', () => {
		const mixed = thread('b', {}, true)
		mixed.comments.push({ author: 'ann', body: 'agree', at: '2026-01-02T00:00:00Z' })
		expect(look([mixed]).report.open[0]!.bot).toBe(false)
		expect(look([thread('t')], {}, ['ann']).report.open[0]!.bot).toBe(true)
	})

	it('refuses a mark on a comment it has not seen, or without a note', () => {
		expect(() => mark({}, 't', 'changed', 'x')).toThrow(/report first/)
		expect(() => mark(look([thread('t')]).state, 't', 'changed', ' ')).toThrow(/--note/)
		expect(() => mark(look([thread('t')]).state, 't', 'answered', 'x')).toThrow(/--as/)
	})
})

describe('review verdicts', () => {
	it('drops a review with no text that requests nothing', () => {
		expect(look([review('r', 'approved', '1')]).report).toMatchObject({ commentsClear: true, open: [] })
	})

	it("blocks on a person's requested changes until that reviewer approves, even once marked", () => {
		const items = [review('r', 'changes_requested', '1')]
		const state = mark(look(items).state, 'r', 'changed', 'abc')
		expect(look(items, state).report).toMatchObject({ commentsClear: false, changesRequested: [{ author: 'ann' }] })
		expect(look([...items, review('r2', 'approved', '2')], state).report.commentsClear).toBe(true)
	})
})

describe('the command', () => {
	const dir = mkdtempSync(join(tmpdir(), 'pr-comments-'))
	afterAll(() => rmSync(dir, { recursive: true, force: true }))
	const state = join(dir, 'sub', 'state.json')
	const lines = join(dir, 'lines.jsonl')
	const list = join(dir, 'list.json')
	writeFileSync(lines, `${JSON.stringify(thread('a'))}\n${JSON.stringify(thread('b', {}, true))}\n`)
	writeFileSync(list, JSON.stringify([thread('c')]))

	it('reads JSON lines and arrays, and keeps what it saw', () => {
		const out = run(['report', '--state', state, '--items', lines, list])
		expect(JSON.parse(out.stdout).new).toEqual(['a', 'b', 'c'])
		expect(run(['mark', '--state', state, '--id', 'b', '--as', 'declined', '--note', '--force is fine']).code).toBe(0)
		const again = run(['report', '--state', state, '--items', lines, '--items', list])
		expect(JSON.parse(again.stdout).dealtWith).toMatchObject([{ id: 'b', note: '--force is fine' }])
		expect(parseItems('\n')).toEqual([])
	})

	it('fails on a file it cannot read rather than report nothing', () => {
		expect(run(['report', '--state', state, '--items', join(dir, 'none')]).code).toBe(1)
		expect(run(['report', '--state', state]).code).toBe(2)
		expect(run(['mark', '--state', state, '--id', 'a', '--as', 'declined', '--note', 'no']).code).toBe(1)
	})

	it('says comments are clear only on a second look that read the host again', () => {
		const items = join(dir, 'clear.json')
		const at = join(dir, 'clear-state.json')
		const age = (file: string, seconds: number) => {
			const time = new Date(Date.now() - seconds * 1000)
			utimesSync(file, time, time)
		}
		const look = () => JSON.parse(run(['report', '--state', at, '--items', items]).stdout)
		const read = (secondsAgo: number) => {
			writeFileSync(items, '[]')
			age(items, secondsAgo)
		}
		read(60)
		expect(look()).toMatchObject({ commentsClear: false, next: expect.stringContaining('again') })
		age(`${at}.looked`, 30)
		expect(look().commentsClear).toBe(false)
		age(`${at}.looked`, 30)
		read(0)
		expect(look()).toMatchObject({ commentsClear: true })
		age(`${at}.looked`, 3600)
		read(0)
		expect(look().commentsClear).toBe(false)
	})
})
