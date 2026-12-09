# concrete-research

Interactive showcase for a multi-agent research pipeline on advanced concrete technology.

Static site: `index.html` + `app.js` + `styles.css`, no build step. All content is read at
runtime from `data.json` (`fetch('./data.json?v=<timestamp>')`), so the research pipeline can
update the page by committing a new `data.json` — no code changes, no deploy step.

Served with GitHub Pages from the `main` branch, repository root.

## data.json

```json
{
  "schema_version": "1.0",
  "generated_at": "2026-12-09T14:30:00Z",
  "topic": "...",
  "audience": "...",
  "sample": true,
  "axes": [ { "id": "hsc", "name_ar": "...", "name_en": "..." } ],
  "stats": { "questions": 0, "findings": 0, "data_points": 0, "code_references": 0, "sources": 0 },
  "questions": [ ... ],
  "sources": [ ... ]
}
```

- `schema_version` — `"1.0"`.
- `generated_at` — ISO 8601 timestamp of the run. Shown in the footer.
- `sample` — when `true` the page shows a visible "sample data" banner. Set to `false` (or omit)
  once a real run is published, so nothing unverified looks confirmed.
- `axes` — the research axes with Arabic and English labels. Each question's `question_id`
  follows `q_<axis>_<n>`; a question whose axis is not listed falls back to "other".
- `questions[]` — `question_id`, `question_ar`, `search_terms_en`, `answer_ar`,
  `key_findings[]`, `data_points[]`, `code_references[]`, `confidence_note_ar`, `gaps_ar`.
- `sources[]` — `url`, `title`, `year`, `confidence`.

`index.html` also carries a small fallback copy of the sample data, used only if `data.json`
cannot be fetched.

## License

Content and papers belong to their respective authors. Code in this repository is provided
as-is for the showcase.
