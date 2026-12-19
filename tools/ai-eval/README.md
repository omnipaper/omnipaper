# Evaluating the classifier

`tools/ai-eval` measures how often AI assignment gives the answer a person confirmed. Use it before and after changing the classifier prompt, the model, or catalog descriptions, and compare the two results.

It is a development tool. It lives under `tools/`, which the production image does not include. Run it locally against a copy of a real database, never against a live instance.

## What it does

1. Walks the newest documents of one organization that have extracted text.
2. For each, works out what a person confirmed (see below). Documents with nothing confirmed are skipped.
3. Asks the model for metadata with the same input AI assignment sends in production.
4. Compares and prints counts.

It only reads from the database. The output contains numbers and, in the optional details file, document ids. No titles and no document text.

## What counts as the right answer

For document type, storage path and document date, the change journal says who set the field last:

| Last change | Scored |
|---|---|
| a person (including clearing the field) | yes, the current value is the answer |
| no journal row, field has a value | yes, it predates the journal |
| AI or a workflow, untouched since | no, nobody vouched for it |
| no journal row, field empty | no |

Tags are scored for a document once a person added or removed a tag on it, or when a tag predates the journal. The answer is then the document's current tags.

Entries with "Used by AI" switched off are never offered to the classifier, so they are left out on both sides.

Title and custom properties are not scored.

## Reading the result

```
Field          Judged   Hit          Wrong   Missing
documentType   41       33 (80%)     6       2
storagePath    38       24 (63%)     11      3
documentDate   44       41 (93%)     1       2

Tags (36 documents): hit 88, missed 21, extra 14
```

- **Hit**: the model gave the confirmed value. For a field a person cleared, giving nothing is a hit.
- **Wrong**: the model gave a different value.
- **Missing**: the model gave nothing where a value was confirmed.
- **Tags**: hit = proposed and belongs, missed = belongs but not proposed, extra = proposed but does not belong.

## Running it

From `tools/ai-eval`. `DATABASE_URL` set in the shell wins over the one in `.env.local`, so point it at the copy.

```bash
# which organizations exist in the copy
DATABASE_URL=postgres://… bun run eval --dry-run

# how much there is to score, without calling a model
DATABASE_URL=postgres://… bun run eval --org <organization id> --dry-run

# the measurement
DATABASE_URL=postgres://… EVAL_API_KEY=… bun run eval --org <organization id> \
  --provider openai --model <model id> --limit 50 --out result.json
```

| Option | Meaning |
|---|---|
| `--org` | Organization to evaluate. Without it the script lists them. |
| `--dry-run` | Count what can be scored and stop. No model call, no key needed. |
| `--provider` | `openai`, `anthropic`, `google` or `mistral`. |
| `--model` | Model id. Use the one your instance runs to measure what it does today. |
| `--limit` | Documents to score, newest first. Default 50. One model call each. |
| `--out` | Write per-document verdicts (ids only) to this file. |

`EVAL_API_KEY` is the provider key. The key stored in the database is encrypted with the instance's own `ENCRYPTION_KEY` and cannot be read from a copy.

The copy must be on the same schema as the code: restore it, then run the migrations.

## Limits

- It measures classification only. It says nothing about description suggestions as such, search or chat. A change to descriptions is judged indirectly: run before and after and compare.
- The journal is recent, so the number of confirmed fields may be small. `--dry-run` shows it.
- Model output varies between runs. A difference of a few documents out of 50 is noise.
