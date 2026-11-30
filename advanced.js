
    document.addEventListener("DOMContentLoaded", function () {
        const areaInput = document.getElementById("area");

        const vrWalkthroughCheckbox = document.getElementById("vrWalkthrough");
        const groundPointsInput = document.getElementById("groundPoints");
        const aerialPointsInput = document.getElementById("aerialPoints");

        function toggleVRInputs() {
            const isChecked = vrWalkthroughCheckbox.checked;
            document.getElementById('vrSub').classList.toggle('off', !isChecked);
            groundPointsInput.disabled = !isChecked;
            aerialPointsInput.disabled = !isChecked;

            if (!isChecked) {
                groundPointsInput.value = 0;
                aerialPointsInput.value = 0;
            }

            updateTotal();
        }

        function toggleAreaInput() {
            const isAnySurveySelected = !!getSurveyType();
            areaInput.disabled = !isAnySurveySelected;
            document.getElementById("areaUnit").disabled = !isAnySurveySelected;

            if (!isAnySurveySelected) {
                areaInput.value = '';
            }

            updateTotal();
        }

        // Bind event listeners
        document.querySelectorAll('input[name="surveyType"]').forEach(r => r.addEventListener("change", toggleAreaInput));
        areaInput.addEventListener("input", updateTotal);
        ["diffArea", "aerialArea", "aerialAreaUnit"].forEach(id => document.getElementById(id).addEventListener(id === "aerialArea" ? "input" : "change", updateTotal));
        document.getElementById("areaUnit").addEventListener("change", updateTotal);
        document.getElementById("smartMap").addEventListener("change", updateTotal);
        document.getElementById("aerialVideo").addEventListener("change", updateTotal);
        document.getElementById("vrWalkthrough").addEventListener("change", toggleVRInputs);
        groundPointsInput.addEventListener("input", updateTotal);
        aerialPointsInput.addEventListener("input", updateTotal);

        // Initial state
        toggleAreaInput();
        toggleVRInputs();
    });

    function calculateTopoCost(area) {
        if (area <= 8333.3333) return 25000;
        if (area <= 30000) return area * 3;
        if (area <= 70000) return 90000 + (area - 30000) * 2.5;
        return 190000 + (area - 70000) * 2;
    }

    function calculateAerialCost(area) {
        if (area <= 50000) return 24995;
        if (area <= 100000) return 24995 + (area - 50000) * 0.40;
        if (area <= 150000) return 44995 + (area - 100000) * 0.35;
        if (area <= 200000) return 62495 + (area - 150000) * 0.30;
        return 74995 + (area - 200000) * 0.20;
    }

    function fmt(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }

    const SQM_PER_UNIT = { sqm: 1, hectare: 10000, acre: 4046.8564224 };
    const BOUNDARY_MIN_AREA = 6670; // sqm
    const BOUNDARY_MIN_COST = 35000; // flat price up to this area
    const GTM_MIN_AREA = 5000; // sqm
    const GTM_MIN_COST = 30000; // flat GTM price up to this area
    const GTM_EXTRA_AERIAL_RATE = 0.5; // ₹ per sqm of aerial area beyond GTM_MIN_AREA
    const DEMARCATION_MIN_COST = 10000; // demarcation price up to GTM_MIN_AREA
    const DEMARCATION_COST = 15000;
    const BOUNDARY_RATE = 1.5; // ₹ per sqm

    const SURVEY_NAMES = {
        topo: "Topographical Survey",
        aerial: "Aerial Survey",
        boundary: "Boundary Survey & Demarcation",
        gtm: "GTM (Go to Maps)",
        gtmdemarc: "GTM + Demarcation"
    };

    function getSurveyType() {
        const r = document.querySelector('input[name="surveyType"]:checked');
        return r ? r.value : null;
    }

    function surveyLines(type, area, aerialArea) {
        if (aerialArea === undefined) aerialArea = area;
        const topo = ["Topographical survey", calculateTopoCost(area)];
        const aerial = ["Aerial survey", calculateAerialCost(aerialArea)];
        switch (type) {
            case "topo": return [topo];
            case "aerial": return [aerial];
            case "boundary":
                if (area <= BOUNDARY_MIN_AREA) return [["Boundary Survey & Demarcation", BOUNDARY_MIN_COST]];
                return [aerial, ["Boundary check survey (₹1.5/sqm)", area * BOUNDARY_RATE]];
            case "gtm":
            case "gtmdemarc": {
                const small = area <= GTM_MIN_AREA; // decided by the property (topo) area
                const extra = small ? Math.max(0, aerialArea - GTM_MIN_AREA) * GTM_EXTRA_AERIAL_RATE : 0;
                const base = small ? [["GTM (Go to Maps)", GTM_MIN_COST + extra]] : [topo, aerial];
                return type === "gtm" ? base : base.concat([["Demarcation", small ? DEMARCATION_MIN_COST : DEMARCATION_COST]]);
            }
            default: return [];
        }
    }

    function updateTotal() {
        const $ = id => document.getElementById(id);
        const rawArea = parseFloat($("area").value);
        const unit = $("areaUnit").value;
        const area = rawArea * SQM_PER_UNIT[unit]; // always priced in sqm
        const surveySel = !!getSurveyType();
        const isGtm = getSurveyType() === "gtm" || getSurveyType() === "gtmdemarc";
        const useDiff = isGtm && $("diffArea").checked;
        $("diffAreaBox").hidden = !isGtm;
        $("aerialAreaBox").hidden = !useDiff;
        $("areaLabel").innerText = useDiff ? "Topographical survey area" : "Site area";
        const rawAerial = parseFloat($("aerialArea").value);
        const aerialArea = useDiff ? rawAerial * SQM_PER_UNIT[$("aerialAreaUnit").value] : area;
        const hasArea = !isNaN(area) && area > 0 && (!useDiff || (!isNaN(aerialArea) && aerialArea > 0));
        const lines = [];
        let total = 0;
        const add = (label, cost) => { lines.push([label, cost]); total += cost; };

        if (hasArea) {
            const type = getSurveyType();
            add(SURVEY_NAMES[type], surveyLines(type, area, aerialArea).reduce((s, l) => s + l[1], 0));
        }
        const sm = $("smartMap");
        const smCost = parseFloat(sm.value) || 0;
        if (smCost) add("Smart map · " + sm.options[sm.selectedIndex].text.split(" — ")[0], smCost);
        if ($("aerialVideo").checked) add("Aerial site video", 15000);
        if ($("vrWalkthrough").checked) {
            add("360° VR local walkthrough", 15000);
            const g = Math.max(0, parseInt($("groundPoints").value) || 0);
            const a = Math.max(0, parseInt($("aerialPoints").value) || 0);
            if (g) add("Ground points × " + g, g * 500);
            if (a) add("Aerial points × " + a, a * 3000);
        }

        $("lines").innerHTML = lines.length
            ? lines.map(l => "<li><span>" + l[0] + "</span><span>" + fmt(l[1]) + "</span></li>").join("")
            : '<li class="empty">Nothing selected yet.</li>';
        $("totalCost").innerText = fmt(total);
        $("totalCostM").innerText = fmt(total);
        const aUnit = $("aerialAreaUnit").value;
        $("aerialAreaHint").innerText = useDiff && !isNaN(aerialArea) && aUnit !== "sqm" ? "= " + (Math.round(aerialArea * 100) / 100).toLocaleString("en-IN") + " sqm" : "";
        $("areaHint").innerText = surveySel
            ? (hasArea || useDiff ? (unit === "sqm" || isNaN(area) ? "" : "= " + (Math.round(area * 100) / 100).toLocaleString("en-IN") + " sqm") : "Enter the site area to see the price.")
            : "Select a survey type to enter the area.";
    }

    function resetForm() {
        const $ = id => document.getElementById(id);
        document.querySelectorAll('input[name="surveyType"]').forEach(r => r.checked = false);
        $("area").value = '';
        $("area").disabled = true;
        $("areaUnit").value = "sqm";
        $("diffArea").checked = false;
        $("aerialArea").value = "";
        $("aerialAreaUnit").value = "sqm";
        $("smartMap").value = "0";
        $("aerialVideo").checked = false;
        $("vrWalkthrough").checked = false;
        $("groundPoints").value = "0";
        $("aerialPoints").value = "0";
        $("groundPoints").disabled = true;
        $("aerialPoints").disabled = true;
        $("vrSub").classList.add("off");
        updateTotal();
    }
