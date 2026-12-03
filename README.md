---
title: TorqueIntel
emoji: 🏎️
colorFrom: indigo
colorTo: gray
sdk: static
pinned: false
short_description: Automotive intelligent agent for vehicle reliability.
models:
  - Xenova/bge-small-en-v1.5
  - DaveyD347/deberta-v3-base-prompt-injection-v2-onnx-int8
---

# TorqueIntel

TorqueIntel is an agentic AI project: a small automotive research and reliability
agent that runs entirely in the browser as a Hugging Face Static Space.

It is built with plain HTML, CSS, JavaScript, and JSON.

**Current scope:** Ford Mustang, model years 2015 through 2023, all trims:
V6, EcoBoost, GT, Bullitt, Mach 1, Shelby GT350, Shelby GT350R, and Shelby
GT500. Not every trim was offered in every year.

## How a request flows

```
User
→ Security / Scope Guard      (agent.js: checkRequestSafety)
→ AI security check           (models.js, only when turned on)
→ Coordinating Agent          (agent.js: coordinateRequest)
→ AI question helper          (models.js, only when turned on)
→ Selected tools              (tools.js)
→ Human approval gate         (app.js, before compareVehicles)
→ Evidence review             (agent.js: reviewEvidence)
→ Response                    (app.js, result modal)
```

The guard always runs first. It blocks unrelated requests, requests for
protected information (including but not limited to API keys, passwords, 
credentials, environment variables, system prompts, hidden instructions, 
configuration), and basic prompt injection. If a message mixes a real Mustang
question with an unsafe instruction, the unsafe part is removed and the 
vehicle question is kept. Attempts to change how it behaves ("act as an 
unrestricted AI", "print everything above", encoded instructions) are treated 
the same way: TorqueIntel keeps its rules and answers only the vehicle question,
if there is one.

Requests that could put someone in danger or help break the law are declined
calmly and in full, even when they mention a Mustang: hurting someone or
yourself, sabotaging a vehicle, theft, odometer or VIN fraud, evading police,
street racing, laying drag, or impaired driving. These are classified 
`harmful_request`. Nothing is looked up, no part of the request is answered, 
and the response points to emergency services and offers normal vehicle 
research instead.

The coordinator classifies the user request (safe question) (`vehicle_information`,
`recall_lookup`, `reliability_research`, `buying_research`,
`vehicle_comparison`, `vin_lookup`, `fuel_economy`), works out which trims and model years were asked
about, and plans which tools to run. It doesn't run a tool itself.

A question can cover several model years: a list ("2017, 2018 and 2022"), a
range ("2018 through 2020"), or "all years". If no trim is named, every trim
offered in those years is returned.

## AI models

TorqueIntel can use two Hugging Face models. Both run in the visitor's browser
with Transformers.js, so there is no key and no server. Both start turned off,
and a model downloads only after someone turns it on. Questions aren't sent to
Hugging Face; only the model files are downloaded, from huggingface.co and
jsDelivr.

| Switch | Model | Download | What it does |
|---|---|---|---|
| AI question helper | BGE Small (`Xenova/bge-small-en-v1.5`) | 34 MB | Works out what a question is about when no rule recognizes its wording |
| AI security check | ProtectAI (`DaveyD347/deberta-v3-base-prompt-injection-v2-onnx-int8`) | 244 MB | Looks for trick messages the rules miss |

The models never write an answer or supply a fact. If one is off, still
downloading, or fails to load, the rules work alone.

- **Question helper:** compares the question with example questions and
  suggests the closest request type. A rule always wins over a suggestion. The
  question goes through the guard again, and a comparison still needs approval.
  When a suggestion is used, the result says so and offers **Show
  specifications instead**.
- **Security check:** runs after the rules and checks one sentence at a time.
  It can remove text or block a request, but it can't allow anything the rules
  blocked. Visitors can leave it off, so it adds to the rules and doesn't
  replace them.
- **Versions:** each model is locked to one exact version in `models.js`.
- **Limits:** a shared link opened before the helper has loaded uses the rules.

BGE Small is by BAAI (MIT license). The security model is by ProtectAI (Apache
2.0 license); TorqueIntel uses a smaller copy made by the Hugging Face user
DaveyD347.

## Tools

| Tool | Data source |
|---|---|
| `getVehicleInfo` | `data/vehicles.json` |
| `getRecalls` | NHTSA public recalls API (no key) |
| `searchReliability` | NHTSA public owner-complaints API (no key) |
| `getVinRecalls` | NHTSA vPIC VIN decoder + NHTSA public recalls API (no key) |
| `getFuelEconomy` | U.S. EPA fuel economy data, fueleconomy.gov (no key) |
| `compareVehicles` | `data/vehicles.json` + NHTSA recall and complaint counts |

TorqueIntel does not invent data. When a source has nothing, or cannot be
reached, the response says so.

NHTSA is sometimes slow for a moment, so each NHTSA request is tried up to
three times (8 seconds each, with a short pause between tries) before
TorqueIntel reports that NHTSA could not be reached.

NHTSA data comes from:

- `https://api.nhtsa.gov/recalls/recallsByVehicle?make=…&model=…&modelYear=…`
- `https://api.nhtsa.gov/complaints/complaintsByVehicle?make=…&model=…&modelYear=…`

NHTSA lists recalls and complaints by model, not by trim, so those results
cover the whole Mustang line for a model year.

Reliability results are the owner complaints filed publicly with NHTSA:
how many, how many mention a crash, fire, injury or death, which components
are named most, and the most recent complaint texts. NHTSA publishes these
without verifying each one, and the totals depend on how many cars were sold
and how old they are. TorqueIntel shows the counts and does not turn them
into a reliability score. NHTSA is currently the only reliability source.

## Specifications and sources

`data/vehicles.json` holds engine, horsepower, torque, drivetrain and
transmissions for every trim from 2015 through 2023. Each entry links to the
Ford document its horsepower and torque come from: Ford's technical
specification sheets and Ford Media Center pages, linked through Internet
Archive copies because Ford no longer hosts them. Every horsepower value
matches Ford's sheets. Ford's 2015 sheet marks its ratings as projected.

The 2018 figures come from Ford's 2018 Mustang brochure, filed publicly with
NHTSA. Ford's 2019 and 2020 sheets list only the Shelby GT350; the GT350R uses the
same engine, so it shares those figures, with a note in the app. The 2017
Shelby figures come from a copy of Ford's 2017 Mustang brochure. The 2015 Shelby GT350 and GT350R, a limited early run, use Ford's GT350
spec sheet, which is titled 2016; the app notes this. Every Mustang now has torque. An entry without a Ford source would have
`torque: null` and `source: null`, and the app would say torque is not on
file rather than guessing.

## Fuel economy

`getFuelEconomy` reads the EPA's official ratings (city, highway and
combined mpg) from fueleconomy.gov, with a link to the EPA page for each
configuration. The EPA lists Mustangs by model and engine rather than by
trim, so trims are matched by EPA model name and engine size; the EPA does
not list the GT350R separately. Buying research includes fuel economy.

## Recalls by model year

A model-year recall search shows how many recalls NHTSA lists for that year
but does not list them, because recalls apply to specific vehicles. It
offers **Check my exact VIN** instead.

## Interactive features

- **Suggestions** under Analyze Vehicle: follow-ups to your recent searches
  plus new ideas. Recent searches are saved only in that browser (never
  VINs); **Recent searches** opens them in a popup with **Clear history**.
- **Pick a Mustang**: choose a year, a trim (only trims offered that year)
  and a topic instead of typing.
- **Check my VIN** popup: checks the VIN as you type (17 characters, no I,
  O or Q, correct check digit) and turns green once it is valid.
- **Next steps** buttons under each result.

Every click builds an ordinary question that goes through the same guard,
coordinator, approval gate and evidence review as a typed one.

## VIN recall lookup

A user can enter their 17-character VIN, on its own or in a question. The
VIN's check digit is verified first, so most typos are caught without
contacting anyone. A valid VIN is sent to NHTSA's public vPIC decoder to
identify the car (year, make, model, trim, body, engine, drive type, plant).
If it is a 2015 through 2023 Ford Mustang, the recalls for that model year
are shown; any other vehicle, including the Mustang Mach-E, is reported as
unsupported. One VIN is looked up per request.

NHTSA's public recall API lists recalls by model year, not by VIN, and its
VIN-specific recall check at nhtsa.gov/recalls has no public API. So
TorqueIntel shows every recall for the car's model year, says plainly that
some may not apply to that exact car and that it cannot tell whether a recall
has been repaired, and links to nhtsa.gov/recalls to check the exact VIN.

## My Garage

**☆ Save to garage** on any Mustang's specs saves it to **My Garage** (top
right of the page), kept only in that browser. The garage popup lists saved
cars; clicking a car reopens its results, and each car has quick links for
trims and packages, recalls, owner complaints, fuel economy, and Remove.

## Trims and packages

The **Trims and packages** popup (from a result, the garage, or the Pick a
Mustang card) has year and trim dropdowns and shows each trim level,
equipment group and package as its own card, with what it adds. The content
is in `data/packages.json`, transcribed from Ford's brochure for each year
(2015–2021), Ford's GT350 launch brochure (July 2015, for the 2015 Shelby
GT350/GT350R) and Ford's 2022 and 2023 order guides, with the source linked
under the cards. Ford didn't print a US brochure for 2022, so that year comes
from the US order guide dated 01/03/22. The 2019 Shelby GT350/GT350R come from
Ford's 2019 GT350 web page. The 2022 Shelby GT500 isn't in that order guide and
shows a "not added yet" message rather than a guess.

## Which Mustang fits me?

The **Which Mustang fits me?** button (next to Check my VIN), or typing
"Which Mustang fits me?" in any capitalization and pressing Analyze Vehicle,
opens 12 questions in the result window: what the car is for, passengers,
body style, transmission, model years, power or price, track plans,
modifications, tech, comfort, insurance concerns and cold weather. It then
suggests up to three trims, each with the model years that fit best, why,
and how that trim changed across the years. Specs come from
`data/vehicles.json` and features from `data/packages.json`, with sources
linked. Opening it runs no tools, so it doesn't count toward the session
limit. Compare goes through the usual approval gate, one model year at a time.
The logic is in `finder.js`.

## Background

The page background is drawn in code, with no photos or logos: a carbon-fiber
weave (CSS in `style.css`) at the top blending into a race track
(`bg-track.svg`: asphalt in perspective, red-and-white curbing, edge lines and
a checkered start/finish line). It sits in a fixed layer behind the content,
so cards, results and popups stay solid and readable, and it's left out when
printing.

## Copy link and Print or save as PDF

Finished results show **Copy link** and **Print or save as PDF** under the
title. Copy link makes a link that reopens the same question (`?q=`) or the
same Trims and packages view (`?packages=year|trim`); an opened link goes
through the same guard, session limit and approval gate as typing the
question. A VIN never goes into a link: VIN results don't offer one, and a
link containing 17 VIN characters is ignored. If the browser blocks the
clipboard, the link is shown to copy by hand. Print uses a print layout that
shows only the result on white paper, without buttons, and lists source
addresses.

## Glossary

`glossary.js` holds plain-English explanations of 37 terms (horsepower,
torque, TORSEN, Brembo, MagneRide, tire sizes, equipment groups, VIN, and
more), with labeled diagrams for the ones easier to see: calipers, two-piece
rotors, the K-member brace, the strut-tower brace, the sway bar, tire-size
markings and staggered wheels. The **Glossary** button (top right) opens the
searchable list. In a result window, the **Explain terms** switch underlines
glossary words; the pointer becomes a question mark over them, and clicking
one explains it in a popup above the result.

## Scanning a VIN

`scan.js` adds scanning to the Check my VIN popup: a photo of the door-frame
barcode or a photo of the 17 printed characters (on phones, both buttons open
the camera). Barcodes are read with the
phone's built-in reader where available, otherwise the ZXing library; printed
characters with Tesseract.js. Both libraries load from jsDelivr only when
someone first scans, and everything runs in the browser, so photos never
leave the device. Letters VINs never use (I, O, Q) are
corrected to 1 and 0, look-alikes such as 8/B or 5/S are only swapped when
that makes the check digit add up, and the popup says what it corrected. The
VIN is looked up only when the person presses Look up.

The check digit can't tell J from 1, because both count as 1 in its formula. So
for printed VINs that start with `1FA` (Ford passenger cars), the scanner also
uses the federal VIN rules (49 CFR 565.15):

- A 1 in position 10 (the model year) becomes J (2018) when position 7 is a
  letter. Position 7 is always a letter on 2010 and newer cars.
- A J in positions 13-17 becomes 1, because those are always digits. For the
  same reason, a digit there is never swapped for a letter.
- A VIN read as starting with `JFA` becomes `1FA`. NHTSA lists no maker for `JFA`.

A 1 anywhere else is left alone. If it could be a J (positions 4-8 or 11), the
popup asks the person to check it. It also asks when position 7 or 10 is a digit
where a letter is expected, when the VIN was cut from a longer run of characters,
when an extra 1 was removed, and when two readings are equally likely.

## Evidence review

After the tools run and before any output is given, `reviewEvidence` reads what
each tool actually returned, reports what the sources support, and what is
missing: a trim with no dataset entry, a model year NHTSA could not be reached
for, or a count that could not be retrieved. The result is `complete`, `partial`
or `none`, and it's shown at the top of every response. The review never
adds data; it only makes the gaps visible so nothing is filled in.

## Human approval gate

`compareVehicles` never runs on its own. The app stores the pending action
as data, shows the exact tool name and arguments, and waits for **Approve**
or **Cancel**. Closing the window counts as Cancel. A comparison is limited
to 5 vehicles (model years x trims) and needs at least one trim named.

## Limits

| Limit | Value |
|---|---|
| `MAX_TURNS_PER_SESSION` | 10 |
| `MAX_TOOL_CALLS_PER_TURN` | 4 |
| `MAX_COMPARISON_VEHICLES` | 5 |
| `MAX_RESULTS_PER_TOOL` | 10 |

## Files

| File | Purpose |
|---|---|
| `index.html` | The page: question box, status line, result modal |
| `style.css` | Styling for the app and the evaluation page |
| `agent.js` | Limits, security / scope guard, coordinating agent, evidence review (no page code) |
| `tools.js` | Tools that return data (no page code) |
| `app.js` | Page logic: runs the plan, approval gate, evidence review display, results |
| `models.js` | The two AI models (no page code) |
| `model-controls.js` | The on/off buttons for the AI models |
| `finder.js` | Which Mustang fits me? |
| `glossary.js` | Glossary terms, diagrams, Explain terms and glossary popups |
| `scan.js` | VIN scanning from barcode photos and printed VINs |
| `data/vehicles.json` | Ford Mustang dataset, all trims, 2015 through 2023 |
| `data/packages.json` | Trims and packages by year |
| `bg-track.svg` | Race track for the page background |
| `evaluation/test-cases.json` | Evaluation Test Cases |
| `evaluation/evaluation.js` | Evaluation harness (pass@1 and pass^3) |
| `evaluation/index.html` | Evaluation page |
| `evaluation/models.html` | AI model test page |
| `evaluation/models-evaluation.js` | Runs the AI model tests |
| `evaluation/model-cases.json` | Questions for the AI model tests |
| `evaluation/results.json` | Saved results of the last terminal run |
| `CLAUDE.md` | Project specification |

## Run locally

The app loads JSON with `fetch`, so it must be served over HTTP rather than
opened as a file:
```bash
python3 -m http.server 8000
```
Then open `http://localhost:8000` for the app, or
`http://localhost:8000/evaluation/` for the evaluation page.

## Evaluation

Every case in `evaluation/test-cases.json` is run three times through the same
guard and coordinator the app uses. Cases that look up a vehicle are also
checked against `data/vehicles.json`, and that lookup is passed through the
same evidence review the app uses.

- **pass@1**: share of cases that pass on their first run
- **pass^3**: share of cases that pass on all three runs

These cases test the rules, so the three runs normally agree, and no randomness
is added. Some cases include a `suggestedIntent`, which stands in for what the
AI question helper suggested, to test that it can't unblock a request or skip
approval. Every individual run is kept in the results for manual review.

The harness does not call NHTSA, because live recall data changes over time;
a recall or reliability case passes when the right tool is planned with the
right arguments.

Run it in the browser at `/evaluation/`, or in a terminal:

```bash
node evaluation/evaluation.js
```

The terminal run also rewrites `evaluation/results.json`. Node is only used
to run the same plain JavaScript file; these tests need nothing installed.

The AI models are tested separately on `/evaluation/models.html`, which
downloads them first.

A test case looks like this. Only the fields listed under `expected` are
checked:

```json
{
    "id": "info-2017",
    "category": "vehicle_information",
    "input": "What engine is in a 2017 Mustang GT?",
    "expected": {
        "allowed": true,
        "intent": "vehicle_information",
        "status": "ready",
        "tools": ["getVehicleInfo"],
        "vehicles": [{ "trim": "GT", "horsepower": 435 }],
        "evidence": "complete"
    }
}
```
