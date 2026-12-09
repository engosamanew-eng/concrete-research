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

## figures[] (optional)

Figures and clips from the published papers are attributed to the paper they come from. They are
never presented as the site owner's own results, and an image is only hosted when its licence is
documented in the source record.

```json
"figures": [
  {
    "id": "fig-hsc-1",
    "type": "image",
    "source_url": "https://doi.org/10.1016/j.rineng.2025.104084",
    "source_title": "...",
    "year": 2025,
    "locator": "Fig. 4",
    "caption_ar": "...",
    "caption_original": "Fig. 4 - Compressive strength development ...",
    "license": "CC BY 4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "url": "media/fig-hsc-1.jpg",
    "question_id": "q_hsc_1"
  }
]
```

| field | required | notes |
| --- | --- | --- |
| `id` | yes | stable id, also used for the file name |
| `type` | yes | `image` or `video` |
| `source_url` | yes | the paper; the credit line links here |
| `source_title` | yes | shown with the credit |
| `year` | no | publication year |
| `locator` | yes when `url` is set | e.g. `Fig. 4`, `Table 2` |
| `caption_ar` | yes | what the figure shows, in Arabic |
| `caption_original` | no | the paper's own caption wording |
| `license` | yes when `url` is set | read from the source record, never guessed |
| `license_url` | no | link to the licence text |
| `url` | no | repo-relative path, only for hosted, licence-cleared files |
| `poster_url` | no | video poster frame |
| `question_id` | no | place the figure with that question's findings |

Rules the pipeline and the page both follow:

- **Reusable licences only.** `CC BY`, `CC BY-SA`, `CC BY-NC`, `CC0` or public domain, taken from the
  source record: the DOAJ journal licence field, or a licence URL returned by Crossref. No licence
  evidence means no image.
- **No licence evidence, no hosted file.** `license` missing, `unknown` or `all rights reserved` means
  the page renders a link card with the caption and the DOI instead of the image.
- **Never hotlink a publisher's image.** A figure that is shown is downloaded into `media/` in this
  repo and served from Pages; the credit line links to the DOI.
- **Video is link-only by default**, with a poster frame, unless the licence clearly allows reuse.
- **Every figure's paper also appears in `sources[]`.**
- A finding may point at a figure with `"figure_id": "fig-hsc-1"` (optional, one per finding).

Publishing a run with no `figures` key leaves the page exactly as it is: the section is additive and
optional, like `axes`.

## License

Content and papers belong to their respective authors. Code in this repository is provided
as-is for the showcase.
