# PeerMage

PeerMage is a browser app for reviewing academic papers. Open a PDF, mark passages or page areas, and organize comments in a review notebook. You can write a paper summary and recommendation, then export a commented PDF or a text summary. Projects are saved in your browser; a project JSON file lets you back up a review or reopen it later.

## Setup

You need Node.js and npm. From the project directory, install the dependencies and start the development server:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. PeerMage loads a sample PDF the first time you open it. To create a production bundle, run `npm run build`; to serve that bundle locally, run `npm run preview`.

## Basic usage

1. Choose **File → Open** to load a PDF, or open a saved PeerMage project JSON. You can also start with the sample paper.
2. Select text in the PDF to add a highlight or comment. For an area without selectable text, choose the **Highlight** tool and drag over the page. You can also choose a comment tool and click the page to place a mark.
3. Use the **Notes** tab to edit and filter comments. Add a **Paper summary** and **Overall recommendation** at the top of the review notebook.
4. Open the **Summary** tab to read or copy the grouped review. Use **File → Export commented PDF** or **Export text summary** to share it.
5. Choose **File → Save As** to save a project JSON that contains the PDF and review. Open that JSON in PeerMage to continue editing in another browser or on another device.

PeerMage restores the active project when you reload the same browser. Browser data can be cleared, so keep a project JSON for a durable copy.

## Review workflow

- Select words in the PDF to copy them or open an inline control for a highlight, comment, major comment, minor comment, typo, strength, weakness, or question. New text annotations keep the selected quote and text range. Line breaks in quoted PDF passages are joined into a single line in notes and exports.
- Choose an annotation tool and click the page to place a mark without selecting text. Major comments, minor comments, typos, and questions have distinct marks and notebook filters. Drag an area with the Highlight tool to mark a region without selectable text.
- Choose **View → Side by side**, **Document only**, or **Side panel only** to focus on the part you need. The layout is remembered in this browser. In side-by-side mode, collapse the notebook to give the PDF more room, or drag its left edge to resize it. The sidebar width is saved too. You can also focus the resize grip and use the left and right arrow keys. Fit width is the default and adjusts as the reader width changes. Zoom buttons and pinch gestures inside the PDF pane switch to manual zoom.
- Scroll through annotations inside the notebook without moving the PDF. The **Summary** tab shows only reviewer-written content: overall recommendation, paper summary, strengths, weaknesses, and the remaining comment types in review priority order. It omits page numbers and quoted passages. Use **Copy text** to take the review elsewhere.
- Use **Import text** in Notes or **File → Import comments** to paste a grouped review with headings such as `Strengths (5)` and `Major comments (4)` and `•` bullets. The dialog previews the parsed counts before import. Comments are added as paper-wide notes without removing existing notes; they link to the paper title in exported PDFs. Wrapped lines and backslashes at pasted line ends are accepted. Heading count mismatches are shown before import.
- Write a **Paper summary** and choose an **Overall recommendation** at the top of the Review notebook. The dropdown includes conference and journal decisions. Choose **Add general comment** to create a paper-level annotation without selecting text. Older freeform General comments are converted into one paper-level annotation when a review opens.
- The top bar shows compact counts for strengths, weaknesses, and highlights; the notebook uses that space for comments and notes.
- In **Notes**, choose **Bulk edit**, select notes individually or use **Select all shown**, choose a new type, and click **Apply**. Filtering and search let you select a subset; the change keeps each note's text and PDF location.
- In the note editor, choose **Record with transcript** to attach up to 60 seconds of audio and capture editable speech text. The paper's quick comment box opens this editor so you can choose transcription before recording. When on-device speech recognition is available, it is used automatically. Otherwise, explicitly enable the browser's speech service, which may send speech to that service, before recording. **Record audio only** saves audio without transcription; you can type the text afterward. Install an on-device language pack from the editor when the browser offers one. Saved notes include an audio player. Audio is included in the portable project JSON; the PDF and text exports include the transcript.
- Add related papers in the notebook by DOI or title using [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api), or choose a local PDF to extract its citation details. DOI and title queries go to Crossref; PDF files stay local.

## File menu and storage

The top menu bar groups actions under **File**, **View**, and **Window**. File has **Open**, **Close**, **Recent projects**, **Save**, **Save As**, and exports. Open accepts a PDF or a project JSON. **New project** opens another PDF, **Duplicate current project** creates a separate review of the same PDF with a copy of its notes, and **Rename current project** helps distinguish reviews. View controls the workspace layout, PDF zoom, and fit. Window shows or hides the notebook and opens its Notes, Summary, or Related tab. The Recent projects list switches between every locally saved project, with no six-item limit. Each project has its own PDF, notes, and related-paper metadata in this browser; the active project is restored on reload. Existing saved reviews are migrated into the project list. Closing a project leaves the workspace empty on the next reload. The related PDF file itself is not retained; only its citation details are saved.

**Save As** writes a self-contained project JSON through the browser's file picker when available, with a download fallback. **Save** updates that file after Save As. The JSON embeds the PDF bytes, annotations, and related-paper metadata. It is not an annotated PDF; opening the JSON in this app restores the PDF and comments. Older notes-only JSON files can still be imported when their matching PDF is open. Browser storage can be cleared by browser settings, so save a project JSON for long-term use.

The File menu also has **Export commented PDF** and **Export text summary**. Export commented PDF opens a settings dialog with independent switches for side notes, yellow PDF comment icons, the review appendix, colors, and passage highlights. The switches are remembered in this browser. Turning off side notes keeps the original page size and places enabled PDF comment icons beside the marked passage. Turning off colors renders the report in grayscale; yellow PDF comment icons remain yellow when enabled. Turning off passage highlights removes the shaded selection marks while keeping side-note underlines and connectors if side notes are enabled.

With side notes enabled, the PDF export reserves left and right margins on every paper page, including pages without notes. It places each numbered comment box on the side nearest its passage and connects the box to the underlined text. Nearby boxes are spaced apart, and long comments wrap without clipping. Page marks without a located passage use the right margin. Paper-level annotations without a selected passage, including questions, strengths, weaknesses, and general comments, connect to the title on the first page. Every line of the title is underlined without a shaded highlight. Side-note headings are plain text. Only appendix locations are clickable links: they focus the matching margin comment box. When side notes are off, appendix links point to the paper anchor instead, and enabled PDF comment icons sit beside their anchors. If the title cannot be identified in the PDF text, the link uses the upper center of the first page. Typo comments show `selected text: comment` in the margin, PDF popup, and appendix; the Summary tab shows only the reviewer comment. Standard PDF comment icons retain the full note and quoted passage for other comment types. The optional appendix uses the exported paper's page dimensions. It starts with the overall recommendation and paper summary, then flows annotations through two columns on pages wide enough for readable columns. Narrow pages use one column. It lists strengths, weaknesses, major comments, minor comments, general comments, questions, typos, and highlights. Each annotation shows its page and a short passage or approximate page area, and its number matches the margin box. The text export is a UTF-8 `.txt` file with the same grouped review shown in the Summary tab. Use the project JSON when you want to continue editing in this app.

Regenerate the sample PDF with `node scripts/create-sample.mjs`.
