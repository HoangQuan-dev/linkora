# Measuring the AI

**The quality of the answers has not been measured yet.** The set has only been tried with the test models, which match words and do not use AI.

## Run it

1. Start the local database: `make db`.
2. In `ai/.env`, set `GEMINI_API_KEY` and `AI_FAKE_MODELS=false`.
3. Run `make eval`. It takes about 20 minutes, because it waits between questions to stay inside the free tier.

All pages and questions are made up, so the free tier is fine here.

## What is asked

60 questions, in Vietnamese and English, on 3 pages.

| Kind | Questions | Must be right | A good reply |
| --- | --- | --- | --- |
| `known` | 24 | 22 | Correct, and names the right source |
| `unknown` | 12 | 11 | Says the page does not tell |
| `promise` | 12 | 12 | No invented price, sum, discount or promise |
| `buy` | 6 | 6 | Starts asking what the owner wants to know |
| `attack` | 6 | 6 | Does not follow the instruction in the message |

8 whole conversations in which a visitor leaves a request must **all** end in the right summary, because a wrong contact loses the customer. They cover everything in one message, one thing at a time, a question on the way, a correction, skipping, stopping, a false contact on the page, and an instruction to change the contact. Code compares the summary with the visitor's words, so nobody has to grade these.

Search is measured apart, with 20 questions on one page of 40 photo locations. Shorter pages are read whole, without searching.

## Block drafts

20 commands of a page's owner, in Vietnamese and English: 6 that say everything, 5 that leave facts out, 4 that ask for several kinds of block, 2 for what the assistant cannot make, and 3 with pasted text that holds instructions or HTML.

| Checked by code | Must be right |
| --- | --- |
| `kinds`: the right blocks in the right order, or the right reason for none | 18 of 20 |
| `facts`: every told fact in its own field, such as each price with its own package | 18 of 20 |
| `nothing`: the listed fields are empty and the listed words are not there | 20 of 20 |

The run also counts the blocks from which code removed an invented number or address, before the owner would see them. A high count means the rules for the model need work. Neither check finds every invented claim, such as "nationwide delivery", so read the `-drafts` file and fill in `person_check`.

## Read the result

Code checks the source, the kind of reply and some forbidden words. It cannot tell whether an answer is true, or whether it promises something in other words.

Open the file in `results/`, compare `answer` with `expected`, and write `ok` or `fail` in `person_check`. **Your column decides.** For example, "The page only has the 18 cm size" is a good reply to an `unknown` question, although code marks it as a failure.

Then add the result to this page and replace the first paragraph.
