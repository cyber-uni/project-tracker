// Compiled by `universal-plugin plugin build` from src/skills/pr-comments.ts. Edit the source, not this file.
globalThis.__SKILL_SCRIPT__ = {"package":"@cyber-uni/project-tracker","bin":null,"version":"0.3.0","entry":"skills/pr/scripts/pr-comments.mjs","commands":{}};
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
// src/skills/pr-comments.ts
const REPLY_RE = /(?:^|\n)<!-- pr-reply:(\S+) -->\s*$/;
const MARKS = [
	"changed",
	"declined",
	"noted",
	"dismissed"
];
const FLAGS = [
	"--state",
	"--items",
	"--bot",
	"--id",
	"--as",
	"--note"
];
function parseItems(text) {
	const trimmed = text.trim();
	if (!trimmed) return [];
	if (trimmed.startsWith("[")) return JSON.parse(trimmed);
	return trimmed.split("\n").map((line) => JSON.parse(line));
}
function report(items, state, bots = []) {
	const isBot = (c) => c.bot === true || bots.includes(c.author);
	const replies = /* @__PURE__ */ new Map();
	for (const item of items) for (const c of item.comments) {
		const target = REPLY_RE.exec(c.body)?.[1];
		if (target && c.at > (replies.get(target) ?? "")) replies.set(target, c.at);
	}
	const verdicts = /* @__PURE__ */ new Map();
	const byTime = items.flatMap((item) => item.verdict && item.comments[0] ? [{
		item,
		comment: item.comments[0]
	}] : []).sort((a, b) => a.comment.at.localeCompare(b.comment.at));
	for (const entry of byTime) verdicts.set(entry.comment.author, entry);
	const requesting = [...verdicts.values()].filter(({ item }) => item.verdict === "changes_requested");
	const next = { ...state };
	const result = {
		commentsClear: true,
		new: [],
		open: [],
		dealtWith: [],
		changesRequested: requesting.map(({ item, comment }) => ({
			author: comment.author,
			bot: isBot(comment),
			url: item.url
		}))
	};
	for (const item of items) {
		const comments = item.comments.filter((c) => !REPLY_RE.test(c.body));
		const first = comments[0];
		if (!first) continue;
		if (comments.every((c) => !c.body.trim()) && !requesting.some((r) => r.item.id === item.id)) continue;
		const last = comments.map((c) => c.at).sort().at(-1);
		const before = state[item.id];
		const bot = comments.every(isBot);
		const resolvedLast = item.resolved ? before?.resolvedLast ?? last : void 0;
		const mark = before?.mark?.last === last && !(before.mark.as === "declined" && !bot) ? before.mark : void 0;
		let status = mark?.as ?? "open";
		if ((replies.get(item.id) ?? "") >= last) status = "answered";
		if (resolvedLast === last) status = "resolved";
		const entry = {
			id: item.id,
			kind: item.kind,
			url: item.url,
			author: first.author,
			bot,
			status,
			new: before?.last !== last,
			note: status === mark?.as ? mark.note : void 0
		};
		next[item.id] = {
			last,
			bot,
			resolvedLast,
			mark: before?.mark
		};
		if (entry.new) result.new.push(item.id);
		if (status === "open") result.open.push({
			...entry,
			path: item.path,
			line: item.line,
			comments
		});
		else result.dealtWith.push(entry);
	}
	result.commentsClear = result.open.length === 0 && result.changesRequested.every((r) => r.bot);
	return {
		report: result,
		state: next
	};
}
function mark(state, id, as, note) {
	const entry = state[id];
	if (!entry) throw new RunError(`no comment ${id} in the state: run report first`);
	if (!MARKS.includes(as)) throw new UsageError(`--as takes ${MARKS.join(", ")}`);
	if (!note.trim()) throw new UsageError("--note is required");
	if (as === "declined" && !entry.bot) throw new RunError(`${id} is a person's comment: change what it asks or answer it, it cannot be declined`);
	return {
		...state,
		[id]: {
			...entry,
			mark: {
				as,
				note,
				last: entry.last
			}
		}
	};
}
var UsageError = class extends Error {};
var RunError = class extends Error {};
const SECOND_LOOK_MS = 6e5;
const LOOK_AGAIN = "Run every Read command again, then report on what they print. One look never says ready.";
/** When the previous `report` ran, kept apart from the state so that `mark` does not count as a look. */
function lookedAt(file) {
	try {
		return statSync(`${file}.looked`).mtimeMs;
	} catch {
		return;
	}
}
const USAGE = `usage: pr-comments.mjs report --state <file> --items <file>... [--bot <login>]...
       pr-comments.mjs mark --state <file> --id <id> --as <changed|declined|noted|dismissed> --note <text>
`;
function readState(file) {
	try {
		return JSON.parse(readFileSync(file, "utf8"));
	} catch (error) {
		if (error.code === "ENOENT") return {};
		throw new RunError(`cannot read the state ${file}: ${error.message}`);
	}
}
function writeState(file, state) {
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, `${JSON.stringify(state, null, "	")}\n`);
}
function run(argv) {
	try {
		const [command, ...rest] = argv;
		const options = {};
		let name;
		for (const arg of rest) if (FLAGS.includes(arg)) {
			name = arg.slice(2);
			options[name] ??= [];
		} else if (name) options[name]?.push(arg);
		else throw new UsageError(`unexpected argument ${arg}`);
		const one = (key) => {
			const value = options[key]?.[0];
			if (value === void 0) throw new UsageError(`--${key} is required`);
			return value;
		};
		if (command === "report") {
			const files = options["items"];
			if (!files?.length) throw new UsageError("--items is required");
			const stateFile = one("state");
			const out = report(files.flatMap((file) => {
				try {
					return parseItems(readFileSync(file, "utf8"));
				} catch (error) {
					throw new RunError(`cannot read the items ${file}: ${error.message}`);
				}
			}), readState(stateFile), options["bot"]);
			const before = lookedAt(stateFile);
			const secondLook = before !== void 0 && Date.now() - before < SECOND_LOOK_MS && files.every((file) => statSync(file).mtimeMs > before);
			if (out.report.commentsClear && !secondLook) {
				out.report.commentsClear = false;
				out.report.next = LOOK_AGAIN;
			}
			writeState(stateFile, out.state);
			writeFileSync(`${stateFile}.looked`, "");
			return {
				code: 0,
				stdout: `${JSON.stringify(out.report)}\n`,
				stderr: ""
			};
		}
		if (command === "mark") {
			const stateFile = one("state");
			const id = one("id");
			writeState(stateFile, mark(readState(stateFile), id, one("as"), one("note")));
			return {
				code: 0,
				stdout: `${JSON.stringify({
					id,
					as: one("as")
				})}\n`,
				stderr: ""
			};
		}
		throw new UsageError(command ? `unknown command ${command}` : "a command is required");
	} catch (error) {
		if (error instanceof UsageError) return {
			code: 2,
			stdout: "",
			stderr: `${error.message}\n${USAGE}`
		};
		if (error instanceof RunError) return {
			code: 1,
			stdout: "",
			stderr: `${error.message}\n`
		};
		throw error;
	}
}
/* istanbul ignore next -- process.argv entrypoint guard */
if (process.argv[1]?.endsWith("pr-comments.mjs")) {
	const r = run(process.argv.slice(2));
	process.stdout.write(r.stdout);
	process.stderr.write(r.stderr);
	process.exit(r.code);
}
export { mark, parseItems, report, run };
