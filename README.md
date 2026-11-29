# PeerMage

PeerMage is a workspace for reviewing research papers. Read a PDF, attach structured comments to passages, and turn your notes into a review you can share.

## What you can do

- Mark passages with highlights, comments, strengths, weaknesses, questions, and other review notes.
- Search and filter annotations beside the paper, then write a summary and recommendation.
- Export a commented PDF with notes in the page margins and a grouped review appendix.
- Save a portable project file with the PDF and its review.

## Screenshots

### Review workspace

![PeerMage workspace showing a sample paper and its review notebook](screenshots/workspace.png)

### Review summary

![PeerMage grouped review summary beside the paper](screenshots/summary.png)

### PDF export

The export places reviewer notes in both page margins and includes passage highlights.

![Exported paper page with reviewer comments on the left and right margins](screenshots/exported-paper.png)

![Exported review appendix grouped by annotation type](screenshots/exported-appendix.png)

Open the [PeerMage Feature Tour project](screenshots/feature-tour-project.json) in the app to explore the sample review.

## Run locally

You need Node.js 22 or newer.

```sh
npm ci
npm run build
npm run preview
```

`npm ci` installs the locked dependencies. Run it after cloning or when dependencies change. `npm run build` creates the production bundle; `npm run preview` serves it locally, usually at `http://localhost:3000`. PeerMage loads a sample paper on first launch. Choose **File → Open** to review another PDF, or **File → Save As** to save a project you can reopen later.
