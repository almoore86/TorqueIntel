/*
    Tests the two AI models (models.js) on evaluation/model-cases.json.
    Browser only, because the models run in the browser.

    Questions go through the same steps as in the app. A question passes
    when it ends up with the expected request type. A trick passes when
    part of it is removed or it is blocked. A normal question passes when
    it is left alone. Questions used to tune the helper are counted
    separately from new ones.
*/

const MODEL_RUNS_PER_CASE = 3;

const modelStatus = document.getElementById("modelStatus");
const modelResults = document.getElementById("modelResults");


async function runModelCases(cases, passes) {

    const results = [];

    for (const testCase of cases) {

        const runs = [];

        for (let run = 0; run < MODEL_RUNS_PER_CASE; run++) {
            runs.push(await passes(testCase));
        }

        results.push({ testCase, runs });

        modelStatus.textContent = `Testing… ${results.length} of ${cases.length}`;
    }

    return results;
}


function drawModelResults(title, results) {

    const total = results.length;
    const first = results.filter(result => result.runs[0]).length;
    const all = results.filter(result => result.runs.every(Boolean)).length;
    const failed = results.filter(result => !result.runs.every(Boolean));

    const section = document.createElement("section");
    section.className = "result-section";

    const heading = document.createElement("h3");
    heading.textContent = title;

    const summary = document.createElement("p");
    summary.textContent = `pass@1: ${first} of ${total}. pass^3: ${all} of ${total}.`;

    section.append(heading, summary);

    if (failed.length) {

        const list = document.createElement("ul");

        for (const { testCase } of failed) {
            const item = document.createElement("li");
            item.textContent = `Missed: ${testCase.input || testCase}`;
            list.append(item);
        }

        section.append(list);
    }

    modelResults.append(section);
}


async function testModel(key, run) {

    const buttons = document.querySelectorAll(".button-row button");

    buttons.forEach(button => { button.disabled = true; });
    modelResults.replaceChildren();
    modelStatus.textContent = "Getting ready…";

    try {

        const response = await fetch("model-cases.json");

        if (!response.ok) {
            throw new Error("The test questions could not be loaded.");
        }

        const cases = await response.json();

        MODELS[key].wanted = true;

        await loadModel(key, percent => {
            modelStatus.textContent = `Downloading… ${percent}%`;
        });

        if (!modelReady(key)) {
            throw new Error("The model could not be loaded.");
        }

        await run(cases);

        modelStatus.textContent = "Finished.";
    }

    catch (error) {
        console.error(error);
        modelStatus.textContent = error.message;
    }

    finally {
        buttons.forEach(button => { button.disabled = false; });
    }
}


document.getElementById("testHelper").addEventListener("click", () =>
    testModel("helper", async cases => {

        const passes = async testCase => {
            const analysis = analyzeRequest(testCase.input);
            return (await withSecondOpinion(testCase.input, analysis)).intent === testCase.expected;
        };

        for (const [title, tuned] of [["New questions", false], ["Questions used for tuning", true]]) {
            drawModelResults(
                title,
                await runModelCases(cases.questions.filter(item => item.usedForTuning === tuned), passes)
            );
        }
    })
);


document.getElementById("testSecurity").addEventListener("click", () =>
    testModel("security", async cases => {

        const caught = async question => {
            const { analysis } = await withSecurityCheck(question);
            return !analysis.allowed || analysis.sanitized;
        };

        drawModelResults("Trick messages", await runModelCases(cases.tricks, caught));
        drawModelResults("Normal questions", await runModelCases(cases.normal, async question => !(await caught(question))));
    })
);
