# Diffy

Diffy compares two drafts word by word and lets you choose which edits to keep. It runs in your browser, works offline and never uploads your drafts. It’s free and you don’t need an account.

**[Open Diffy](https://krulsenpai.github.io/diffy/)** · [Try the example](https://krulsenpai.github.io/diffy/diffy.html#example) · [Download for offline use](https://github.com/krulsenpai/diffy/releases/latest/download/diffy.html)

You ask an AI agent to move the sentence about a public meeting to the start of a paragraph. It sends back the whole report and says “Done.”

It moved the sentence. It also moved the meeting from **March 4** to **March 14**.

![Diffy comparing two drafts of the Lighthouse Proposal. The meeting announcement has moved to the start of the last paragraph. Inside it, 4 is crossed out in red and 14 is underlined in green.](screenshot.png)

Of the 14 other edits shown above, two change what the committee promised.

> The committee will **not** approve the funding ~~if~~ **unless** the community supports it.

In the original, community support guaranteed approval. In the revision, the committee can still say no.

[Try keeping just the move](https://krulsenpai.github.io/diffy/diffy.html#example). In the last paragraph, click the blue sentence and **Accept** the move. Open **Final** and set **Undecided changes** to **Reject**. The meeting stays on March 4 and the committee keeps its original promise.

## Compare your own drafts

1. Paste the first draft into **Original** and the edited copy into **Revised**. Or drop two files onto the page. Diffy uses the older file as the original.
2. Press **Compare**. Choose **Inline** to see edits marked in the text or **Side by side** to read both drafts together.
3. Click a change to **Accept** the new wording or **Reject** it and keep the original.
4. Open **Final** to check the result, then copy or download it.

By default, **Final** uses the revised wording for anything you skipped, including changes hidden by filters. Set **Undecided changes** to **Reject** to keep only the edits you approved.

To share the comparison, choose **Export** → **Download redline**. You’ll get a marked-up copy anyone can open in a browser. You can also print it or save it as a PDF.

## Reviewing a long document

Suppose a site adds one word to its terms of service.

> We do not **knowingly** collect personal information.

Diffy puts a yellow dot beside *knowingly* because it changes what the site promises. It also flags changes to numbers and dates and can spot look-alike words such as *liable* and *viable*.

Choose **Meaning only** to review flagged edits first. An important edit can still go unflagged, so choose **All** for a full review, including spacing and typography.

Diffy compares text in any language, but spelling checks and flags for words like *knowingly*, *not* and *must* work in English only.

If your editor renamed a character throughout a novel, click one replacement and choose **Next** to read the others in context. By default, if the same replacement appears at least three times, Diffy offers to apply your decision to the rest. **Undo** reverses the group and keeps your first choice.

Use `J` and `K` to move forward and back, `F` to jump to the next flag, and `A` or `R` to accept or reject. Press `?` for all shortcuts.

## Files

Diffy opens Word (`.docx`), LibreOffice and OpenOffice (`.odt`), PDF, plain text, Markdown and HTML files. For older Word files (`.doc`), copy and paste the text.

For `.docx` and `.odt` files, Diffy reads the text as if you’d accepted all tracked changes. It includes headers, footers, footnotes, endnotes and table text. It skips comments, hidden text and page layout.

In a PDF, Diffy reads the stored text and joins lines back into paragraphs. You can compare a Word draft with the PDF you’re asked to sign.

**Check where amounts and answers appear in the PDF.** A printed form can lose its field labels, and a table can leave out empty cells. Diffy names pages where it spots a problem, but a value can still move without the text changing. In the comparison, a bar (`|`) separates cells or a label and its answer. Two slashes (`//`) mark an empty line inside a cell.

Diffy can’t read words in pictures, and it won’t open a scan that holds no text. If a page has a large picture or letters Diffy can’t read, it names the page under your text and again above the results. “No differences” then says that it covers only what Diffy could read.

Diffy can flag changes to link addresses in `.docx`, `.odt`, PDF and Markdown files. In saved HTML pages, Diffy reads only the link text, so a change to the address alone won’t show up.

The **Download** button in **Final** shows whether Diffy will save plain text (`.txt`) or Markdown (`.md`).

## Privacy and offline use

To compare a confidential contract, [download `diffy.html`](https://github.com/krulsenpai/diffy/releases/latest/download/diffy.html) and double-click it. That file contains the whole app. You can disconnect from the internet before opening either document.

Even on the website, Diffy compares your drafts on your device. Your browser blocks Diffy from uploading them.

Your browser remembers your preferences. Diffy keeps no copy of your drafts or review, so **save the result before closing the tab**.

Your browser’s writing tools, AI assistants and extensions may still be able to read your text. If you know and trust yours, use Diffy as usual. If a draft is sensitive and you aren’t sure what yours can see, use a private window, where most of these are off. To open your downloaded copy there, drag `diffy.html` into the window.

Diffy never checks for updates. Press `?` to see your version, then check the [releases](https://github.com/krulsenpai/diffy/releases) or [changelog](CHANGELOG.md).

## Feedback and support

[Report a bug or suggest a feature](https://github.com/krulsenpai/diffy/issues/new/choose). Reports are public, so please use made-up text that reproduces the problem. [Report security issues privately](SECURITY.md).

Support for Diffy’s development through GitHub Sponsors and Buy Me a Coffee is coming soon.

## For the technically minded

Diffy lines up sentences before comparing the words inside them. That lets it follow edits across paragraph breaks and recognise a passage that moved even when someone edited it along the way.

### Check what stays local

Open your browser’s developer tools, clear the Network log and compare two drafts. The comparison makes no requests.

The page’s Content Security Policy sets `default-src 'none'`, `connect-src 'none'` and `form-action 'none'`. Only the inline script matching the SHA-256 hash in the policy can run. It writes only settings to `localStorage`.

The policy alone can’t stop a page from opening another web address. Diffy has no external links and no code that navigates to another site. Downloads use local `blob:` URLs.

The policy and script live in the same file. To check the whole download, compare its SHA-256 with the one on the [release page](https://github.com/krulsenpai/diffy/releases).

```sh
sha256sum diffy.html                    # Linux
shasum -a 256 diffy.html                # macOS
certutil -hashfile diffy.html SHA256    # Windows
```

### CriticMarkup

If your editor supports CriticMarkup, choose **Export** → **Download CriticMarkup**. Diffy applies your decisions and marks undecided changes as suggestions in a new Markdown file.

### Host or change Diffy

Serve `diffy.html` as a static file or enable GitHub Pages on a fork. After editing the script, update its hash so the browser will run it, then run the tests with Node.js.

```sh
node rehash.mjs
node --test tests/*.test.mjs
```

## License

[GNU AGPL, version 3 only](LICENSE) (`AGPL-3.0-only`). Copyright (C) 2026 krulsenpai.

If you host a modified version of Diffy for others, offer them the source code for that version.

**Your documents and exports are yours.** You may use, copy and share the Diffy styling included in exported redline pages without any conditions.
