# What's new in Diffy

Diffy cannot check for updates, so this page is where you find out what changed. Press `?` inside Diffy to see which version you have.

## 1.3.0

**Diffy now opens PDFs.** Drop in two PDFs, or compare a Word draft with the PDF you’ve been asked to sign. The whole app still fits in one file and works offline.

Diffy joins lines back into paragraphs and reads repeated headers and footers once. In one test, we compared a Word document with a 137-page PDF made from it. Diffy showed **9,186 changes** with the extracted text and **31** when we opened the PDF directly.

### Tables and forms

Diffy can now spot a $500 payment moving from Debit to Credit, even when a label spans two columns or a PDF has form fields above and below the table. In the comparison, a bar (`|`) separates table cells or a form label from its answer. Two slashes (`//`) mark a blank line inside a cell.

In PDF forms, Diffy matches checkboxes to their rows, keeps printed amounts beside them in their columns and shows when a field has been cleared. If a list or dropdown stores a code for a choice, you can see both the label and the code, as in **Accept (A)**. If the dropdown shows a different answer from the one it saved, Diffy puts the saved choice in square brackets.

**Double-check important amounts in the PDF.** In a printed form or a table with missing headings, Diffy can miss a move even when it reads every word.

If Diffy can’t read a symbol beside a price, it keeps the digits it can read. For a missing plus or minus sign, Diffy checks the PDF’s alternate text against the readable characters. It can also recognize simple drawn signs. If the drawing is unclear, a label such as `[sign #33?]` keeps different symbols distinguishable. Check the amount on the page Diffy names. Diffy can’t read words in pictures. When it detects missing text or can’t tell where a value belongs, it lists the pages to check in the editor, the results and the downloaded redline.

### Reviewing changes

- If only one draft has clause numbers, you can accept or reject them together as one **Numbering** change. Dates under a heading such as **Tenancy dates** stay separate even when there’s no blank line below the heading.
- Hover over a change to see **Accept** and **Reject** beside the line you’re reading. The card stays out of the way when you select text or point at blank space.
- After you reset your settings, `A` and `R` can no longer accept or reject a hidden change.
- In pasted tables, ⇥ marks a tab. You can accept a row move and reject a change to a payment’s sign, or do the opposite. The sign and amount stay in the same cell in Final and in both text downloads.
- If you edit either draft and a tab moves a value into a different column, Diffy clears the earlier decision and tells you. If `$500` in Debit becomes `$600` in Credit, you can review the amount and its new column together.
- Once you’ve decided every change, **Final** and both text downloads use the same paragraph breaks, regardless of your earlier choice for undecided changes.
- Diffy keeps both ends of bold or italic text together in Markdown, including when the emphasis moves or ends beside a web address.
- The category counts now include each change just once per category, even when two warnings explain it.

### Other fixes

- Diffy keeps the columns in nested Word and LibreOffice tables. It follows grouped headings in Word and counts repeated empty cells and cells that span several rows in LibreOffice.
- Diffy keeps tally marks such as `||` at the end of a table row. In PDF forms, a lone `|` above another answer marks an empty row. Diffy shows a bar you typed there as `\|`.
- You can review payments separately in pasted tables, even when several rows have the same label.
- Diffy shows when a Word link points to a different section of the same web page, including links saved as simple fields.
- Diffy flags a link that switches between HTTPS and HTTP even when the address you see stays the same. **Meaning only** also shows changes like `/Pay` to `/pay` in a web address.
- Long documents load faster in Chrome and Edge.
- If you open two files and one fails, Diffy tells you which one and what to try next.
- Diffy asks the browser to disable writing suggestions and automatic translation in both drafts.

## 1.2.3

Reviewing on a phone or tablet takes half the taps, and Compare returns to where you were reading. What Diffy finds is unchanged: every comparison gives exactly the result it gave before.

- **Review with one thumb.** On phones and tablets, and in a very narrow window, the change you are on now sits at the bottom of the screen with large Accept and Reject buttons, and the text above shows where it is. Decide it and the next open change comes up by itself, with the buttons in the same spot. They wait a moment whenever a change comes up, so a second tap can't decide one you haven't read. It used to take two taps for each change, the second on a card that stood in another place every time. (A tablet with room for the review panel beside the text shows that, as before.)
- **The next change comes with its card.** With the review panel closed, or in a narrow window, going to the next change brings up a card to decide it. The card often didn't come when the mouse rested on the text, the change was far away or its card was open already.
- **Undo takes you back.** After you press A or R, Ctrl+Z returns to the change it undoes, unless you have gone elsewhere since.
- **Compare keeps your place.** Go back to Edit, press Compare again, and the text is where you left it instead of at the top.
- **Changes hidden by filters.** Click one, press A or R, and Diffy goes on to the next change after it, no longer back to the first.

## 1.2.2

Diffy is faster with long texts, keeps your place, and moves more smoothly. What it finds is unchanged: every comparison gives exactly the result it gave before.

- **Long reviews react faster.** Switching a filter, "Accept shown", "Reject shown" and Undo used to draw the whole text and the whole list again. Now Diffy draws only the paragraphs that changed, and the part of the list you can see first. With two heavily edited drafts of about 12,000 words, switching a filter takes about a quarter less time, and the others about half. Comparing is about a quarter faster, and each comparison Diffy keeps takes about a quarter less memory.
- **Switching filters keeps your place.** The text used to jump, in a much revised one by more than a screen, because everything above your place grew or shrank. Now the paragraph you are reading stays where it is.
- **A move you accepted can be found again.** When its old place came first, choosing the move in the list or stepping to it with J and K didn't bring it into view. Its mark in the strip beside the text stood in the wrong spot, and could take the marks of other changes with it.
- **The page opens ready.** With a theme picked by hand that differs from your system's, Diffy showed the other one for a moment, and its icons came in late. On a slow connection it no longer says that it couldn't start while it is still loading.
- **Phones.** A message no longer covers the Compare button. Pulling the page down no longer reloads it, which would lose your texts, and tapping a text box no longer makes an iPhone zoom in. The review panel slides in and out.
- **Smaller things.** The ring fills up as you review. The list shows the next change below the selected one, and stays where it is when the filters change. Cards, menus and dialogs fade in, unless your system asks for less motion.

## 1.2.1

- **Opening a file while comparing.** If you pressed Compare before a file finished opening, a button for an old change could accept or reject a different one in the new text. Diffy now refreshes the whole review together. A slow file or paste can no longer replace a newer edit in the same box. When two files finish opening together, you can still see how many decisions were cleared and undo each replacement in turn.
- **Reviewing by keyboard.** Tab to a change or click one of its buttons and A, R and U act on that change. The focus follows you as you move through the list. A floating card only shows shortcuts that work on it. Tab from the text still takes you to a group offer when there is one. Clear decisions comes later in the tab order.
- **Hidden changes.** Inline now shows the wording Final will use for changes hidden by filters. When you finish reviewing the visible changes, Diffy tells you how many hidden changes still use the original or revised wording. Closing a hidden change’s card also clears its selection, including when you press G on a hidden move.
- **Copying from Inline.** If you kept a paragraph in its old position but accepted an edit inside it, copying the paragraph could leave out the edited words. Copy now keeps your wording whichever position you chose.
- **Starting another comparison.** Replace a draft and Compare opens in your last marked view, Inline or Side by side. Undecided changes start with the revised wording again. Undo and Redo bring back each draft’s choice, including when you use them in a text box. Typing within a draft keeps it.
- **Accept shown and Reject shown** ask before reversing an earlier decision and tell you how many decisions would change. This also applies to Shift+A and Shift+R.
- **Small screens.** In a short window you can scroll the whole Review panel to reach the last change and the buttons below it. Opening Review puts away the floating card and keeps Tab on visible controls. Tap a row on a phone to see it in the text.
- **Review messages** disappear when they no longer apply, so you won’t be asked to press a key again after moving on or offered a finished review after returning to Edit.

## 1.2.0

**Decide identical changes together.** If “Smith” became “Jones” in 30 places, click one to see how many more are still undecided. Choose **Next** to read another in context. Accept or reject one and Diffy offers to do the same for the other 29. It leaves earlier decisions alone. One Undo takes back the group and keeps your first choice.

By default, the offer appears for three or more matches, counting the one you just decided. You can change the minimum or turn it off in Settings.

The wording, capitals, spacing within a phrase and flags must match. For example, changing $10 to $12 stays separate from changing 10 days to 12 days. Additions, removals and moves stay separate too.

## 1.1.8

- **“Meaning only” shows who pays.** Change “The buyer pays $10” to “The seller pays $12” and Diffy flags both the change of payer and the amount. You can accept or reject each separately. It also flags a switch like “The customer pays the supplier” becoming “The provider pays the client”.
- **Two small words can change a promise.** Diffy now flags adding or removing “certain” or “knowingly”, as when “We don’t collect” becomes “We don’t knowingly collect”.
- **Switching filters clears outdated messages.** A message saying all shown changes were reviewed, accepted or rejected goes away when you change filters. A working Undo button stays.

## 1.1.7

**Undo in a message reverses only the action it describes.** If you pressed "Reject shown" when every visible change was already rejected, Undo could reverse an earlier decision, even one hidden by your filters. "Accept shown" and "Reject shown" now count only the decisions they changed and offer Undo only when something changed. Once you make another decision, the earlier Undo button disappears. This also applies to "Clear decisions".

## 1.1.6

Diffy is faster with long texts. Nothing you see changes: every comparison gives exactly the result it gave before.

- **Long texts are read much faster.** A text with many short lines, as plain-text books, emails and text copied from a PDF have, took far longer to read than its length called for: such a book took nearly two seconds just to read, before the comparison even began. Now it is read about six times as fast, and comparing two editions of it takes about a third of the time. A long text in whole paragraphs, as most Word documents are, is read about twice as fast.
- **Typing and comparing are lighter.** At each pause in your typing, Diffy counted the words of the box you typed in, then read that same text again to compare it. Now the comparison uses the reading it already has. With two texts of about 12,000 words, what Diffy does at each pause now takes about half the time.

## 1.1.5

A small fix to how Diffy keeps your decisions while you edit.

- **A decision you bring back stays on its change after you open a file with the same text.** Say you typed in a box and then opened a file, or pasted, holding exactly the text already in that box. A decision that Ctrl+Z or Ctrl+Y brought back afterwards could be dropped when you compared, with the message that it no longer applied. Now it stays on its change, as it did in 1.1.3.

## 1.1.4

A decision you made stays on its change when you edit the texts.

- **Accepting or rejecting a change sticks to that change while you edit.** After you edited a text in its box, Diffy found each change you had decided again by its words and the few words around it. Where the same edit appears more than once, as "10" → "12" in several clauses of a contract, a decision could quietly move to another of them, and the change you had decided was undecided again. The Final text then held something you didn't choose. Diffy now follows each change through every edit you type, by its place in the text. When it can't tell where a change went, as after you type a copy of a sentence right next to it, it says that the decision no longer applies instead of guessing. This was so in every version since 1.0.7.

## 1.1.3

Undo keeps more of your typing, a downloaded redline prints its flags, and Diffy uses less memory.

- **Undo keeps what you typed in the other box.** If you opened a file into one box, pasted into it or cleared it, and then typed in the other box, Undo put both boxes back as they were. Your typing disappeared until you redid it, and a Swap then lost it for good. Now Undo puts back only the replaced text. Where Undo brings back, or takes away, changes you had accepted or rejected, it still puts both texts back as they were, so that each decision is on the very change it was made on, and Ctrl+Y brings your typing back.
- **A downloaded redline prints its yellow flags.** Printed with the browser's usual settings, which leave out background colours, the redline file lost its flag marks and its red and green shading. Now it keeps them, as Diffy's own Print always did.
- **Diffy uses less memory, and typing in a long text is lighter.** Each comparison Diffy keeps for Undo takes about 14 % less memory, and a pause in your typing no longer counts the words of the other box again.

## 1.1.2

Four small fixes to Undo and to the notes around Compare.

- **Ctrl+Z no longer switches a setting back on its own.** With nothing compared yet, bringing back a replaced text with Ctrl+Z, or with the message's Undo, also quietly put a comparison setting such as Paragraphs back to what it was before. Now Ctrl+Z changes a setting only to undo a switch you made.
- **Diffy uses less memory over a long session.** So that Ctrl+Z could bring an earlier text back, Diffy kept its whole comparison in memory, even when you hadn't decided anything on it, so a tab used for one file after another kept growing. Now it keeps just the texts and compares them again if you go back. Comparisons you made decisions on are still kept whole, as before, and so is the one in place when you switch a comparison setting.
- **"Press Compare to see what changed." goes away once you press Compare.** After "Try an example", the note stayed on the results screen for a few more seconds. When the example replaces your own texts, its note now just says "Loaded the example.", with the Undo button.
- **"Large texts: press Compare" no longer shows up beside short texts.** After you compared long documents, loading the example or another short text showed that note in place of what a comparison would find.

## 1.1.1

"Try an example" puts the example's two drafts in the boxes, so a first look shows where your own texts go. Ctrl+Z brings back a text that the example, a file, a paste or Clear replaced.

- **"Try an example" fills the two boxes, and Compare shows what changed.** The button used to jump straight to the comparison, so a first look never showed where the two texts go. Now the example's two drafts appear in the boxes first. A link to the example (an address ending in `#example`) still opens straight onto the comparison.
- **Ctrl+Z brings back a text that the example, a file, a paste or Clear replaced.** The message's Undo always did, but with nothing decided yet, Ctrl+Z said "Nothing to undo.", and with the cursor in the box it did nothing at all. Now Ctrl+Z brings the text back too, also with the cursor in the box until you type there, and Ctrl+Y puts the new one in again.

## 1.1.0

Diffy opens LibreOffice and OpenOffice documents, and copying the final text by hand keeps its invisible marks and no-break spaces.

- **Opens LibreOffice and OpenOffice documents.** You can now drop or open an `.odt` file, the kind LibreOffice and OpenOffice save, without saving it as a Word file first. Diffy reads it the way it looks when opened, as it does a Word file: tracked changes as if they had all been accepted, hidden text and comments left out, a table row by row, footnotes and endnotes numbered and listed at the end, headers first and footers last. Struck-through words and the address behind a link are shown, so a link that quietly points somewhere new is flagged.
- **Copying the final text by hand keeps its invisible marks and no-break spaces.** Diffy shows invisible characters as small yellow badges with their names, such as the direction marks often found in Hebrew, Arabic and Persian text. In the Final view the badge took the place of the character, so selecting the text and copying it gave the name, for example "RLM", instead of the invisible mark. The browser's own copy also turned each no-break space, the kind that keeps "§ 5" or "10 000" together on one line, into an ordinary space. The Copy and Download buttons were always exact. Now Diffy copies the selected text itself, so copying by hand keeps both. Copying from Inline or Side by side keeps the invisible characters too, where it used to drop them.

## 1.0.10

Three fixes: deleting all of a box's text tells you what happened to your decisions, Ctrl+Z in the box brings them back, and an emoji with a second skin tone is flagged again.

- **Deleting all of a box's text tells you what happened to your decisions.** If you selected all of a text and pressed Delete, or cut it, your accept and reject decisions were cleared, but the message that says so, with its Undo button, vanished at once. Now the message stays, and its Undo button brings back the text and every decision.
- **Ctrl+Z in a text box brings your decisions back too.** Replacing or deleting all of a box's text clears your decisions, since they were made on the old text. Pressing Ctrl+Z with the cursor still in the box brought back the text, but not the decisions: they stayed lost unless you pressed the message's Undo button, or Ctrl+Z outside the boxes. Now, when Ctrl+Z in the box brings back the texts your decisions were made on, they come back too, and a message says so. Redo in the box (Ctrl+Y) clears them again, with the same message and Undo button as before.
- **A second skin tone is part of its emoji.** A thumbs-up given a second skin tone was read as a punctuation mark, with no flag, so "Meaning only" hid the change. It is a changed emoji again, flagged under Tone, as before 1.0.7.

## 1.0.9

A clause taken out whole is flagged like any other edit, and the browser is asked not to remember your texts.

- **A sentence added or taken out whole gets flags, like any other edit.** Deleting "The tenant shall not sublet the flat." got no flag, while deleting only its "not" did, so "Meaning only" hid the deleted clause. Now a sentence or paragraph added or removed whole gets the flags its words call for: a "not" gone, a "must" or a "may", a figure, a date, a name, a link. One with none of those still has no flag, as anywhere else. In a much revised text you will see many more yellow dots and underlines, one on most added or removed paragraphs, and like any flagged edit those paragraphs count under their flags in the filters and in Insights, not under Added or Removed.
- **A power of ten is a figure.** "€10⁶" (a million) changed to "€106" was filed as typography, which the Default filters hide. A raised or lowered figure right after a figure now counts as part of the number, so the change is flagged. "m²" → "m2" is still typography.
- **No tick over hidden changes.** When the filters hide every change, the note above the text shows a tick only if the hidden changes are spacing and typography alone.
- **The browser is asked not to remember your texts.** Browsers remember what was typed into a page, to fill it in again when you come back to it or when they restore your tabs. Going to another page and pressing Back could bring both texts back that way. Diffy now asks the browser not to remember them. A browser may still keep the page you just left, texts and all, alive in its memory for a little while so that Back is instant; closing the tab ends that.
- **Writing assistants and translators are asked to stay out.** The boxes carry the markers that writing assistants such as Grammarly and LanguageTool honour, and your texts on screen and in the exported redline page carry the one that asks a browser's translator to leave them alone. No page can stop an extension that may read every site, so the privacy panel and the README now say so, and suggest a private window for a sensitive text.

## 1.0.8

Lines look the way they were written.

- **Line breaks show where the writer put them.** An address, a poem, a list, a title above its date, or a line break made in Word with Shift+Enter: Inline and Side by side used to run those lines together into one. Now each line stands on its own, as it does in Final, on paper and in the exported redline page. Text wrapped at a fixed width, such as an old email, is still joined into paragraphs.
- **One line in small letters is not a wrapped email.** A line such as "test123" typed under a title made Diffy read the whole text as wrapped at a fixed width, so the title showed as removed and added again, with false flags. Now it takes many lines that run to about the same width to look wrapped.

## 1.0.7

Fixes from two stress tests and two close reviews of the code. One new setting; nothing else to learn.

- **Old text files open right.** A file saved by an older Windows program could open with its accents turned into Russian letters: "Café" became "Cafй", and "€5" became "Ђ5". Western text now opens as it was written, and so do old Turkish, Polish and other Central European, Greek, Hebrew, Arabic and Russian files. A file with a few broken characters keeps the rest of its text as it was.
- **A new document starts a new review.** Put another text in either box (open a file, paste, load the example, clear a box), switch one of the three comparison settings, or press Swap, and your accept and reject decisions are cleared. Ctrl+Z, or the Undo button in the message that says so, brings back the texts, the setting and every decision. Before, a decision could carry over into a different document that shared a sentence with the last one, and rejecting one word of a moved paragraph, then switching off "Detect moved text", could drop the whole paragraph from the final text. Editing a text by typing still keeps your decisions, and each one stays with the change you made it on, even when the same change appears elsewhere in the text.
- **A name spelled one letter differently is flagged.** "Philip" → "Phillip" was taken for a typo fix. It is a changed name, also after "by" or "said": "Signed by Philip". A term a contract defines is still put right as a spelling fix: "the Tennant" → "the Tenant".
- **Two parties that change places are flagged** when they are written in small letters too: "the employer pays the employee" turned into "the employee pays the employer".
- **German.** German gives every noun a capital, and Diffy took those nouns for names. Now a name needs a capital word beside it, as in "Herr Müller" or "Anna Schmidt". A unit such as "5 Meter" is part of its figure, and "ß" written as "ss" is a spelling.
- **Fewer false flags.** "9 AM" → "9 PM" and "5 GB" → "5 TB" are a changed figure, not a changed name too. "On Fridays" → "on Thursdays" is a changed day, not a changed name. An emoji such as a family, or the flag of England, Scotland or Wales, changes as a whole, with no "hidden character" badges inside it. A line break copied from Word or a PDF reads as a line break.
- **Clearer descriptions.** "first" → "second" now reads that way, not "Added 'second'", and so does "Clause 8" → "Clause 9". "It's" → "It is" is one change, a contraction: you can no longer end up with "It's is". Bold turned into italics shows the word, "\*\*very\*\*" → "\*very\*".
- **Accept shown and Reject shown** now say how many changes hidden by your filters are still undecided.
- **Keyboard.** After Compare, Page Down, Space and the arrow keys scroll the text. A new setting switches off the one-key shortcuts (J, K, A, R and the rest), for people who use speech input. M goes back to the filters you had, not to Default. Hiding changes with the filters no longer loses your place.
- **The Rewrite threshold setting is gone.** It did nothing in most texts.
- **Smaller things.** The review panel shows how many changes you have reviewed once, in its ring, instead of twice. Printing leaves out the outline of the selected change. On a phone, Settings no longer squeezes its descriptions, and messages no longer cover the buttons. A long web address no longer runs out of its card. "100% similar" no longer shows next to a flagged change. Screen readers no longer announce changes your filters hide, and the results have a heading for them.

## 1.0.6

Exports you can rely on, and a truer reading of text that changed places. There is nothing new to learn.

- **The CriticMarkup export agrees with the Final text.** With some changes accepted, some rejected and some left open, the exported file could differ from what Diffy showed: a paragraph you kept and one still open could run together into one. Now taking every suggestion in the file gives exactly the Final text, and refusing them gives the text with those changes rejected.
- **CriticMarkup keeps indentation.** A suggestion at the start of an indented paragraph lost the indentation.
- **Two things that changed places.** When two list items or two paragraphs swap, either one can be called "the one that moved". Diffy now picks the shorter one, and a sentence that was edited where it stands is compared there. Before, a list with two items swapped and a third one edited could read as one bigger block, "moved & edited".
- **A section that moved takes its heading along.** Move a section with a one-word heading, and Diffy used to show the heading removed in one place, the text moved, and the heading added in the other. Now it is one move. If the heading was renamed on the way, that is an edit of its own inside the move.
- **Unrelated paragraphs come in two blocks.** When several paragraphs are taken out and others are put in their place, Diffy now shows the removed ones together, then the added ones. Before, they came one by one in turn, as if each old paragraph had turned into a new one. In the text itself, a removed paragraph and the one put in its place are now drawn as two paragraphs. They used to run together.
- **"Should I…?" is not a name.** A word in front of "I" was taken for a name, because "I" is a capital. So "Should I sign?" turned into "Must I sign?" was flagged under Names. It is now flagged under Obligation, where it belongs.
- **°C and °F.** "4 °C" turned into "4 °F" is flagged as a changed figure. Before, it was flagged as a changed name.
- **Smaller things.** A changed word order now shows the whole stretch it runs over: a "not" that went to another clause used to preview as "not → not". In a table row, a figure that changed next to a cell that was added is a change of its own. Bold turned into italics is called "Bold → italics".

## 1.0.5

Diffy was tried on two Word files full of planted traps. This version fixes what they showed. Word files are now read more fully, so the same two files can show changes that were invisible before.

- **Tables in Word files.** A table is now read row by row. Before, every cell was a paragraph of its own, and a row that moved could turn into false number changes on the row next to it.
- **More of a Word file is read.** Headers and footers. Words that are struck through, shown as `~~struck~~`. The address behind a link, shown as `[words](address)`, so a link that keeps its words but points somewhere new is flagged. Tick boxes. Equations. Page numbers in a header or footer are left out, because they change by themselves.
- **Names after a label.** "Landlord: John Smith" turned into "Landlord: Jane Doe" was not flagged. Neither was a short sentence made mostly of names. Both are now.
- **Dates after a dash or a colon.** "August–October" turned into "August–November" was not flagged, and neither was a month that opens a sentence. Short day names such as *Mon* and *Fri* are now read as dates when a figure or another date stands beside them.
- **Marks that carry meaning.** A box ticked or cleared (☐ → ☒), a tick turned into a cross, *≤* turned into *≥* and a grade going from *B−* to *B+* are now flagged. Before, they were filed as punctuation.
- **Hidden characters.** Invisible "tag" characters, which can spell out words nobody sees, are now flagged like other hidden characters. A hidden character inside a number no longer reads as a changed number.
- **Unrelated text is not "rewritten".** A paragraph taken out and a different one put in its place used to be one "rewritten" change, with flags such as "1923 → 6". Now it is a removal and an addition.
- **A line of figures.** When several figures in one line change, as in the row of a table or in "Version 1, February 1989", each is a change of its own.
- **Smaller things.** *10 000* written with a thin space is the same number as *10000*. Two hidden edits a word apart are two changes. An old `.doc` file, or a file locked with a password, gets a message that says what it is.

## 1.0.4

Fixes found by looking closely at the built-in example. There is nothing new to learn.

- **A move and the edits made on the way are decided apart.** A sentence that moved and was also edited used to be one change, so you could not keep the new order and refuse a new date. Now the move is one change and each edit inside it is a change of its own, with its own flag. Reject the move and the sentence goes back to its old place, its edits still there to accept or reject.
- **The "moved" tags say which way.** They read "moved to ↑" where the text was and "moved from ↓" where it is now. An arrow alone was read as the way the text went. Both tags are now blue in every view, the colour of moved text.
- **A "not" that moved is flagged.** "may not sublet … must repair" turned into "may sublet … must not repair" keeps every word, so it was shown as a harmless change of word order. Now it is flagged: the "not" applies to another word.
- **A hidden character inside a word** is shown as exactly that. Before, the word was split in two, which could raise a false flag: "today" with an invisible character in it read as a date removed.
- **The card's buttons.** "Go to the other end" is now a button like Accept and Reject, with its key (G), and no longer runs past the card's edge. G also works on the move whose card is open, as A and R do.
- **The privacy notes scroll** on a short screen, such as a phone: their last lines were cut off.
- **Smaller things.** A change's context starts with "…" only where text was cut. "Every shown change is reviewed" goes away when you undo a decision. Help no longer says the list of changes is "on the right", which it isn't on a narrow screen.

## 1.0.3

Diffy was tried on real documents: fifteen pairs of licence versions, forty Word files and two editions of a book. This version fixes what they showed. There is nothing new to learn.

- **Fewer false "Names" flags.** Words such as *You*, *Your*, *If* and *The* are no longer taken for names when a text writes them with a capital. Neither is a word shouted in capitals, as in *WITHOUT ANY WARRANTY*, the first word of a heading in Title Case, or the plural of the same word (*License* → *Licenses*).
- **"©" is not a change of tone.** *(c)* turned into *©* is typography and nothing more. The same goes for ® and ™.
- **Number words that are not figures.** *third* in "third party", *first* in "you first think" and a *MAY* in capitals are no longer flagged as changed numbers or dates.
- **A flag that was missing.** *thirteenth* → *fourteenth* was not flagged. Ordinals above *twelfth* now are.
- **Footnotes in Word files.** A sentence that ends with a footnote mark is now seen to end there, so sentences line up better. Add one footnote and Diffy shows one renumbering, instead of flagging every mark after it.
- **A contents page.** When page numbers shift, Diffy shows one renumbering, not a flagged number on every line.
- **A line break that becomes a paragraph break** is a paragraph split. Before, it could read as words removed in one place and a paragraph added in another.
- **Short lines.** A date line or a table cell that changed is "reworded", no longer a "rewritten sentence".
- **Two edits stay two.** "Pay 1,500 by 1 May" turned into "Pay 15,000 by 1 June" is now two changes, so you can accept one and reject the other.
- **Sturdier.** The underline of an accepted or rejected change is written in a form every browser understands. Opened from the website, the button at the top says "Private" instead of "Offline & private". A browser too old to open Word files now says so.

## 1.0.2

Diffy reads changes more accurately. There is nothing new to learn: the same two texts now give a truer picture.

- **A clause added to a numbered text.** Add one clause to a contract and every clause after it gets a new number. Diffy now shows one added clause and one renumbering, instead of flagging every number that shifted. A number mentioned in the text, such as "see Section 8", is still flagged when it changes.
- **A paragraph added among edited ones.** The paragraphs after it are no longer compared with the wrong partner, or shown as moved when they never moved.
- **Names and figures that change places.** "The Seller shall indemnify the Buyer" turned into "The Buyer shall indemnify the Seller" is now flagged. So is "5 on day 10" turned into "10 on day 5".
- **Spelling fixes are no longer a rewrite.** A sentence with several corrected words, or a text converted from British to American spelling, now shows each fix as a spelling change. Before, the whole sentence could be called rewritten.
- **More edits flagged.** *and* → *or*. A unit written out in words, such as *10 miles* → *10 meters*. The period of a rate, such as *per day* → *per week*.
- **Fewer false alarms.** A phone number that only lost its brackets or hyphens, *9am* → *9 am*, *Jan* → *January* and a corrected *Wendesday* are no longer flagged as changed numbers or dates. A corrected word such as *shoudl* → *should* is a spelling fix and nothing more.
- **Flag dots in the right place.** Side by side, each column now marks its own flagged changes, and the stray dot in front of unchanged words is gone. A flagged move is marked at its new place as well as its old one.
- **Copying from the page.** Copying from the side-by-side Original column no longer leaves out the changed words, and copying from the inline view no longer leaves double spaces.
- **Dropping a file.** While you drag a file over Diffy, the window now shows two halves, Original and Revised, so it is plain where the file will go. Before, one message covered the whole window, and it said "revised" even when the file was about to land in the original.

## 1.0.1

- **Try it in one click.** Adding `#example` to the end of Diffy's address opens it straight onto the built-in example.
- **Keep your own copy.** Diffy is made to be downloaded once and kept. When you use it online, it now says so and tells you where to get the file.
- **Links to Diffy look like something.** A link shared in a chat or a post now shows a title, a short description and a picture.
- **A clearer message when Diffy can't start.** It now names the likeliest cause: a browser that needs updating.
- **The licence, stated exactly.** GNU AGPL, version 3 only. What you export from Diffy is yours.
- Help now says where to find ways to support Diffy.

## 1.0.0

The first release.
