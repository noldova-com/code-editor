# @noldova/code.editor.diff

The code editor's framework-free comparison of two documents. `DocumentDiff` finds the changed lines, the changed words inside each change, and the unchanged regions a view can fold. While a comparison runs, its last changes move through each edit, so the marks stay on their lines while a person types.
It edits nothing, has no DOM, and runs in a page, a worker or Node.
`@noldova/code.editor.diff.angular` shows it.
[documents/ARCHITECTURE.md](../../documents/ARCHITECTURE.md) says how its parts fit together.

## The algorithm

Lines of a change that share more than half of their words are its `anchors`, and its `sections` are the parts to line up beside each other.
The diffs of lines and of words come from an `IDiffAlgorithm`, whose one call, `lines`, compares two sequences of texts. `DefaultDiffAlgorithm`, over `@noldova/diff`, is the default. A host can give its own algorithm to `DocumentDiff`.

## Where the diff runs

Every comparison goes through an `IBackgroundRunner` from `@noldova/code.editor`, as a `LineDiffJob`.
- To run line comparisons off the page, an Angular app supplies a worker with `DiffWorker.provide` from `@noldova/code.editor.diff.angular`. Without one, large diffs can pause the page.
- Without a worker, as also in tests and server rendering, the default `SlicedRunner` runs the job on the calling thread, a slice at a time. The slices fall around the algorithm's single `lines` call, not inside it, so one large diff still holds the thread for its whole time. noldova-com/diff#8 asks for a resumable diff that would let the slices reach inside the diff too.

`DiffWorkerHost.serve(self)` makes an app's worker file serve the default algorithm's job, as `@noldova/code.editor.diff.angular`'s README says. For a host's own algorithm, its worker script must serve a `LineDiffJob` of that algorithm, or the job runs on the calling thread instead.

## Settings

The diff editor reads four settings for the diff and passes them in: `diff.contextLines`, the unchanged lines kept next to a change (3); `diff.minimumHiddenLines`, the fewest lines a fold hides (3); `diff.characterDiffLimit`, the most characters of a change compared by word (20,000), which is `DocumentDiff.characterDiffLimit`; and `diff.showWhitespaceChanges`, whether whitespace at the start or end of a line counts as a change (false), which is `DocumentDiff.showsWhitespaceChanges`.
