/*
 * Say which comments on a review unit are new since the last look, and which are still open.
 *
 *   node scripts/pr-comments.mjs report --state <file> --items <file>... [--bot <login>]...
 *   node scripts/pr-comments.mjs mark   --state <file> --id <id> --as <changed|declined|noted|dismissed> --note <text>
 *
 * An --items file holds what the host review reference's `Comments` section prints: one JSON object per line
 * (or one JSON array), each an Item. `report` needs every file of one look; it records what it saw in --state.
 *
 * changed    the change the comment asked for is pushed; the note names the commit.
 * declined   a bot's finding was checked and turned down; the note is the reason. Refused on a person's comment.
 * noted      the comment asks for nothing and raises no question; the note says why.
 * dismissed  the user said to leave it; the note quotes the user.
 *
 * A comment is also dealt with when the host shows it: its thread is resolved, or a reply ending in
 * `<!-- pr-reply:<id> -->` is newer than it. A mark holds only for what was seen: a new or edited comment
 * opens it again.
 *
 * `commentsClear` is true only on a second look: every --items file written since the previous `report`, which
 * ran in the last ten minutes. Otherwise `next` says to read again. Running `report` again on files already
 * read is no new look.
 *
 * stdout is JSON only. Exit 0 on success, 1 when a file cannot be read or a mark is refused, 2 on bad usage.
 */

import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

interface Comment {
	author: string
	bot?: boolean
	body: string
	at: string
}

export interface Item {
	id: string
	kind: 'line' | 'general' | 'review'
	url?: string
	path?: string | null
	line?: number | null
	resolved?: boolean
	verdict?: 'approved' | 'changes_requested' | 'dismissed' | null
	comments: Comment[]
}

type Mark = 'changed' | 'declined' | 'noted' | 'dismissed'

interface Entry {
	last: string
	bot: boolean
	/** The last comment there was when the thread was first seen resolved. */
	resolvedLast?: string | undefined
	mark?: { as: Mark; note: string; last: string } | undefined
}

export type State = Record<string, Entry>

interface Status {
	id: string
	kind: Item['kind']
	url?: string | undefined
	author: string
	bot: boolean
	status: 'open' | 'resolved' | 'answered' | Mark
	new: boolean
	note?: string | undefined
}

export interface Report {
	/** No comment is open, and no person's review still requests changes. */
	commentsClear: boolean
	/** What to do before the unit can be called ready. */
	next?: string
	new: string[]
	open: (Status & { path?: string | null; line?: number | null; comments: Comment[] })[]
	dealtWith: Status[]
	changesRequested: { author: string; bot: boolean; url?: string | undefined }[]
}

const REPLY_RE = /(?:^|\n)<!-- pr-reply:(\S+) -->\s*$/

const MARKS: Mark[] = ['changed', 'declined', 'noted', 'dismissed']

// Any other argument is a value, so a reason such as `--force is meant` is read as written.
const FLAGS = ['--state', '--items', '--bot', '--id', '--as', '--note']

export function parseItems(text: string): Item[] {
	const trimmed = text.trim()
	if (!trimmed) return []
	if (trimmed.startsWith('[')) return JSON.parse(trimmed) as Item[]
	return trimmed.split('\n').map((line) => JSON.parse(line) as Item)
}

export function report(items: Item[], state: State, bots: string[] = []): { report: Report; state: State } {
	const isBot = (c: Comment) => c.bot === true || bots.includes(c.author)
	const replies = new Map<string, string>()
	for (const item of items) {
		for (const c of item.comments) {
			const target = REPLY_RE.exec(c.body)?.[1]
			if (target && c.at > (replies.get(target) ?? '')) replies.set(target, c.at)
		}
	}

	// The latest verdict of each reviewer stands.
	const verdicts = new Map<string, { item: Item; comment: Comment }>()
	const byTime = items
		.flatMap((item) => (item.verdict && item.comments[0] ? [{ item, comment: item.comments[0] }] : []))
		.sort((a, b) => a.comment.at.localeCompare(b.comment.at))
	for (const entry of byTime) verdicts.set(entry.comment.author, entry)
	const requesting = [...verdicts.values()].filter(({ item }) => item.verdict === 'changes_requested')

	const next: State = { ...state }
	const result: Report = {
		commentsClear: true,
		new: [],
		open: [],
		dealtWith: [],
		changesRequested: requesting.map(({ item, comment }) => ({
			author: comment.author,
			bot: isBot(comment),
			url: item.url,
		})),
	}

	for (const item of items) {
		const comments = item.comments.filter((c) => !REPLY_RE.test(c.body))
		const first = comments[0]
		if (!first) continue
		const blank = comments.every((c) => !c.body.trim())
		if (blank && !requesting.some((r) => r.item.id === item.id)) continue

		const last = comments
			.map((c) => c.at)
			.sort()
			.at(-1) as string
		const before = state[item.id]
		const bot = comments.every(isBot)
		const resolvedLast = item.resolved ? (before?.resolvedLast ?? last) : undefined
		const mark = before?.mark?.last === last && !(before.mark.as === 'declined' && !bot) ? before.mark : undefined
		let status: Status['status'] = mark?.as ?? 'open'
		if ((replies.get(item.id) ?? '') >= last) status = 'answered'
		if (resolvedLast === last) status = 'resolved'

		const entry: Status = {
			id: item.id,
			kind: item.kind,
			url: item.url,
			author: first.author,
			bot,
			status,
			new: before?.last !== last,
			note: status === mark?.as ? mark.note : undefined,
		}
		next[item.id] = { last, bot, resolvedLast, mark: before?.mark }
		if (entry.new) result.new.push(item.id)
		if (status === 'open') result.open.push({ ...entry, path: item.path, line: item.line, comments })
		else result.dealtWith.push(entry)
	}

	result.commentsClear = result.open.length === 0 && result.changesRequested.every((r) => r.bot)
	return { report: result, state: next }
}

export function mark(state: State, id: string, as: string, note: string): State {
	const entry = state[id]
	if (!entry) throw new RunError(`no comment ${id} in the state: run report first`)
	if (!MARKS.includes(as as Mark)) throw new UsageError(`--as takes ${MARKS.join(', ')}`)
	if (!note.trim()) throw new UsageError('--note is required')
	if (as === 'declined' && !entry.bot) {
		throw new RunError(`${id} is a person's comment: change what it asks or answer it, it cannot be declined`)
	}
	return { ...state, [id]: { ...entry, mark: { as: as as Mark, note, last: entry.last } } }
}

class UsageError extends Error {}
class RunError extends Error {}

const SECOND_LOOK_MS = 10 * 60 * 1000
const LOOK_AGAIN = 'Run every Read command again, then report on what they print. One look never says ready.'

/** When the previous `report` ran, kept apart from the state so that `mark` does not count as a look. */
function lookedAt(file: string): number | undefined {
	try {
		return statSync(`${file}.looked`).mtimeMs
	} catch {
		return undefined
	}
}

const USAGE = `usage: pr-comments.mjs report --state <file> --items <file>... [--bot <login>]...
       pr-comments.mjs mark --state <file> --id <id> --as <changed|declined|noted|dismissed> --note <text>
`

function readState(file: string): State {
	try {
		return JSON.parse(readFileSync(file, 'utf8')) as State
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
		throw new RunError(`cannot read the state ${file}: ${(error as Error).message}`)
	}
}

function writeState(file: string, state: State): void {
	mkdirSync(dirname(file), { recursive: true })
	writeFileSync(file, `${JSON.stringify(state, null, '\t')}\n`)
}

export function run(argv: string[]): { code: number; stdout: string; stderr: string } {
	try {
		const [command, ...rest] = argv
		const options: Record<string, string[]> = {}
		let name: string | undefined
		for (const arg of rest) {
			if (FLAGS.includes(arg)) {
				name = arg.slice(2)
				options[name] ??= []
			} else if (name) options[name]?.push(arg)
			else throw new UsageError(`unexpected argument ${arg}`)
		}
		const one = (key: string) => {
			const value = options[key]?.[0]
			if (value === undefined) throw new UsageError(`--${key} is required`)
			return value
		}
		if (command === 'report') {
			const files = options['items']
			if (!files?.length) throw new UsageError('--items is required')
			const stateFile = one('state')
			const items = files.flatMap((file) => {
				try {
					return parseItems(readFileSync(file, 'utf8'))
				} catch (error) {
					throw new RunError(`cannot read the items ${file}: ${(error as Error).message}`)
				}
			})
			const out = report(items, readState(stateFile), options['bot'])
			const before = lookedAt(stateFile)
			const secondLook =
				before !== undefined &&
				Date.now() - before < SECOND_LOOK_MS &&
				files.every((file) => statSync(file).mtimeMs > before)
			if (out.report.commentsClear && !secondLook) {
				out.report.commentsClear = false
				out.report.next = LOOK_AGAIN
			}
			writeState(stateFile, out.state)
			writeFileSync(`${stateFile}.looked`, '')
			return { code: 0, stdout: `${JSON.stringify(out.report)}\n`, stderr: '' }
		}
		if (command === 'mark') {
			const stateFile = one('state')
			const id = one('id')
			writeState(stateFile, mark(readState(stateFile), id, one('as'), one('note')))
			return { code: 0, stdout: `${JSON.stringify({ id, as: one('as') })}\n`, stderr: '' }
		}
		throw new UsageError(command ? `unknown command ${command}` : 'a command is required')
	} catch (error) {
		if (error instanceof UsageError) return { code: 2, stdout: '', stderr: `${error.message}\n${USAGE}` }
		if (error instanceof RunError) return { code: 1, stdout: '', stderr: `${error.message}\n` }
		throw error
	}
}

/* istanbul ignore next -- process.argv entrypoint guard */
if (process.argv[1]?.endsWith('pr-comments.mjs')) {
	const r = run(process.argv.slice(2))
	process.stdout.write(r.stdout)
	process.stderr.write(r.stderr)
	process.exit(r.code)
}
