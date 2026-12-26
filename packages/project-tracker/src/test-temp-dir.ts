// Vitest global setup: points the temp directory at one new folder before the workers start, and
// deletes that folder when the run ends, so tests that use `os.tmpdir()` need no cleanup of their own.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// POSIX reads `TMPDIR`; Windows reads `TEMP` then `TMP`
const variables = ['TMPDIR', 'TEMP', 'TMP']

export default function setup() {
	const dir = mkdtempSync(join(tmpdir(), 'project-tracker-test-'))
	const previous = variables.map((name) => [name, process.env[name]] as const)
	for (const name of variables) process.env[name] = dir

	return () => {
		for (const [name, value] of previous) {
			if (value === undefined) delete process.env[name]
			else process.env[name] = value
		}
		// Windows can hold a file open briefly after the process that wrote it has exited
		rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
	}
}
