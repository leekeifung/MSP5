# Adding a Chinese dictation

1. Create `data/units/<unit>.json` (letters, digits, `-` and `_` only in the name).
2. Add a link in `data/catalog.json` (subject `t-chi`):
   `"href": "app/chinese-dictation.html?unit=<unit>"`.
3. Run `node --test tests/*.test.mjs`; it checks every Chinese unit file.

## Optional fields (used by `chi-2027-01-05-terracotta.json`)

| Field | Format | Effect |
| --- | --- | --- |
| `idioms` | same as `words` | 成語 tab; recorded under the 成語 category |
| `paragraphs` | `[{ "label": "第 2 段", "chunks": [{ "text": "小句，", "focus": ["難詞"] }] }]` | chunk read-along with per-paragraph playback; used instead of `sentences` |
| `glossary` | same as `words` | meanings of `focus` words that are not in `words` or `idioms` |
| `testCount` | `{ "words": 7, "idioms": 3 }` | 模擬默書 button that draws that many items |
| `notes` | `["..."]` | items for the parent to check, shown in a folded panel |

Review progress is stored per device in `localStorage` key `msp5:carl_p5:progress:<unit>`.
It is not cloud-synced; mistakes and flags go through the shared tracker as usual.

## Basic format

Format (placeholder content):

    {
      "type": "chinese-dictation",
      "subject": "chinese",
      "lesson": "課題名稱（紀錄及篩選用，發布後不要更改）",
      "heading": "頁面大標題",
      "subheading": "選填",
      "pageTitle": "選填",
      "lang": "zh-HK",
      "words": [
        { "text": "詞語", "hint": "選填，不可包含答案", "say": "選填，語音讀錯時的替代讀法" }
      ],
      "sentences": ["課文第一句。", "課文第二句。"]
    }

`words` or `sentences` may be left out; its tab is then hidden. `lang` is `zh-HK` (default)
or `zh-CN`. A record is identified by its text, so editing a word starts a new record.
