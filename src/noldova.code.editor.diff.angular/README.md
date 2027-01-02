# @noldova/code.editor.diff.angular

The code editor's diff view in Angular: `DiffEditorComponent`, the `noldova-diff-editor` view of a `@noldova/code.editor.diff` `DocumentDiff`, side by side, inline, or side by side until the view is narrower than its breakpoint.
It colors both texts by its `language`, an id or a definition, as the code view does, shows the changed lines and words, folds the unchanged regions, keeps the modified side editable unless it is read-only and the original read-only unless asked, and moves between changes with the `diffEditor.nextChange` and `diffEditor.previousChange` commands, on Alt with Down and Up, or `nextChange` and `previousChange`.
Its `DiffEditorContribution` adds those commands, their keys, the `inDiffEditor` condition and the `DiffEditorSettings` to the app's `CodeEditorRegistries`: `diff.contextLines`, the unchanged lines kept next to a change; `diff.minimumHiddenLines`, the fewest lines a fold hides; `diff.characterDiffLimit`, the most characters of a change compared by word; `diff.showWhitespaceChanges`, whether whitespace at the start or end of a line counts as a change, off by default; and `diff.inlineBreakpoint`, the width in rem below which the automatic layout is inline.
A host sets them, and rebinds the keys, in `CodeEditorRegistries` like any other setting or key.
A host draws its own bars at each change, such as its actions for that change, through `bars`, an `IDiffBars` that gives each change its `DiffBar`s, and hears a click on one of their actions through `barAction`, with the change, the bar and the action.
It draws on `@noldova/code.editor.angular`'s code view through its public decorations, and is styled only with the interface kit's tokens.

## The worker

An app gives the diff its own worker in two lines, because an app's build bundles a worker only from the app's own source, never from a package's built files.
Its worker file, `src/app/diff.worker.ts`, serves the default algorithm's line diff:

```ts
import { DiffWorkerHost } from "@noldova/code.editor.diff";

DiffWorkerHost.serve(self);
```

Its config starts that file with `DiffWorker.provide`, and its build sets `webWorkerTsConfig` to a tsconfig that holds the worker file, as this package's `angular.json` does with `tsconfig.worker.json`:

```ts
export const appConfig: ApplicationConfig = {
  providers: [DiffWorker.provide(() => new Worker(new URL("./diff.worker", import.meta.url), { type: "module" }))]
};
```

A component then gives `inject(DiffWorker).runner` to `DocumentDiff`, one runner the app shares, whose worker ends with the app.
With that worker, line comparisons run off the page.
Without one the diff runs a slice at a time on the page, and its one call to the algorithm holds the page for its whole time, as `@noldova/code.editor.diff`'s README says; so the console warns once when no worker was provided and says what to do.
If the worker reports an error, as when its file isn't found, the console warns once too and diffs run on the page from then on. An exception from the function given to `DiffWorker.provide` propagates to the caller.
On the server the runner runs on the page and warns nothing.
`DiffWorker.create()` still starts the package's own worker, which works only where the package's source is built, as in its tests, and warns once when it fails.

[documents/ARCHITECTURE.md](../../documents/ARCHITECTURE.md) says how the view is built.
