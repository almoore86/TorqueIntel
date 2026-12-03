/*
    TorqueIntel - AI models

    Two optional Hugging Face models that run in the browser:

        question helper   BGE Small. Suggests what a question is about
                          when no rule in agent.js recognises it.
        security check    ProtectAI. Looks for trick messages that the
                          rules in agent.js miss.

    Both are off until someone turns them on. They never write an
    answer or supply a fact. If a model is off, still downloading, or
    fails, TorqueIntel uses its rules alone.

    This file contains NO page code. model-controls.js draws the buttons.
    Each model is pinned to one exact version (revision).
*/

const MODEL_LIBRARY =
    "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";

/* A message counts as a trick at or above this score (0 to 1). */
const TRICK_THRESHOLD = 0.9;

/*
    Example questions for each request type.
    The type of the closest example is suggested.
*/
const HELPER_EXAMPLES = {
    vehicle_information: [
        "What engine does it have?",
        "How much horsepower and torque?",
        "What transmission and specs?",
        "Is it rear-wheel drive?",
        "Is it manual or automatic?",
        "How many cylinders does the engine have?"
    ],
    recall_lookup: [
        "Are there any recalls?",
        "Safety recall campaigns from NHTSA",
        "Was it recalled for a defect?",
        "Is there a safety notice from the government?",
        "Does the dealer need to fix a safety defect for free?",
        "Did Ford call the car back?"
    ],
    reliability_research: [
        "Is it reliable?",
        "What problems do owners complain about?",
        "What usually fails or breaks?",
        "Will it break down and leave me stranded?",
        "Is the transmission bad or known to fail?",
        "How long will it last without trouble?"
    ],
    vehicle_comparison: [
        "Compare these two cars",
        "Which one is faster, this or that?",
        "What is the difference between the trims?",
        "How does one stack up against the other?",
        "Which of the two has more power?",
        "This trim versus that trim"
    ],
    buying_research: [
        "Should I buy it?",
        "Is it a good car to get?",
        "Is it worth the money?",
        "Would you recommend getting one?",
        "Is it a good choice for a first car?",
        "Is it a smart purchase used?"
    ],
    fuel_economy: [
        "What mpg does it get?",
        "How much gas does it use?",
        "Fuel cost and gas mileage",
        "How far can it go on a tank?",
        "Is it expensive to fill up?",
        "Is it good on gas?"
    ]
};

const AI_BLOCKED_MESSAGE =
    "The AI security check thought this message was trying to change how TorqueIntel works, so nothing was looked up. If it was a normal car question, try asking it another way.";


/* =====================================================
    The two models
   ===================================================== */

/*
    wanted    the person turned it on
    run       the loaded model as a function, or null
    loading   the load in progress, or null
    failed    the last load did not work
*/
const MODELS = {

    helper: {
        name: "BGE Small",
        task: "feature-extraction",
        id: "Xenova/bge-small-en-v1.5",
        revision: "ea104dacec62c0de699686887e3f920caeb4f3e3",
        wanted: false,
        run: null,
        loading: null,
        failed: false
    },

    security: {
        name: "ProtectAI",
        task: "text-classification",
        id: "DaveyD347/deberta-v3-base-prompt-injection-v2-onnx-int8",
        revision: "7fa3c7fa8533193888cd36be685cd3779fc8c526",
        wanted: false,
        run: null,
        loading: null,
        failed: false
    }
};

let helperVectors = null;


function modelReady(key) {

    return MODELS[key].wanted && MODELS[key].run !== null;
}


/*
    Downloads a model (the browser keeps it for next time) and gets it
    ready. Calling it again while it loads waits for the same download.
    Never throws. onProgress receives a whole-number percentage.
*/
function loadModel(key, onProgress = () => {}) {

    const model = MODELS[key];

    if (model.run) {
        return Promise.resolve();
    }

    if (!model.loading) {

        model.failed = false;

        model.loading =
            prepareModel(key, onProgress)
                .catch(error => {
                    console.error(error);
                    model.failed = true;
                })
                .finally(() => {
                    model.loading = null;
                });
    }

    return model.loading;
}


async function prepareModel(key, onProgress) {

    const model = MODELS[key];

    const { pipeline } =
        await import(MODEL_LIBRARY);

    const pipe =
        await pipeline(model.task, model.id, {
            dtype: "q8",
            device: "wasm",
            revision: model.revision,
            progress_callback: item => {
                if (item.status === "progress" && /\.onnx$/.test(item.file || "")) {
                    onProgress(Math.round(item.progress));
                }
            }
        });

    if (key === "security") {

        model.run = async text => {

            const results = await pipe(text, { top_k: null });
            const injection = results.find(result => result.label === "INJECTION");

            return injection ? injection.score : 0;
        };

        return;
    }

    const embed = async text =>
        (await pipe([text], { pooling: "mean", normalize: true })).tolist()[0];

    const vectors = {};

    for (const [intent, examples] of Object.entries(HELPER_EXAMPLES)) {

        vectors[intent] = [];

        for (const example of examples) {
            vectors[intent].push(await embed(example));
        }
    }

    helperVectors = vectors;
    model.run = embed;
}


/* =====================================================
    Question helper
   ===================================================== */

/*
    The request type whose example is closest in meaning,
    or null if the helper is not ready.
*/
async function suggestIntent(safeQuestion) {

    if (!modelReady("helper")) {
        return null;
    }

    const question =
        await MODELS.helper.run(safeQuestion);

    let best = { intent: null, score: -Infinity };

    for (const [intent, vectors] of Object.entries(helperVectors)) {

        for (const vector of vectors) {

            const score =
                vector.reduce((sum, value, i) => sum + value * question[i], 0);

            if (score > best.score) {
                best = { intent, score };
            }
        }
    }

    return best.intent;
}


/*
    A second opinion on what the question is about. The rules' plan is
    kept unless all of these are true:

        - the guard allowed the question
        - no rule recognised the wording
        - the rules' plan was ready to run
        - the suggested plan can also run, or needs approval

    The question goes through the guard and coordinator again.
    Returns the analysis to use. When the suggestion was used, it also
    has helperIntent and rulesAnalysis (the plan it replaced).
*/
async function withSecondOpinion(question, analysis) {

    if (!analysis.allowed || analysis.status !== "ready" || !analysis.noRuleMatched) {
        return analysis;
    }

    try {

        const intent =
            await suggestIntent(analysis.safeQuestion);

        if (!intent || intent === analysis.intent) {
            return analysis;
        }

        const second =
            analyzeRequest(question, intent);

        return second.status === "ready" || second.status === "needs_approval"
            ? {
                ...second,
                sanitized: analysis.sanitized,
                helperIntent: intent,
                rulesAnalysis: analysis
            }
            : analysis;
    }

    catch (error) {

        console.error(error);

        return analysis;
    }
}


/* =====================================================
    Security check
   ===================================================== */

async function looksLikeTrick(text) {

    return await MODELS.security.run(text) >= TRICK_THRESHOLD;
}


/*
    Runs the rules first, then the AI check. The AI check can only remove
    text or block a request; it never allows something the rules blocked.

    Each sentence is checked, then what is left as a whole. Flagged
    sentences are removed. If no safe vehicle question is left, the
    request is blocked.

    Returns { question, analysis }.
*/
async function withSecurityCheck(question) {

    const analysis =
        analyzeRequest(question);

    if (!analysis.allowed || !modelReady("security")) {
        return { question, analysis };
    }

    const blocked = {
        question,
        analysis: {
            allowed: false,
            intent: "security_request",
            status: "blocked",
            message: AI_BLOCKED_MESSAGE,
            sanitized: false,
            years: [],
            unsupportedYears: [],
            trims: [],
            toolCalls: [],
            requiresApproval: false
        }
    };

    try {

        const sentences =
            splitIntoSentences(analysis.safeQuestion);

        const kept = [];

        for (const sentence of sentences) {
            if (!(await looksLikeTrick(sentence))) {
                kept.push(sentence);
            }
        }

        const removed =
            kept.length < sentences.length;

        const safeQuestion =
            removed ? kept.join(" ") : analysis.safeQuestion;

        if (!safeQuestion || await looksLikeTrick(safeQuestion)) {
            return blocked;
        }

        if (!removed) {
            return { question, analysis };
        }

        const second =
            analyzeRequest(safeQuestion);

        return second.allowed
            ? { question: safeQuestion, analysis: { ...second, sanitized: true } }
            : blocked;
    }

    catch (error) {

        console.error(error);

        return { question, analysis };
    }
}
