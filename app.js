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
    title: "Example SOP: Rockwell PLC Backup via Ethernet",
    author: "EXAMPLE - replace with authorised author",
    revision: "Example draft",
    date: getLocalDateInputValue(),
    purpose:
      "This sanitised example illustrates the structure of a procedure for an authorised backup of a Rockwell PLC project using an approved engineering workstation, a controlled online connection, and a project repository. It is not a validated work instruction and intentionally omits site-specific network details, internal contacts, and software navigation. Confirm the exact controller family, software version, and approved connection and backup steps from current controlled site documents before use.",
    audience:
      "Authorised controls or maintenance personnel who are trained and approved for the specific PLC backup task.",
    mustHave:
      "Approved work authorisation and any required change control; task-specific risk assessment and safety controls; confirmation from site operations that conditions permit the work; verified PLC asset and approved communication path; approved engineering workstation, compatible software, and repository access. Use current controlled site documents for site-specific requirements.",
    summary:
      "1. Confirm authorisation, risk controls, and operational readiness.\n2. Verify the PLC identity, project, software version, and approved connection path from controlled records.\n3. Use the approved engineering workstation and site procedure to establish the online connection and perform the authorised backup.\n4. Verify and record the backup in the approved repository.\n5. Go offline, close the project, complete required workstation closeout, and report discrepancies.",
    procedure:
      "1. Confirm that the task is authorised. Review the task-specific risk assessment and safety controls, and confirm with the responsible site personnel that operating conditions permit the work. Stop if approval is missing or conditions are uncertain.\n2. Verify the PLC asset, manufacturer, family/model, project, engineering software version, and approved communication path against current controlled records. Do not guess or infer site network values.\n3. Use the approved engineering workstation and follow the current site-controlled procedure to establish the online connection. Do not change PLC network settings or workstation configuration except where the approved procedure explicitly requires it.\n4. Before going online, verify the displayed target and controller status against the approved asset record and applicable model manual. Stop and escalate if the identity, project, status, or connection is unexpected.\n5. Perform only the authorised backup steps in the approved manufacturer and site procedures. If a project comparison, transfer prompt, or target identity is unclear, stop and contact the responsible controls authority. Do not download to or modify the PLC unless separately authorised under approved change control and risk assessment.\n6. Verify that the backup is stored in the approved repository. Record the work using the site's required versioning and documentation process.\n7. Go offline, close the project and engineering software, and restore workstation settings only as directed by the approved site procedure. Record the outcome and report faults, communication errors, or discrepancies through the approved escalation route.\n\nThis sanitised example omits site-specific addresses, internal contacts, detailed software navigation, and exact repository comments. Replace the high-level steps only from current controlled documents.",
    reference:
      "Applicable Rockwell PLC and engineering-software manuals for the verified controller model and version; current company-controlled work authorisation, OT access, and backup procedures.",
    changeSummary: "Sanitised high-level example based on the supplied manual SOP; not an approved work instruction."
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
