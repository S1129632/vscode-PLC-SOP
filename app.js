const form = document.querySelector("#sop-form");
const preview = document.querySelector("#document-preview");
const placeholder = document.querySelector("#preview-placeholder");
const exportButton = document.querySelector("#export-button");
const exportWordButton = document.querySelector("#export-word-button");
const loadExampleButton = document.querySelector("#load-example-button");
const reviewButton = document.querySelector("#review-button");
const reviewResults = document.querySelector("#review-results");
const technicalReviewNotes = document.querySelector("#technical-review-notes");
const technicalReviewNotesBody = document.querySelector("#technical-review-notes-body");
const formStatus = document.querySelector("#form-status");
const requiredFields = ["title", "author", "revision", "date"];
let previewGenerated = false;
let reviewGenerated = false;
let reviewFindings = [];

function getLocalDateInputValue() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function loadExample() {
  const example = {
    title: "Example SOP: Octoplant Workflow for ControlLogix 5570/5560 Online Access",
    author: "EXAMPLE - replace with authorised author",
    revision: "0",
    date: getLocalDateInputValue(),
    purpose:
      "This illustrative procedure describes how an authorised engineer uses the company's Octoplant server, which stores PLC program backups, to locate and check out the correct project and open its associated software. It covers applying the approved IP Switcher profile, establishing a controlled Ethernet connection to a ControlLogix 5570/5560 controller, and saving a new Octoplant version with a work comment. It does not define logic changes, verification tests, or site network values; these must be specified in the task-specific approved work instruction.",
    audience:
      "Authorised controls or maintenance engineers who have completed the required training and hold site approval for this task.",
    mustHave:
      "Before work begins, obtain the required work authorisation and change-control approval, complete the task-specific risk assessment, and apply the required safety controls. Coordinate with the control-room operator and confirm that the process is in an approved state. Confirm access to Octoplant and the site-approved IP Switcher profile. Verify the PLC asset and project, PLC IP assignment, maintenance-laptop IP profile, communication path, and software version against current site-controlled records. Do not proceed if any prerequisite is missing or uncertain.",
    summary:
      "1. Obtain site authorisation, review the risk controls, and confirm with the control-room operator that the process is in an approved state.\n2. In Octoplant, locate the backed-up PLC project and verify the PLC asset, site PLC IP range and target IP address, maintenance-laptop IP profile, and software version associated with the project.\n3. Use IP Switcher to apply the site-approved profile to the maintenance laptop. Do not change the PLC's IP settings.\n4. Check out the correct PLC project in Octoplant and open it through Octoplant using the associated software version.\n5. Confirm the PLC identity, IP address, and communication path match the approved asset records before going online. Confirm the PLC is powered and check its model-specific status/fault indicators against the applicable manual. If any identity or status is unexpected, stop and escalate; do not upload or download to an unverified controller.\n6. If the verified controller's project differs from the checked-out project, upload from the PLC to the workstation; never download to the PLC. Verify the target in the upload confirmation.\n7. Complete only the work authorised by the task-specific instruction, then save the project as a new Octoplant version with a comment describing the work.\n8. Go offline, close the session, disconnect the workstation if required, and record the outcome.",
    procedure:
      "1. Confirm that the task is authorised under the site's permit, change-control, and operational-coordination requirements. Review the task-specific risk assessment and required safety controls. Confirm with the control-room operator that process conditions permit the connection. Do not proceed if authorisation or operator approval is absent, a prerequisite is uncertain, or the connection could affect operations.\n2. In Octoplant, locate the backed-up PLC project and correct asset. Confirm the site PLC IP range and target PLC address, the maintenance laptop's approved IP profile, the controller model, and the software version associated with the project against current site-controlled records. Do not infer or guess addresses. This example applies only to ControlLogix 5570/5560 controllers; other controller families and software versions require their applicable instructions.\n3. Use IP Switcher to select and apply the site-approved profile for the maintenance laptop. Confirm the selected profile against the Octoplant/site record before connecting. Do not change the PLC's IP address, DHCP/BOOTP settings, or other network configuration under this procedure. This procedure does not cover remote access or PLC address changes; follow the relevant separately approved procedure.\n4. In Octoplant, check out the correct PLC project and open it through Octoplant. Use the software version associated with that project; for this example, it is Studio 5000 Logix Designer. Follow the company's Octoplant process for maintaining the checked-out version.\n5. Before going online, compare the selected controller identity, PLC IP address, and communication path with the approved Octoplant/site records. Confirm the PLC is powered and check its model-specific status/fault indicators against the applicable manual. If the asset, address, path, displayed target, or controller status is unexpected, stop and escalate. Do not upload or download to an unverified controller.\n6. Use the Go Online command. If the controller identity and path are verified but the project comparison indicates that the controller project differs from the checked-out project, follow the company rule: upload the project from the PLC to the workstation; never download a project to the PLC. In the Connected to Upload confirmation, verify that the displayed controller and project are the intended ones before selecting Upload. If the prompt or project comparison is unclear, cancel and contact the responsible controls engineer.\n7. Complete only the engineering work authorised by the task-specific instruction. Save the resulting project and create a new version in Octoplant; do not replace the existing version. Add a comment describing the work performed and any relevant outcome. Follow the site's review and approval process before making the version available for further use.\n8. When the task is complete, go offline, close the project and session, and disconnect the workstation if required by site procedure. Record the asset, date and time, task purpose, version created, and any warnings in the approved site record. Report unexpected behaviour or discrepancies promptly and follow site escalation procedures.",
    changeSummary: "Initial illustrative draft of the Octoplant workflow; subject to site-specific technical review and approval."
  };

  form.reset();
  for (const [name, value] of Object.entries(example)) {
    form.elements.namedItem(name).value = value;
  }

  validateRequiredFields();
  if (reviewGenerated) renderReview();
  if (previewGenerated) {
    updateGeneratedPreview();
    return;
  }

  formStatus.textContent = "Example loaded. Review and replace all example details before generating or approving the SOP.";
  formStatus.classList.remove("error");
}

function getFieldValue(name) {
  return String(new FormData(form).get(name) ?? "");
}

function validateRequiredFields() {
  const missingFields = [];

  for (const name of requiredFields) {
    const field = form.elements.namedItem(name);
    const isMissing = getFieldValue(name).trim() === "";
    const error = document.querySelector(`#${name}-error`);

    field.setAttribute("aria-invalid", String(isMissing));
    error.textContent = isMissing ? "This field is required." : "";

    if (isMissing) {
      missingFields.push(field.labels[0].textContent.replace("*", "").trim());
    }
  }

  return missingFields;
}

function renderPreview() {
  for (const output of preview.querySelectorAll("[data-output]")) {
    if (output.dataset.output === "procedure") {
      output.replaceChildren();

      for (const line of getFieldValue("procedure").split(/\r?\n/)) {
        if (line.trim() === "") continue;

        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.className = "template-value procedure-value";
        cell.textContent = line;
        row.append(cell);
        output.append(row);
      }

      continue;
    }

    output.textContent = getFieldValue(output.dataset.output);
  }

  technicalReviewNotesBody.replaceChildren();
  const corrections = reviewFindings.filter((finding) => finding.correction);
  for (const finding of corrections) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.className = "technical-review-note";
    cell.textContent = `${finding.title} — Suggested correction: ${finding.correction}`;
    row.append(cell);
    technicalReviewNotesBody.append(row);
  }
  technicalReviewNotes.hidden = corrections.length === 0;
}

function renderReview() {
  const draft = Object.fromEntries(
    Array.from(form.elements)
      .filter((element) => element.name)
      .map((element) => [element.name, getFieldValue(element.name)])
  );
  const findings = window.SopReview.reviewDraft(draft);
  reviewFindings = findings;
  reviewResults.replaceChildren();

  const summary = document.createElement("p");
  const errors = findings.filter((finding) => finding.severity === "error").length;
  const warnings = findings.filter((finding) => finding.severity === "warning").length;
  const informational = findings.filter((finding) => finding.severity === "info").length;
  summary.className = "review-summary";
  summary.textContent = findings.length === 0
    ? "No issues were identified by these limited checks. This is not technical approval."
    : `${findings.length} review item${findings.length === 1 ? "" : "s"}: ${errors} possible error${errors === 1 ? "" : "s"}, ${warnings} missing-information warning${warnings === 1 ? "" : "s"}, ${informational} item${informational === 1 ? "" : "s"} to confirm.`;
  reviewResults.append(summary);

  if (findings.length > 0) {
    const list = document.createElement("ul");
    list.className = "review-finding-list";

    for (const finding of findings) {
      const item = document.createElement("li");
      item.className = `review-finding ${finding.severity}${finding.correction ? " technical" : ""}`;

      const heading = document.createElement("strong");
      heading.textContent = finding.title;
      const detail = document.createElement("p");
      detail.textContent = finding.detail;
      const correction = finding.correction ? document.createElement("p") : null;
      if (correction) {
        correction.className = "review-correction";
        correction.textContent = `Suggested correction: ${finding.correction}`;
      }
      const source = document.createElement("p");
      source.className = "review-source";
      source.textContent = `Check against: ${finding.source}`;

      item.append(heading, detail);
      if (correction) item.append(correction);
      item.append(source);
      list.append(item);
    }

    reviewResults.append(list);
  }

  reviewResults.hidden = false;
  return findings;
}

function updateGeneratedPreview() {
  if (!previewGenerated) return;

  const missingFields = validateRequiredFields();
  if (missingFields.length > 0) {
    preview.hidden = true;
    placeholder.hidden = false;
    exportButton.disabled = true;
    exportWordButton.disabled = true;
    formStatus.textContent = `Complete the required fields to restore the preview: ${missingFields.join(", ")}.`;
    formStatus.classList.add("error");
    return;
  }

  renderPreview();
  preview.hidden = false;
  placeholder.hidden = true;
  exportButton.disabled = false;
  exportWordButton.disabled = false;
  formStatus.textContent = "Preview updated. Changes to the form will update it automatically.";
  formStatus.classList.remove("error");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  reviewGenerated = true;
  const findings = renderReview();
  const missingFields = validateRequiredFields();

  if (missingFields.length > 0) {
    previewGenerated = false;
    preview.hidden = true;
    placeholder.hidden = false;
    exportButton.disabled = true;
    exportWordButton.disabled = true;
    formStatus.textContent = `Complete the required fields before generating a preview: ${missingFields.join(", ")}.`;
    formStatus.classList.add("error");
    form.elements.namedItem(requiredFields.find((name) => getFieldValue(name).trim() === "")).focus();
    return;
  }

  previewGenerated = true;
  renderPreview();
  preview.hidden = false;
  placeholder.hidden = true;
  exportButton.disabled = false;
  exportWordButton.disabled = false;
  const technicalFindings = findings.filter((finding) => finding.correction).length;
  if (technicalFindings > 0) {
    formStatus.textContent = `Preview generated with ${technicalFindings} technical review item${technicalFindings === 1 ? "" : "s"}. Review the red findings above before using or exporting the SOP.`;
    formStatus.classList.add("error");
    const firstError = reviewResults.querySelector(".review-finding.error");
    const firstTechnicalFinding = reviewResults.querySelector(".review-finding.technical");
    (firstError || firstTechnicalFinding).scrollIntoView({ block: "center", behavior: "smooth" });
  } else {
    formStatus.textContent = "Preview generated. Changes to the form will update it automatically.";
    formStatus.classList.remove("error");
  }
});

form.addEventListener("input", () => {
  if (reviewGenerated) renderReview();
  updateGeneratedPreview();
});
form.addEventListener("change", () => {
  if (reviewGenerated) renderReview();
  updateGeneratedPreview();
});
loadExampleButton.addEventListener("click", loadExample);
reviewButton.addEventListener("click", () => {
  reviewGenerated = true;
  renderReview();
});

exportButton.addEventListener("click", () => {
  if (!previewGenerated || exportButton.disabled) return;
  window.print();
});

exportWordButton.addEventListener("click", async () => {
  if (!previewGenerated || exportWordButton.disabled) return;

  try {
    await window.exportSopAsWord(form, reviewFindings);
    formStatus.textContent = "Word document downloaded. Review its page breaks and content before approval.";
    formStatus.classList.remove("error");
  } catch (error) {
    formStatus.textContent = `Word export failed: ${error.message}`;
    formStatus.classList.add("error");
  }
});
