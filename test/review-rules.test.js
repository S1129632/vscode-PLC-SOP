const test = require("node:test");
const assert = require("node:assert/strict");
const { reviewDraft } = require("../review-rules.js");

const exampleDraft = {
  title: "Example SOP: Going Online with a ControlLogix 5570/5560 via Ethernet",
  author: "EXAMPLE - replace with authorised author",
  revision: "0",
  date: "2026-12-06",
  purpose: "Connect an authorised workstation to view the online status of a ControlLogix 5570/5560 controller.",
  audience: "Authorised controls engineers.",
  mustHave: "Approved work authorisation and change control; task-specific risk assessment; control-room approval; approved workstation and software version; verified communication path.",
  summary: "Confirm authorisation and process state, verify the asset and path, go online to observe status only, then go offline and record the outcome.",
  procedure: "1. Confirm the permit, change control, risk assessment, and operator approval. 2. Verify the asset identifier, controller family/model, approved engineering workstation, Studio 5000 version, and approved Ethernet path. 3. Check controller identity before proceeding; stop if uncertain. 4. Go online only to view status. Do not upload or download. Do not edit logic, change controller mode, force or toggle I/O, or inhibit devices. 5. Go offline, close the session, and record the result.",
  reference: "1756-UM001Q-EN-P; 1756-RM094N-EN-P"
};

test("flags outdated reference publication identifier", () => {
  const findings = reviewDraft({
    ...exampleDraft,
    reference: "1756-RM094-EN-P"
  });

  assert.ok(findings.some((finding) => finding.code === "outdated-rm094-identifier"));
});

test("does not flag the corrected RM094N identifier", () => {
  const findings = reviewDraft(exampleDraft);

  assert.ok(!findings.some((finding) => finding.code === "outdated-rm094-identifier"));
});

test("flags broad scope when citing the model-specific UM001 manual", () => {
  const findings = reviewDraft({
    ...exampleDraft,
    title: "Go Online with all Ethernet-connected PLCs",
    purpose: "This procedure applies to all PLCs.",
    reference: "1756-UM001Q-EN-P"
  });

  assert.ok(findings.some((finding) => finding.code === "um001-scope-overclaim"));
});

test("flags missing go-online safeguards and required document fields", () => {
  const findings = reviewDraft({
    title: "Go online",
    purpose: "View controller status.",
    procedure: "Go online and view status.",
    reference: "1756-UM001Q-EN-P"
  });
  const codes = findings.map((finding) => finding.code);

  assert.ok(codes.includes("missing-author"));
  assert.ok(codes.includes("missing-approved-path"));
  assert.ok(codes.includes("missing-target-identification"));
  assert.ok(codes.includes("missing-read-only-boundary"));
  assert.ok(codes.includes("confirm-account-privileges"));
});

test("flags example placeholders in document control", () => {
  const findings = reviewDraft(exampleDraft);

  assert.ok(findings.some((finding) => finding.code === "placeholder-author"));
});

test("distinguishes prohibited actions from permitted actions in a status-only task", () => {
  const safeFindings = reviewDraft(exampleDraft);
  const unsafeFindings = reviewDraft({
    ...exampleDraft,
    procedure: "Go online to view status. Do not upload the offline project. Then upload the controller project."
  });

  assert.ok(!safeFindings.some((finding) => finding.code === "missing-read-only-boundary"));
  assert.ok(unsafeFindings.some((finding) => finding.code === "missing-read-only-boundary"));
});
