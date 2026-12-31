# Changelog

**Scope:** What each published version of the code editor's packages holds, newest first.

Each version's section is written by the pull request that changes the version, from the pull requests merged since the previous version; other pull requests don't edit this file.

## 0.0.25

The seven packages over CONTEXT 0.0.24, the kit 0.0.146 and `@noldova/diff` 0.0.4.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, as their peer from 0.0.146, below 0.1.0, in place of from 0.0.145 (#395, #394).

**New:**

- **A double click selects a word and a triple click a line**, in every view, the diff and the merge included. A word is what the word keys move over, or a run of spaces or signs, and a line comes with its line break. Dragging on extends the selection by whole words or lines, Shift keeps the selection's start, and Alt adds one more selection. On a row that shows none of the document's text, such as a removed line in the inline diff, each click places the caret as one click does. An app sets nothing for this. In `@noldova/code.editor`, `EditorSession` has the new `unitAt` and `selectUnits`, and the new enum `SelectionUnit` has `Word` and `Line` (#393, #392).

## 0.0.24

The seven packages over CONTEXT 0.0.24, the kit 0.0.145 and `@noldova/diff` 0.0.4.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, as their peer from 0.0.145, below 0.1.0, in place of from 0.0.142 (#379, #381, #385, #378, #380, #384).

**Fixed:**

- A diff in which no line changed, such as one of a file whose line endings alone changed, no longer shows "−0" and "+0" in its headers. When a line changed, a comparison of two texts still shows both counts, even a zero, and an added or deleted file shows only its own (#383, #382).

## 0.0.23

The seven packages over CONTEXT 0.0.24, the kit 0.0.142 and `@noldova/diff` 0.0.4.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, as their peer from 0.0.142, below 0.1.0, in place of from 0.0.140 (#369, #373, #368, #372).

**New:**

- **A closed block of code takes one row:** `CodeFold` takes `tailed`, false when not given. A headed fold that is tailed holds its block's closing line too, and shows it after the "…" while it is closed, without its indent and in its own colors: `function f() { … }`. The app sets it for each fold, and ends the fold one line earlier where the closing line goes on with code, as `} else {` does. In a wrapped view the "…" and the closing line take a row below where they don't fit after the text. `CodeEditorClasses` has the new `foldTail`. Folds that aren't tailed stay as they were (#374, #371).

**Fixed:**

- In a side-by-side diff that reads from right to left, scrolling one side sideways moves the other too, and `CodeEditorComponent.scrollSidewaysTo` takes positions below 0. In either direction, a side no longer goes back to an earlier position when a wider range is laid out during its own scroll (#364, #354).

## 0.0.22

The seven packages over CONTEXT 0.0.24, the kit 0.0.140 and `@noldova/diff` 0.0.4.

**Contract changes:**

- On Windows and Linux, Ctrl+Up and Ctrl+Down scroll one line. They no longer go to the start and the end of the file, and Ctrl+Shift+Up and Ctrl+Shift+Down no longer select to there. Ctrl+Home, Ctrl+End and their Shift forms still do. An app that wants the earlier keys binds them in `CodeEditorRegistries` (#358, #356).
- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, as their peer from 0.0.140, below 0.1.0, in place of from 0.0.137 (#352, #351).

**New:**

- **An editor can show what lies behind it:** `CodeEditorComponent`, `DiffEditorComponent` and `MergeEditorComponent` have the new input `transparent`, off by default. An app sets it on an editor that fills a view, whose own color then shows. The colors of changes, the selection and found words stay, and code scrolled sideways ends at the edge of the line numbers (#355, #353).
- **Scrolling with the keyboard:** `editor.scrollLineUp`, `editor.scrollLineDown`, `editor.scrollPageUp` and `editor.scrollPageDown` scroll by a line or a page and leave the cursor and the selection where they are. Their keys are Ctrl+Up, Ctrl+Down, Alt+PageUp and Alt+PageDown, and on Mac Ctrl+PageUp, Ctrl+PageDown, Cmd+PageUp and Cmd+PageDown. The two sides of a diff scroll together (#358, #356).
- **A block of code folds to its first line:** `CodeFold` takes `headed` and `markColor`. The line before a headed fold stays in view with the toggle on it and a "…" at its end, in the mark's color when one is given. `toggleLine` tells which line shows the toggle, and `CodeEditorClasses` has `foldClosed`, `foldMark` and `foldMarked`. The cursor never stands in the hidden lines, and a find or an edit that leads into them asks the owner, through `foldToggle`, to open the fold. For this `ICaretRows` in the core has the new optional method `standOf`. Folds that aren't headed stay as they were (#360, #357).

**Fixed:**

- In a diff, the side being scrolled no longer loses steps to the other side's late scroll event, and the first key after a restored place is no longer pulled back (#358, #356).
- A narrow diff in the automatic layout opens with one column at once. It could show two sides for its first frame (#348, #336).

## 0.0.21

The seven packages over CONTEXT 0.0.24, the kit 0.0.137 and `@noldova/diff` 0.0.4.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, as their peer from 0.0.137, below 0.1.0, in place of from 0.0.133 (#332).
- `CodeEditorComponent.focus()` no longer scrolls, neither the view nor the page around it. An app that relied on it to show the caret or the editor scrolls there itself (#338, #335).

**New:**

- **The strength of the code on macOS is an app's choice:** `CodeEditorComponent`, `DiffEditorComponent`, `MergeEditorComponent` and `CodeTextComponent` have the new input `textStrength`, of the new enum `CodeTextStrength`. `Strong` draws the code, the text being composed, and the line numbers and signs at the system's usual strength, and applies at once. The code looks as before unless an app chooses `Strong`: the default is `Thin`. Windows and Linux ignore the input (#339, #342, #345, #337, #341, #343).

**Changed:**

- The normal arrow shows over the whole column of the line numbers, change signs and folds, also below a short text's last line, in place of the text pointer. What can be clicked there keeps its pointer, and a drag that began in the code keeps the text pointer (#344, #340).

**Fixed:**

- **The first click into a scrolled file** lands where the pointer is, and the view stays there. Before, the view jumped back to the old caret, and the click hit the line that was under the pointer after the jump. A drop, a closed find bar, and a diff's or a merge's step to another change or conflict no longer jump back either (#338, #335).
- A caret or selection added with Alt above the last one stays in view while it's made (#338, #335).
- A drag ends only when the left mouse button is released. Before, releasing another button ended it, and dropped text that was being moved (#344, #340).

## 0.0.20

The seven packages over CONTEXT 0.0.24, the kit 0.0.133 and `@noldova/diff` 0.0.4.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, 0.0.133 or later as their peer, in place of 0.0.126 (#313).
- When an edit made outside the view moves its selections, the code view tells it through the new output `selectionsFollow`. `selectionsChange` tells only what is done in the view or by `select`, once per edit (#322, #317).
- With several carets, a merge's toolbar and keys, and a diff's current change, go by the last caret, the one the view keeps in sight (#322).

**New:**

- **The find bar has a new layout:** match case, whole word and regular expression stand inside the find field, and the number of matches has a place of its own, so nothing moves while it changes. A button at the start opens the replace row, Escape closes the bar from any of its controls, and an editor of 20rem still shows every button (#328, #327).
- **Find in selection:** the search and Replace all can keep to the selected part of a line, or to the lines of a longer selection. A match counts only when all of it is in there, so Replace all changes nothing outside it. `SearchScope` is new in `@noldova/code.editor`, and `SearchResults` takes one as an optional third argument (#328, #327).
- `TextDocument.revert`, `TextChange.map` and `EditorSession.follow` take a change back, tell where a position is after a change, and move a session's selections with one (#322). `MergeConflict` tells what was chosen for it, with `choice`, `chosenSuggestion`, `choose` and `chooseSuggestion` (#324).

**Fixed:**

- **Undo in a merge** puts every conflict back where it was. Before, after a deletion over several conflicts was undone, taking a side for one of them replaced the whole result (#322, #315).
- The caret stays at its text when text above it changes from outside the view, such as by taking a side in a merge (#322, #317).
- **Replace with a regular expression** finds the match again in its whole line, so a pattern with look-ahead, look-behind or alternatives replaces what it found (#323, #319).
- Pasting something that holds no text, such as a picture, keeps the selected text (#323, #316).
- Next and previous change step on from a change past a side's last line, in place of finding it again (#324, #318).
- A conflict with no base text and one empty side opens as unresolved (#324, #320).
- Enter, indenting and outdenting on a file's first line keep its byte order mark first and don't copy it (#324, #321).

## 0.0.19

The seven packages over CONTEXT 0.0.24, the kit 0.0.126 and `@noldova/diff` 0.0.4.

**New:**

- An app can open a diff where the person left it: the diff view tells its place with `place()`, and a later view of the same two texts opens there through its new `startPlace` input. For one code view there are `place()` and `showPlace()` (#303, #302).
  A place names a line, not pixels, so it holds with another font size, width or wrap, side by side or inline. One that no longer fits is dropped quietly.
- `DocumentDiff.startFrom` shows a place's changes until the texts are compared, so nothing moves when the comparison ends. An app applies a change, such as to stage it, only once the diff's `pending` is false (#303, #302).

## 0.0.18

The seven packages over CONTEXT 0.0.22, the kit 0.0.125 and `@noldova/diff` 0.0.4.

**New:**

- `HighlighterRegistry.prepareAsync(language)` prepares a language before its first file opens, for an app that knows the languages of its next files, such as from a list of changed files. On Windows, a page's first short diff then has its colors after about 80 ms instead of 270 to 280. Nothing calls it by itself (#293, #284).
- `ColoringScope`: a view that hosts several code views provides it, and they get their first colors in the same frame. The diff and merge editors provide it (#290, #289).

**Fixed:**

- Both sides of a diff, and the panes of a merge view, get their first colors in the same frame, also when they switch to another file. Before, at a language's first use, one side could show a frame in color while the other was still plain (#290, #289).

## 0.0.17

The seven packages over CONTEXT 0.0.22, the kit 0.0.125 and `@noldova/diff` 0.0.4.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, 0.0.125 or later as their peer, in place of 0.0.123 (#286).
- The packages need the packages of `@noldova/context` from 0.0.22 instead of 0.0.21 (#286).
- While a view switches documents, for 250 ms at most, a selector that finds lines in the page by `CodeEditorClasses` also finds the old document's lines, after the view's own. `:not([inert])` on the scroller leaves them out (#281).
- `TokenCache.prepare(lines, hasTime)` is new: it gets the tokens of lines about to be drawn ready, a line at a time (#281).

**Changed:**

- Opening a highlighted file or diff no longer blocks the window while its first screen is colored: the longest block for a page's first large file fell from 170 to 53 ms on Windows. In exchange the first screen can show a frame later, and a page's very first diff shows up to about three frames (51 ms) later, once per page. The first time a language is used, a newly opened view stays empty for up to 4 frames longer, and a large diff can show plain for up to 3 frames before its colors come (#281, #76, #284).
- A view that switches to another file keeps the old one in view until the new one is colored (#281, #76).

## 0.0.16

The seven packages over CONTEXT 0.0.21, the kit 0.0.123 and `@noldova/diff` 0.0.4.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, 0.0.123 or later as their peer, in place of 0.0.118 (#264, #269, #276).
- The packages need the packages of `@noldova/context` from 0.0.21 instead of 0.0.20 (#271).
- `AppliedEdit` has two new members, `oldLength` and `length`, which cost nothing to read (#272).

**Changed:**

- Wrapping lines no longer blocks the window on very large files, and typing in a wrapped file stays fast (#267, #73).
- Deleting most of a very large file, and undoing it, no longer blocks the window (#272, #73).
- Pasting very many lines, and a search with millions of matches, block the window for less time (#278, #277).
- The comparison no longer stops the window for seconds after a replace all with thousands of places (#265).

**Fixed:**

- Undoing a deletion that left a lone CR before an LF puts back the same lines (#274).

## 0.0.15

The seven packages over CONTEXT 0.0.20, the kit 0.0.118 and `@noldova/diff` 0.0.4.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, 0.0.118 or later as their peer, in place of 0.0.110 (#246, #248, #250, #252, #254, #256).

**Changed:**

- Replace all, indenting many lines and typing at many carets no longer block the window for seconds to minutes in a large file. Replacing 40,000 matches in 100,000 lines took 119 s on an Apple silicon Mac and now takes 0.2 to 0.3 s. The text, the carets, the count of matches and the one undo step stay the same (#258, #73).

**Fixed:**

- Lines below a new comment no longer keep their old colors when the person types on in the comment's first line (#258, #260).

## 0.0.14

The seven packages over CONTEXT 0.0.20, the kit 0.0.110 and `@noldova/diff` 0.0.4.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, 0.0.110 or later as their peer, in place of 0.0.103 (#223, #232, #240). An app that names `@angular/cdk` moves it to 22.3.5, which that kit needs.

**Changed:**

- The bars take the kit's one row size, 1.5rem, in place of sizes of their own, and what a click reaches is no smaller than before (#240):
  - `@noldova/code.editor.angular`: the find bar's icon buttons are as high as the fields beside them.
  - `@noldova/code.editor.merge.angular`: the buttons for the previous and the next conflict are as high as the buttons beside them.
  - `@noldova/code.editor.diff.angular`: a side's header is as high as a row, above its edge, and grows when its text needs more.

## 0.0.13

The seven packages over CONTEXT 0.0.20, the kit 0.0.103 and `@noldova/diff` 0.0.4.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, 0.0.103 or later as their peer, in place of 0.0.86 (#206, #209, #211, #213, #217, #221), and Angular 22.3.4 or later, in place of 22.3.3 (#217).

**Added and changed:**

- `@noldova/code.editor.angular`: the editor's new `wrap` input, off by default, gives a line wider than the view several rows in place of a sideways scroll. A line breaks after a space where it can, its number, sign and buttons stay on its first row, and its colors cover all of its rows. Up, Down, Page Up and Page Down move by rows, Home and End go to the whole line's ends, and copied text gets no added line breaks. Turning it on or off, or another width, keeps the text at the top of the view (#224).
- `@noldova/code.editor.diff.angular`: the diff view's new `wrap` input, off by default, wraps both sides, or the one column of an inline diff. Side by side, each pair of lines takes the rows of its taller side, so the sides stay level (#224).
- `@noldova/code.editor.angular`: for a host that lays two editors side by side, the new `wrappedLines` says how many rows each wrapped line's text takes, the new `leastRows` input sets how many rows a line takes at the least, and the new `releaseTop()` method lets go of the text the view keeps at its top (#224).
- `@noldova/code.editor`: the new `EditorSession.caretRows`, null by default, takes an `ICaretRows`, a new interface, by which `moveLines` moves the carets by a view's rows in place of the document's lines (#224).

Turning `wrap` on, or another width with it on, reads the whole document. Lines with characters outside the common alphabets, such as emoji, are measured row by row, which took 1.9 seconds for 10,000 long lines on a test machine.

## 0.0.12

The seven packages over CONTEXT 0.0.20, the kit 0.0.86 and `@noldova/diff` 0.0.4.

**Changed:**

- `@noldova/code.editor.diff` and `@noldova/code.editor.merge` depend on `@noldova/diff` 0.0.4, in place of 0.0.3. A diff view pairs a reworked block's alike lines as before, but where two ways to pair them are as good to within a billionth it can take the other one.

## 0.0.11

The seven packages over CONTEXT 0.0.20, the kit 0.0.86 and `@noldova/diff` 0.0.3.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, 0.0.86 or later as their peer, in place of 0.0.85 (#188).

**Changed:**

- `@noldova/code.editor.diff`: the rule that pairs a reworked block's alike lines is now `LineMatcher` of `@noldova/diff` 0.0.3, so another package can pair lines as the diff view does. The pairs are the same as in 0.0.10 (#194).
- `@noldova/code.editor.diff` and `@noldova/code.editor.merge` depend on `@noldova/diff` 0.0.3, in place of 0.0.2 (#194).

## 0.0.10

The seven packages over CONTEXT 0.0.20 and the kit 0.0.85.

**Contract changes:**

- `@noldova/code.editor`: `IDiffAlgorithm` no longer has `characters`, so a host's own algorithm needs only `lines`, which now also gets the words and signs of a change. `@noldova/code.editor.diff`: `DefaultDiffAlgorithm.characters` is gone with it (#171).
- `@noldova/code.editor.diff`: whitespace at the start or end of a line is no change unless `DocumentDiff.showsWhitespaceChanges` is true. The lines between two changes, and those in `unchangedRegions`, can then differ there, so a host that edits, copies or stages text takes each side's own lines, never one side's for the other's (#170).
- `@noldova/code.editor.diff.angular`: `DiffEditorSettings.all` now also holds a `Setting<boolean>`, so its type is wider (#170).
- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, 0.0.85 or later as their peer, in place of 0.0.83 (#180).

**Added and changed:**

- `@noldova/code.editor.diff`: a block moved a level deeper shows only the lines whose text changed. `DocumentDiff.showsWhitespaceChanges`, false by default, brings the other lines back and compares again, and `hidesOnlyWhitespaceChanges` says when the two texts differ only in such whitespace (#170).
- `@noldova/code.editor.diff.angular`: the new `diff.showWhitespaceChanges` setting, off by default, does the same for the view. With it off, a diff of two texts that differ only there shows "Only whitespace at the start or end of lines changed." above its panes (#170).
- `@noldova/code.editor.diff`: a changed line marks whole changed words and signs, in place of pieces of words, and never whitespace on its own. Japanese, Chinese and Thai text is split into its words, and an emoji of several characters is one sign. Two changed ones with nothing, one space or one sign between them share a mark, and a line with more than half of its words and signs changed shows its line color alone (#171, #176).
- `@noldova/code.editor.diff`: a reworked block pairs the lines that share more than half of their words. `LineChange.anchors` holds the pairs, each a new `LineAnchor`, and `LineChange.sections` is the block split before each of them. `LineChange` takes the anchors as an optional last argument. A change of more than 40,000 pairs of lines, or of more than 20 million words to compare, is left whole (#176).
- `@noldova/code.editor.diff.angular`: side by side, the paired lines of a reworked block stand on the same row, with blank rows where one side is shorter, in place of all blank rows at the block's end. Every row of a change, blank ones too, shows its buttons and belongs to the current change's outline (#176).

## 0.0.9

The seven packages over CONTEXT 0.0.20 and the kit 0.0.83.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, 0.0.83 or later as their peer, in place of 0.0.68, and Angular 22.3.3 or later, in place of 22.3.2 (#166).

**Added and changed:**

- `@noldova/code.editor.diff.angular`: while either text is empty, as for a new or a deleted file, no line and no character has an added or removed background. The edge stripe, the line number's color and the header's count stay. A file that gets its first lines or loses its last one follows the same rule, and a diff of two texts that both have lines draws as before (#173).
- `@noldova/code.editor.diff.angular`: the two sides of a side-by-side diff scroll sideways together, by wheel, trackpad, scrollbar or a caret moved past the edge. A shorter side shows empty space rather than stopping the other, and a fold's "Show n unchanged lines" label stays in view (#163).
- `@noldova/code.editor.diff.angular`: the unchanged-lines band and the hatched filler run unbroken across the gutter, and the filler's stripes also draw in forced colors (#163).
- `@noldova/code.editor.angular`: the editor's new `sidewaysScroll` output gives the sideways scroll position after a scroll that moves it, and its new `scrollSidewaysTo(left)` method scrolls the view there. Its new `ownSidewaysRange` says how far its own lines scroll, and the new `sidewaysRange` input sets how far it scrolls at the least, over empty space (#163).

## 0.0.8

The seven packages over CONTEXT 0.0.20 and the kit 0.0.68, as in 0.0.7.

**Added and changed:**

- `@noldova/code.editor.diff`: `DocumentDiff` takes an optional fifth argument, `missingSide`, which names a side that doesn't exist, as for an added or a deleted file, whose document is then the empty text. Such a diff runs no algorithm: it has one change holding every line of the other side but a last empty one, and no line of the missing side, and it follows edits the same way. It throws the new `MissingSideNotEmptyException`, which names the side, when the side named missing has text (#138).
- `@noldova/code.editor.diff.angular`: the diff view shows a diff with a missing side as the other side alone, in any layout: one pane with that side's own line numbers, every line of the change marked, no row from the missing side, and the action strip there. With `headers`, its one header gives that side's count only, and a change is announced by that count. `inline` is false for such a diff. A diff of two texts draws as before (#138).

## 0.0.7

The seven packages over CONTEXT 0.0.20 and the kit 0.0.68.

**Contract changes:**

- `@noldova/code.editor.angular`, `@noldova/code.editor.diff.angular` and `@noldova/code.editor.merge.angular` take the kit, `@noldova/ui.components.angular`, 0.0.68 or later as their peer, in place of 0.0.57, for its compact tab actions and its diff line tokens.

**Added and changed:**

- `@noldova/code.editor.angular`: `CodeGutterMarker` takes an optional `edge`, a color for a 0.1875rem stripe at the gutter's start, and `colorsNumber`, which colors the line's number with the sign's color.
- `@noldova/code.editor.angular`: a strip of per-row actions at the gutter's start, with the editor's `actionStrip` input and `gutterAction` output and the new `CodeGutterAction`, `CodeGutterActions` and `CodeGutterActionEvent`. A marker's `actions` show while the pointer is on its row, or on any row whose marker names them as its `group`, while a button has the focus, or when the marker shows them. `CodeSpacer` takes an optional `marker`, so a blank row can carry actions.
- `@noldova/code.editor.diff.angular`: a changed line is marked by its number's color and a stripe at the gutter's start, in place of a +/− sign, and a fold reads "Show n unchanged lines".
- `@noldova/code.editor.diff.angular`: the `actions` input, an `IDiffActions` that gives each change its `DiffAction`s, and the `action` output, a `DiffActionEvent`, put a change's actions in the modified side's strip, shown while the pointer is on any of its rows. The change that holds the caret is the current one: it shows its actions, its strip cells and lines take the current change's colors, and `currentIndex` and `changeCount` let an app show "Change n of m". `bars` and `barAction` are unchanged.
- `@noldova/code.editor.diff.angular`: the `headers` input draws a header over each side, with its label, its removed or added line count, and "editable" where the side takes edits.

## 0.0.6

The seven packages over CONTEXT 0.0.20.

**Added and changed:**

- `@noldova/code.editor.angular`: a text-only view, as `noldova-code-text` shows, fills a host taller than its text, so its sideways scrollbar sits at the host's bottom edge rather than right under its last line. A host sized by its content keeps its text's height plus the block insets, and a height-limited host still scrolls as before.

## 0.0.5

The seven packages over CONTEXT 0.0.20.

**Added and changed:**

- `@noldova/code.editor.angular`: a text-only view, as `noldova-code-text` shows, insets its text inside its own scroller. `--nol-code-editor-inset` sets the space on both inline sides, and a new public custom property, `--nol-code-editor-block-inset`, sets the space above and below; both default to 0 in text-only mode, so a view that sets neither draws as before. The selection, caret, input, find matches and changes start at the same inset, and the scroll range covers both insets, so the end of the text scrolls into view above the bottom inset. A host that drew the text in a padded box sets the insets on the view and drops its own padding and overflow, so the scrollbar meets the box's border.

## 0.0.4

The seven packages over CONTEXT 0.0.20.

**Contract changes:**

- `@noldova/code.editor.merge.angular`: `MergeEditorComponent.resultChange` emits the result's version, a `number`, the `version` of the result's `TextDocument`, instead of the result's text; an app reads the text with `result()` when it needs it.
- `@noldova/code.editor.angular`: `noldova-code-text` is a read-only, text-only `noldova-code-editor`; its `nol-code-text-line` elements and `nol-code-text-token-*` classes are gone, so an app that styled them styles the editor's tokens instead.
- `@noldova/code.editor.diff.angular`: an app gives its diff worker with `DiffWorker.provide`, from a worker file of its own whose only work is `DiffWorkerHost.serve(self)`, and gives `inject(DiffWorker).runner` to each `DocumentDiff`; `DiffWorker.create()` works only where the package's own source is built, since an app's build doesn't bundle a package's worker.

**Added and changed:**

- `@noldova/code.editor.diff.angular`: a host draws its own bars at each change of the diff view, each with its own actions: the `bars` input, an `IDiffBars` that gives each change its `DiffBar`s, on either side, and the `barAction` output, a `DiffBarActionEvent` with the change and the bar a click was drawn for.
- `@noldova/code.editor.diff`: `DiffWorkerHost.serve(scope)` answers the default algorithm's line diff jobs in a worker; with no worker provided, or when it fails, the diff runs on the page and the console says so once.
- `@noldova/code.editor.angular`: a `textOnly` input on `noldova-code-editor` shows only the text, in its container's font, color and tab size, growing with the text up to its container's height; `noldova-code-text` uses it, so a long text draws only the lines in view and is selected, copied and found as in the editor.
- `@noldova/code.editor.angular`: highlighting in the background stops 1,000 lines past the view, through `TokenCache.advance`'s new `endLine` and the view's `viewEnd` and `viewEndRows`, and `BackgroundTicker.resume()` starts it again when the view moves on.
- `@noldova/code.editor`: `SearchResults.nextFound` and `previousFound` answer from the lines searched so far, so a new query, Find Next and Find Previous never search a large document at once.
- `@noldova/code.editor`: a document opens without finding its line starts, reads lines and ranges walking its chunks in order, and builds its text without joining it into a new string, so selecting all of a 10,000,000-line document and copying it holds the page far less.
- `@noldova/code.editor.textmate`: a tokenizer warms its grammars' patterns in slices before and after its first line, so the first highlighted screen no longer holds the page while they compile.
- `@noldova/code.editor.angular`: a scroll the browser hasn't reported yet is kept when the scroll ratio of a text taller than the browser's largest element changes.
- Every package takes CONTEXT's packages as peers from 0.0.20, `>=0.0.20 <0.1.0`, and the three Angular packages take Angular from 22.3.2, `>=22.3.2 <23.0.0`, and `@noldova/ui.components.angular` from 0.0.57, `>=0.0.57 <0.1.0`.

## 0.0.3

The seven packages over CONTEXT 0.0.18; their own API doesn't change.

- `@noldova/code.editor.angular`: a focused code view draws no outline around itself, and in forced-colors mode it keeps a Highlight outline as its focus cue; its caret blinks, shown and hidden for 500 ms each, stays solid for 500 ms after each change of the selection, stops when the view loses focus, and stays solid when the system asks for reduced motion.
- `@noldova/code.editor.angular`: a text taller than the browser's largest element, 30,000,000 pixels, scrolls to its last line: the view maps the scroll position to the text by the ratio of the two scroll ranges, and `scrollTo` and `scrollChange` stay in the text's own pixels.
- `@noldova/code.editor`: a 1,000,000-line document opens without waiting between its slices, background slices yield through a `MessageChannel` task, and a search counts its matches in a 1,000,000-line document in under a second.
- `@noldova/code.editor.textmate`: tokenizers share their grammars' compiled patterns.
- `@noldova/code.editor.angular`: the find bar searches its status slice only when the query or the text changes.
- Every package takes CONTEXT's packages as peers from 0.0.18, `>=0.0.18 <0.1.0`, and the three Angular packages take `@noldova/ui.components.angular` from 0.0.47, `>=0.0.47 <0.1.0`.

## 0.0.2

The seven packages over CONTEXT 0.0.17; their own API doesn't change.

- Every package takes CONTEXT's packages as peers from 0.0.17, `>=0.0.17 <0.1.0`, and the core, the diff model and the Angular package take `@noldova/context.threading` from 0.0.17 too, so an app installs CONTEXT 0.0.17 or later, below 0.1.0.

## 0.0.1

The first published version of the code editor's seven packages, released together at one version, over `@noldova/diff` 0.0.2.
The core, the diff model and the Angular package take `@noldova/context.threading` as a peer, beside the other CONTEXT packages.

- `@noldova/code.editor`: a chunked text model that opens and edits 1,000,000-line documents, transactions with grouped undo and redo, multiple selections, incremental search with replace, `LineSplit`, the tokenizer contract, the language, highlighter and token type registries, the diff algorithm contract, and background jobs whose runners, `IBackgroundRunner` and `SlicedRunner`, cancel through `@noldova/context.threading`'s `CancellationToken`: `runAsync` takes a `cancellationToken`, and a canceled run rejects with an `OperationCanceledException`; for a page, a worker or Node.
- `@noldova/code.editor.textmate`: highlighting from TextMate grammars through Shiki, with a tokenizer that resumes from each line's state and 33 default languages, registered through `TextMateContribution`, each replaceable by a host.
- `@noldova/code.editor.diff`: the comparison of two documents over `@noldova/diff`: changed lines and characters, unchanged regions, and changes kept in place while you type; disposing it cancels the diff still running.
- `@noldova/code.editor.merge`: the 3-way merge model, with per-conflict choices, undo, and files with conflict markers.
- `@noldova/code.editor.angular`: the code view, with search, highlighting, drag and drop and IME input, and a public decorations API of line backgrounds, character ranges, gutter markers, a closed set of inserted rows and folds, drawn in layers, with fold keys and six public custom properties for its type and gutter; a read-only code block; and `WorkerRunner`, which runs background jobs in a web worker and cancels through the same `CancellationToken`.
- `@noldova/code.editor.diff.angular`: the diff view, side by side or inline, diffing in a worker over 100,000 lines, with collapsible unchanged regions, drawn with the code view's decorations.
- `@noldova/code.editor.merge.angular`: the 3-way merge view, with per-conflict choices, merged files with conflict markers, and projected heads, drawn with the code view's decorations.
