# Company search

Finds the right company even when the name is typed wrong. Built as a take-home project for FileSure, over a list of 600 made-up companies.

**Live:** https://company-search-teal.vercel.app

## What it does

- Searches by current name, old name or company number, with spelling mistakes
- Groups companies with similar names so their differences are easy to compare
- Filters by state and status
- Suggests what to try when nothing matches

## Run it

```bash
npm install
npm run dev      # local site
npm test         # search and CSV tests
npm run build    # production build
```

## How search works

1. Names are cleaned: lower case, no punctuation, and `&`, `and`, `Pvt`, `Private`, `Ltd`, `Limited` are ignored. `India` is kept because it is part of the name.
2. Matches are ranked exact, then prefix, then fuzzy. At the same level a current name beats an old name.
3. Typos are limited by word length: none in very short words, 1 in words up to 6 letters, 2 in longer words.
4. An exact company number returns only that company. A nearly complete number may have up to 2 mistakes.

The code is in `src/search/`, kept separate from the React UI.

## Decisions

- **No backend.** 600 rows are small enough to search in the browser. A much larger list would need server-side search.
- **Table with groups.** 600 companies have only 424 different names, so comparing look-alikes matters more than large cards.

## What the AI got wrong

- Searching "Manthan Logistics" also returned "Aarohan Logistics". Matching with spaces removed allowed more mistakes than the per-word limit. All tests passed at the time; a real search showed the problem, and a test now covers it.
- The first results design highlighted almost every field, so nothing stood out. It was replaced with aligned rows.

The AI conversations are in `ai-chats/`.
