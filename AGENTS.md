# AGENTS.md

Instructions for coding agents working in this repository.

## What this is

A jsPsych 8 online experiment («Spielregeln ohne Overload») for a bachelor thesis (ZHAW, supervised at ETH Zürich).
Participants read three board-game instructions in a 2 × 2 × 2 design (Kohärenz × Beispiel × Bild), answer
questionnaires, then do the SLS-Berlin reading test and a Word Span task. It runs on JATOS (DeSciL server, ETH);
DataPipe and GitHub Pages are alternatives. See [README.md](README.md) for the full flow, design and data columns.

## The ethics application is the source of truth

Structure, wording, items and order follow the approved Ethikantrag. Do not change participant-facing texts,
questionnaire items, the condition assignment (Youden Square) or the flow unless asked to, and when asked, keep
changes aligned with the Ethikantrag. Open points are marked with `[[double square brackets]]`; leave them in place
unless the content is provided.

## Layout

| File | Contents |
|---|---|
| `index.html` | Loads jsPsych + plugins from unpkg, `jatos.js`, then the study scripts |
| `js/config.js` | DataPipe ID, contacts, duration, `SPIELE`, `BEDINGUNGEN`, `YOUDEN`, time limits |
| `js/texte.js` | Consent, questionnaires, items, end page |
| `js/anleitungen.js` | Instruction images per game (8 versions each) and comprehension questions |
| `js/experiment.js` | Builds the timeline (`ablaufErstellen`) |
| `js/sls_saetze_beispiel.js` | Placeholder SLS sentences |
| `anleitungen/` | Instruction images (see `anleitungen/README.md`) |
| `tests/pruefen.js` | Self-test without a browser |
| `jatos/` | `study.jas` (JATOS study properties, fixed UUIDs: never change them) and `jzip_erstellen.py` (builds `dist/instructionoverload.jzip`) |

Plain browser scripts, no build step, no bundler, no npm dependencies. Load order in `index.html` matters: each file
defines top-level globals (`CONFIG`, `ANLEITUNGEN`, `VERSTAENDNISFRAGEN`, `TEXTE`, `SLS`) used by `experiment.js`.
`SLS` is declared with `var` on purpose, so that the optional `js/sls_saetze.js` (loaded after the example file) can
replace it. `jatos.js` only exists on the JATOS server; the 404 elsewhere is expected.

Platform logic in `js/experiment.js`: `AUF_JATOS` (is `jatos` defined) → submit CSV to JATOS; else `DATAPIPE_ID` set
→ DataPipe; else test mode with CSV download. Each trial carries `data.aufgabe`; the data analysis and the test rely
on these names.

Instruction images: `anleitungen/<game>/…`, registered per condition (1–8) in `js/anleitungen.js`. An empty list
shows a placeholder page. Games 11, 17 and 19 currently use one provisional version for all 8 conditions.

The comments in `config.js`, `anleitungen.js`, `texte.js` address the study author (a non-programmer) with «du» and
explain what to edit where. Keep that tone and keep editable values in those files, not in `experiment.js`.

## Rules

- **Never commit `js/sls_saetze.js`** (original SLS-Berlin sentences, licensed, git-ignored, uploaded only to JATOS).
  This repository is public.
- **Bump the version:** after changing any file loaded by `index.html`, increase every `?v=` number there and
  `STUDIEN_VERSION` in `js/experiment.js` (stored in the data as `studien_version`); all must match.
- **Language and style:** code identifiers, comments, UI texts and commit messages are in German, Swiss orthography
  (`ss`, never `ß`), quotation marks «…». Keep commit messages short and descriptive, like the existing history.
- **Form of address is deliberate:** the welcome page and the comprehension questions say «du», everything else
  says «Sie», as in the Ethikantrag. Do not unify it.
- **Privacy:** the raffle form (`VERLOSUNG_URL`) must stay separate from the study data; never pass the participant
  ID or any response to it. Participants under 18 are stopped without saving data.
- jsPsych stores scale answers starting at 0; keep that in mind when touching scoring or data columns, and update the
  data-column table in `README.md` if you add or rename columns.
- Keep `README.md` in sync when you change the flow, design, configuration or storage.

## Testing

```
node tests/pruefen.js
```

Checks the Youden Square balance and builds the timeline for all 8 groups with a stub jsPsych. Run it after every
change to `js/`. The test also pins concrete details (e.g. attention-check positions, number of Word Span trials,
expected correct answers for games 11/17/19, the SLS score with the placeholder sentences), so an intended change to
texts, items or config can require updating `tests/pruefen.js` too. If you add a jsPsych plugin, also add its global
to the stub list there.

In the browser: `index.html?test=1` (test mode, CSV download at the end), `&gruppe=N` for a specific sequence group,
`&schnell=1` to skip the 3-minute minimum reading time. `?debug=1` (also on a JATOS link, read via
`jatos.urlQueryParameters`) skips the reading time but saves normally, flagged with `debug = true`.
