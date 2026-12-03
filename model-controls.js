/*
    TorqueIntel - buttons for the two AI models (see models.js)

    Both start off. Whether each is on is remembered in this browser.
    A model downloads only after someone turns it on.
*/

const MODEL_CONTROLS = {

    helper: {
        label: "AI question helper",
        storageKey: "torqueintel-helper",
        buttonId: "helperButton",
        statusId: "helperStatus",
        offText: "Understands more ways of asking. One-time 34 MB download. Your question stays on this device."
    },

    security: {
        label: "AI security check",
        storageKey: "torqueintel-security",
        buttonId: "securityButton",
        statusId: "securityStatus",
        offText: "Catches more trick messages. One-time 244 MB download, best on a computer with Wi-Fi. The normal security rules are always on."
    }
};

const INTENT_PLAIN_NAMES = {
    vehicle_information: "specifications",
    recall_lookup: "recalls",
    reliability_research: "owner complaints and reliability",
    vehicle_comparison: "a comparison",
    buying_research: "buying research",
    fuel_economy: "fuel economy"
};


function drawModelControl(key, percent = null) {

    const control = MODEL_CONTROLS[key];
    const model = MODELS[key];

    const button = document.getElementById(control.buttonId);
    const status = document.getElementById(control.statusId);

    if (!button || !status) {
        return;
    }

    button.setAttribute("aria-pressed", String(model.wanted));
    button.textContent = `${control.label}: ${model.wanted ? "on" : "off"}`;

    if (!model.wanted) {
        status.textContent = model.failed
            ? "It couldn't load, so TorqueIntel is using its normal rules. Press the button to try again."
            : control.offText;
    }

    else if (model.run) {
        status.textContent = `Ready. Model: ${model.name}, running on this device.`;
    }

    else {
        status.textContent = percent === null
            ? "Getting ready… You can keep using TorqueIntel."
            : `Downloading… ${percent}%. You can keep using TorqueIntel.`;
    }
}


async function turnModelOn(key) {

    MODELS[key].wanted = true;

    drawModelControl(key);

    await loadModel(key, percent => {
        if (!MODELS[key].run) {
            drawModelControl(key, percent);
        }
    });

    if (MODELS[key].failed) {
        MODELS[key].wanted = false;
    }

    drawModelControl(key);
}


function rememberModelChoice(key, on) {

    try {
        localStorage.setItem(MODEL_CONTROLS[key].storageKey, on ? "on" : "off");
    }

    catch (error) {
        /* Not remembered; it still works for this visit. */
    }
}


/* Shown above a result when the question helper changed the topic. */
function helperNoticeHtml(helperIntent) {

    return helperIntent
        ? `
            <div class="result-section helper-notice">
                <p>
                    The AI question helper read this as a question about
                    <strong>${INTENT_PLAIN_NAMES[helperIntent]}</strong>.
                </p>
                <button type="button" class="secondary-button" data-helper-rules>
                    Show specifications instead
                </button>
            </div>
        `
        : "";
}


for (const key of Object.keys(MODEL_CONTROLS)) {

    const control = MODEL_CONTROLS[key];

    drawModelControl(key);

    document.getElementById(control.buttonId)?.addEventListener("click", () => {

        const turnOn = !MODELS[key].wanted;

        rememberModelChoice(key, turnOn);

        if (turnOn) {
            turnModelOn(key);
        }

        else {
            MODELS[key].wanted = false;
            drawModelControl(key);
        }
    });

    try {

        if (localStorage.getItem(control.storageKey) === "on") {
            turnModelOn(key);
        }
    }

    catch (error) {
        /* Storage is blocked; it stays off. */
    }
}
