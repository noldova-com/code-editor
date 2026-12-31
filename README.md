# Code editor

[![Build and test](https://github.com/noldova-com/code-editor/actions/workflows/build-and-test.yml/badge.svg?branch=main)](https://github.com/noldova-com/code-editor/actions/workflows/build-and-test.yml)
[![npm](https://badgen.net/npm/v/@noldova/code.editor)](https://www.npmjs.com/package/@noldova/code.editor)
[![License: MIT](https://badgen.net/static/license/MIT/blue)](LICENSE)

The code editor is a module for Noldova apps: a text model with undo, a code view with search and syntax highlighting, a side-by-side and inline diff view, and a 3-way merge view.
It keeps a document of 1,000,000 lines responsive: an edit, a keypress and a scroll each stay within a frame.
It is built in Angular for apps on [Noldova Desktop](https://github.com/noldova-com/desktop), whose window runs Chromium, and styled with the tokens of `@noldova/ui.components.angular`.
Its diffs and merges come from [`@noldova/diff`](https://github.com/noldova-com/diff), which it installs from npm, pinned exactly.

| Package | Holds |
|---|---|
| `@noldova/code.editor` | The framework-free core: the text model, edits and undo, selections, search, the tokenizer contract, the language, highlighter and token type registries, the diff algorithm contract and background jobs. It runs in a page, a worker or Node. |
| `@noldova/code.editor.textmate` | Highlighting from TextMate grammars, through Shiki: its highlighter and 33 default languages, registered through `TextMateContribution`, each replaceable by a host. |
| `@noldova/code.editor.diff` | The framework-free comparison of two documents over a diff algorithm: changed lines and characters, unchanged regions, and changes kept in place while you type. |
| `@noldova/code.editor.merge` | The framework-free 3-way merge model over the core: per-conflict choices, undo, and conflict markers. |
| `@noldova/code.editor.angular` | The Angular views: `noldova-code-editor`, with its public decorations, folds and inserted rows, and a read-only `CodeTextComponent`, with the worker runner for background jobs. |
| `@noldova/code.editor.diff.angular` | The Angular diff view, `noldova-diff-editor`, side by side or inline, drawn with the code view's decorations. |
| `@noldova/code.editor.merge.angular` | The Angular merge view, `noldova-merge-editor`, drawn with the code view's decorations. |

Every package is below 1.0 for now, and its API may change from one version to the next.
To report a bug or ask for a change, open an issue in this repository, as the organization's [contributing guide](https://github.com/noldova-com/.github/blob/main/CONTRIBUTING.md) says.
Report a security problem privately, as its [security policy](https://github.com/noldova-com/.github/blob/main/SECURITY.md) says.

## Getting started

An Angular app installs the view packages it uses, pinned exactly; each brings the packages under it at the same version, and the diff and merge models bring `@noldova/diff`:

```bash
npm install --save-exact @noldova/code.editor.angular @noldova/code.editor.merge.angular
```

Its peers are Angular 22, RxJS 7, `@noldova/ui.components.angular` 0.0.145 or later, and `@noldova/context.core`, `@noldova/context.collections`, `@noldova/context.exceptions` and `@noldova/context.threading` 0.0.24 or later, below 0.1.0.

A merge view takes a base and two sides, gives the result's version after every change, and gives the result's text through `result()` when the app needs it:

```html
<noldova-merge-editor
  [base]="base" [ours]="ours" [theirs]="theirs"
  oursLabel="main" theirsLabel="feature"
  (resultChange)="version = $event" />
```

A text view shows a read-only text, colored by its language, as plain as the text around it; it grows with its text up to the height its container gives it, then scrolls and draws only the lines in view, and with no height limit it draws every line. In a container sized by its content it keeps its text's height, and in one taller than its text it fills it, with its scrollbar at the bottom edge:

```html
<noldova-code-text [text]="source" language="typescript" style="max-height: 20rem" />
```

It is the code view with `textOnly`, which shows only the text: no line numbers, caret, focus outline or background, in its container's font size, line height and color.
A code view can take it too, for a read-only text that keeps the view's own document, selections and scrolling:

```html
<noldova-code-editor [document]="document" [history]="history" label="Log" [readOnly]="true" [textOnly]="true" />
```

The code view brings its own find bar, on Ctrl+F, or Cmd+F on Mac, with match case, whole word and regular expression, and a button that opens the replace row unless the view is read-only.
With **Find in selection** pressed, only the matches in the text selected at that moment count, also for Replace all: the selected part of one line, or the whole lines of a selection over several.
It is offered once more than a word is selected, and the text it keeps to is tinted and follows your edits.

[documents/ARCHITECTURE.md](documents/ARCHITECTURE.md) describes each view, its inputs and outputs, and the text model.

## Building from source

The repository needs Node.js 26.14.0 and npm 11.21.3, as `package.json` says under `engines`.

```bash
npm ci
npm run build
npm test
```

`npm run build` builds the seven packages at the version `version.json` holds, each into its own folder in `_build/node`, packs each with `npm pack` into `_packages`, and installs the archives with `npm install --no-save`, so the tests use the packages as an app does and they never enter the manifest or the lockfile; it runs `npm ci --ignore-scripts` first when `node_modules` is missing.
The build writes the checkout's head commit into each package's `package.json` as `gitHead`, and fails before building when git can't read it.
`npm run build --silent -- --list-copies` builds nothing and prints each file the build copies into the packages, one per line, with tabs between its source, the package's name and its path inside the package, and then `end of copies`.
`npm test` compiles the core's, the merge model's and the scripts' tests, runs them, which are `@noldova/context.testing` test classes, against the installed core and merge packages with a 100% coverage gate, and prints its ten slowest tests with their times, which fail nothing; it then runs each Angular package's specs in Chromium, each with its own 100% coverage gate, which it installs through Playwright, as Angular's test builder runs them.
`npm test -- <filter>` runs only the core's, the merge model's and the scripts' tests whose package, file, class or method name holds the filter, and the Angular specs whose suite or test name matches one of the filters, without the coverage gates; it fails when a test fails, and when no test and no spec matched, but not when only specs matched, which it then says after the core's runner reports that no test matched.
The Flake proof workflow, started by hand, runs `npm test` with its filters many times over on the targets it is given, to prove a flaky test's fix.
`npm run test:timing`, after `npm run build`, is the timing check: it compiles the tests and runs them three times without coverage, takes each test file's median time, and fails a file over `NOLDOVA_TIMING_LIMIT_FACTOR` times its budget of 1 second, or a listed file over that many times the time the list gives it, and then runs the code editor's budgets, `npm run budgets` in `src/noldova.code.editor.angular`; CI sets the factor to 2 and runs the check only on GitHub's hosted `ubuntu-24.04` runner, where the budgets are measured.
`npm run perf`, after `npm run build`, measures the editor in headless Chromium, with Angular in production mode, and prints one table of each case's median and slowest time: opening a 1,000,000-line document plain and highlighted, the first highlighted open with a new tokenizer apart, a keypress in its middle and each scroll frame from top to bottom, both until painted and the work before the frame, searching it until the first matches show, both the work before the frame and until painted, and until it counts the last, a diff of two 100,000-line documents in a worker until the changes show, and each step of the budgets spec on a 10,000,000-line document, both its time and its longest task; it runs the Angular packages' `tests/perf` files, each of which writes its samples as JSON into `_build/perf`, reads them back, fails nothing on a slow figure but fails on a case with no samples, and isn't a CI check.
The entry points live in `scripts/`, the same scripts as CONTEXT's.
Two options shorten `npm test`'s output, as the CI run uses them:

```bash
npm test -- --skip-test-details --skip-coverage-details
```

- `--skip-test-details` hides the line of each passing test; failures, skipped tests and the totals still print.
- `--skip-coverage-details` hides the coverage rows of fully covered files; files with gaps and the overall row still print.

The suite has one hang limit, 60 seconds, which `scripts/suite-script.ts` sets for every run of it; no test carries a limit of its own.
Each Angular package gives each spec 60 seconds, through its `tests/test-timeout.setup.ts`, rather than Vitest's 15, since a spec that clicks and types can take several times as long on a slow runner.
After 45 seconds, `RunningTests` logs the running spec and checks whether the page still answers. This check leaves the spec running.
Each Angular package loads `TestHangGuard` in Node for its ordinary tests (#182).
The performance and budget runs use their own limits without the guard.
If a file reports no progress for 120 seconds, even while other files advance, the guard fails the run and names the file and the current test or hook.
Before the first test it reports loading or collection, and after a test it names the last one to finish.
It also catches silence before any file starts or between files. It stops watching when the last file ends, so it leaves subsequent coverage processing and reporting unwatched.
It never retries a run.

Each package's `vitest.config.ts` also loads `src/noldova.code.editor.angular/scripts/kept-connections.ts`, which keeps the test server's idle connections open for 10 minutes, where Node's default closes them after 5 seconds, as each package's `tests/test-server-connections.spec.ts` checks. Chromium closes a connection idle for 5 minutes itself, so the page's first connections serve the whole run and the browser seldom opens a new one. On Windows, Chromium's `TcpPortRandomizationWin` feature gave each new connection a random local port, and that connect at times failed, with Windows logging Tcpip event 4231, so a spec file didn't import or a session never connected (#234). Playwright 1.65.0 and later turn that feature off in the Chromium it launches, and the root pins `playwright` at 1.65.1.

When a spec or a budget fails, Vitest saves a screenshot of the page, named after the test's full name, under the package's `attachments` folder in `_build`.
macOS, Linux and Windows allow a file name 255 bytes, so a longer name lost its screenshot to `ENAMETOOLONG` (#91).
Each package's `vitest.config.ts` therefore puts the kit's `ShortScreenshotNames`, from `@noldova/ui.components.angular/testing/node`, in place of Vitest's own `__vitest_screenshot` command: a name over 121 bytes keeps its first 100, then a hyphen, 16 hexadecimal digits of its SHA-256 and `.png`, and the run prints the whole name beside the file's path.
Each package's `tests/failure-screenshot-names.spec.ts` checks that a screenshot with a longer name is saved.

## Checks

Every pull request runs "Check / Linked issue", which needs the pull request to name the issue it resolves, and "Build and test", which builds and tests on Linux, Windows and macOS, each on x64 and arm64, as CONTEXT's does.
Build and test also checks that a second build packs the same archives, and that the archives pass the release's checks.

The code editor's budgets on a large document are `tests/budgets/code-editor.budgets.ts` and `tests/budgets/code-text.budgets.ts` in `src/noldova.code.editor.angular`, and `tests/budgets/step-trace.budgets.ts` there checks that the trace they judge by reads the page's CPU time and that each step carries it.
`npm run budgets` there runs the three files in Chromium without coverage, one file at a time since each traces the browser, and the timing check runs it, so CI judges them only on GitHub's hosted `ubuntu-24.04` runner, where the budgets are measured; none is a spec of the Angular package's `npm test` run, since the other runners are slower and differ from one another.
On a 1,000,000-line document `code-editor.budgets.ts` fails when the first screen takes over 1 second, when the work before the frame of the slowest of 20 keystrokes or of 30 scroll frames takes over 16 ms, or when any other step blocks the page with a task over 50 ms, each times `NOLDOVA_TIMING_LIMIT_FACTOR`, which is 2 when it isn't set, as in CI.
Its steps are opening, typing at the start and in the middle, each keystroke's and scroll frame's work before its frame, scrolling, finding a word only on the last line, selecting all and copying, and an app reading the text whole and in ranges, plain and highlighted, and, with one line in 100 wider than the view, turning wrap on, a narrower view, typing and scrolling; it leaves out opening with the synchronous `fromText`, which blocks for the whole build by design; the highlighted first screen, the making of a new tokenizer included, is judged by its longest task like the other steps, since the tokenizer warms the patterns its grammar's root rules reach in slices before it resolves and the rest in the page's idle periods once its first line has been tokenized and the page has drawn the next frame (#76).
Copying is judged by the editor's own part, selecting all, building the text and every task through the next frame, with the time inside the clipboard's `DataTransfer.setData` taken out; the browser's conversion of the text in `setData` is measured as a step of its own and isn't judged, since nothing in the editor can shorten it (#85); its CPU time is the whole copy's, and the copy's total CPU time includes the write, since the write runs inside the copy's task and the trace can't part the two.
The plain first screen is held to its total time, not its longest task, since a cold first render still runs tasks over 50 ms, which #87 brings within budget.
`code-text.budgets.ts` fails when the text view, at a height limit, takes over 100 ms times the factor to show the first screen of a 64 MiB text, or the screen a scroll to its end or back to its start reaches, when a scroll frame's work takes over 16 ms times the factor, or when a scroll blocks the page with a task over 50 ms times the factor, the code editor's limits.
A task or a total time over its limit fails a budget only when the page's main thread also spent more than that limit on the CPU in it, as Chromium's trace reports, and a failure names both numbers: on GitHub's hosted runner a task can take hundreds of milliseconds while the page's main thread spends a few of them on the CPU (#86), a stall of the runner, not work of the editor.
Closing all 100,000 folds is done five times in one run and judged by the time in the middle: collecting garbage takes 15 to 20 ms of it now and then, and the first run also compiles its code, so one measurement varied from 43 to 85 ms on one machine (#366).
A total time's CPU time counts the tasks that ran while the step was timed, not the frame after it.
A task the trace gives no CPU time, as it does for tasks of about a microsecond, counts its wall time, which its CPU time can't exceed.
When Chromium splits a task into begin and end events, the reader pairs them on the page's main thread and uses the difference between their thread timestamps, falling back to elapsed time.
A task that starts after the stop mark contributes nothing to the timed total, but a completed one that started by the final trace mark still counts toward the longest task.
An unfinished task that starts after the stop mark is ignored.
An unfinished task that starts at or before the stop mark fails the check because it could hide work in the step.
After the final trace mark, a `MessageChannel` event lets the task that set the stop mark finish before the reader asks Chromium to end the trace.
The trace's CPU time reads wrong on GitHub's hosted macOS runners, 0.2 ms for a task that spent 120 ms on the CPU, so no budget on macOS may rely on it; `step-trace.budgets.ts` checks it only where the budgets are judged.
`npm run perf` measures the same steps on a 10,000,000-line document, as the budgets are set there.
It also measures deleting nearly all of those lines, the undo and the typing after it, and replacing 40,000 matches in a 100,000-line document, indenting its lines, and the undo of each, which no budget holds: a test counts their work instead.

Two test files take over the 1-second budget: one loads and compiles the grammar of each of the 33 default languages, which no smaller input does, and one builds a small app with the Angular CLI and runs it in headless Chromium, which is the only way to check that an app's build bundles the diff worker; each is listed with its median over three runs without coverage, measured on GitHub's hosted `ubuntu-24.04` runner by the Test times job, and the timing check holds each to twice that.

Test files slower than the timing check's budget:

| Test file | Time | Why |
|---|---|---|
| `noldova.code.editor.textmate/services/text-mate-languages.test.js` | 1907 ms | It loads and compiles every default language's grammar; accepted by a maintainer on 2026-11-30. |
| `scripts/diff-worker-app.test.js` | 5193 ms | It builds a small app as the diff view's README says and runs it in headless Chromium; accepted for slow tests until 2027-01-12. |

## Releases

The seven packages are published to npm together, at one version, by the "Release npm packages" workflow, `.github/workflows/release-npm.yml`, through npm's trusted publishing, so no token is stored, and a release never deletes a published version.
[CHANGELOG.md](CHANGELOG.md) says what each version changed.

## License

The code editor is licensed under the [MIT License](LICENSE).
Its third-party packages, such as Shiki's grammars, keep their own licenses, which their packages carry.

Angular, Chromium, Node.js, npm, Playwright, Shiki and the other product names used here are names of their owners.

## Trademarks

The code is under the MIT License, while the name "Noldova" and its logo are not: the MIT License grants no right to them.
A build from this code that is published by anyone but Noldova uses another name and its own logo.
