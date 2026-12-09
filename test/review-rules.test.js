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
  summary: "Confirm authorisation and process state, verify the asset and approved IP addressing from current site-controlled records, go online to observe status only, then go offline and record the outcome.",
  procedure: "1. Confirm the permit, change control, risk assessment, and operator approval. 2. Verify the asset identifier, controller family/model, approved engineering workstation, Studio 5000 version, approved IP addressing and Ethernet path against current asset records. 3. Do not scan networks or change the PLC's IP/network settings. 4. Check controller identity before proceeding; stop and escalate if uncertain or if a duplicate IP/address conflict appears. 5. Confirm the PLC is powered and check model-specific status/fault indicators against the applicable manual; stop and escalate unexpected indications. 6. Go online only to view status. Do not upload or download. Do not edit logic, change controller mode, force or toggle I/O, or inhibit devices. 7. Go offline, close the session, and record the result.",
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

test("flags the superseded ENET-UM001 reference unless its replacement is cited", () => {
  const outdatedFindings = reviewDraft({
    ...exampleDraft,
    reference: "ENET-UM001"
  });
  const updatedFindings = reviewDraft({
    ...exampleDraft,
    reference: "ENET-UM001; replacement: ENET-UM006C-EN-P"
  });

  assert.ok(outdatedFindings.some((finding) => finding.code === "superseded-enet-um001"));
  assert.ok(!updatedFindings.some((finding) => finding.code === "superseded-enet-um001"));
});

test("flags 1756-PM001 when it is cited without clarifying it is a manual list", () => {
  const findings = reviewDraft({
    ...exampleDraft,
    reference: "1756-PM001, Import/Export manual"
  });
  const clarifiedFindings = reviewDraft({
    ...exampleDraft,
    reference: "1756-PM001, one-page manual list; Import/Export is covered by 1756-RM014D-EN-P"
  });

  assert.ok(findings.some((finding) => finding.code === "pm001-is-manual-list"));
  assert.ok(!clarifiedFindings.some((finding) => finding.code === "pm001-is-manual-list"));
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

test("flags turning the laptop off before work but allows shutdown after work", () => {
  const incorrectInstruction = reviewDraft({
    ...exampleDraft,
    procedure: "Turn the laptop off before working on the PLC."
  }).find((finding) => finding.code === "power-off-laptop-before-work");
  const prohibitedAction = reviewDraft({
    ...exampleDraft,
    procedure: "Do not turn the laptop off before working on the PLC."
  });
  const afterWorkShutdown = reviewDraft({
    ...exampleDraft,
    procedure: "After work, go offline and close the project before shutting down the maintenance laptop."
  });

  assert.ok(incorrectInstruction);
  assert.equal(incorrectInstruction.severity, "error");
  assert.match(incorrectInstruction.correction, /Power on the maintenance laptop/);
  assert.ok(!prohibitedAction.some((finding) => finding.code === "power-off-laptop-before-work"));
  assert.ok(!afterWorkShutdown.some((finding) => finding.code === "power-off-laptop-before-work"));
});

test("flags powering off the PLC during online access but allows an explicit prohibition", () => {
  const incorrectInstruction = reviewDraft({
    ...exampleDraft,
    procedure: "Before going online, turn the PLC off."
  }).find((finding) => finding.code === "power-off-plc-during-online-task");
  const prohibitedAction = reviewDraft({
    ...exampleDraft,
    procedure: "Do not turn the PLC off before going online."
  });

  assert.ok(incorrectInstruction);
  assert.equal(incorrectInstruction.severity, "error");
  assert.match(incorrectInstruction.correction, /Keep the PLC powered/);
  assert.ok(!prohibitedAction.some((finding) => finding.code === "power-off-plc-during-online-task"));
});

test("requires a model-specific controller readiness check without assuming every LED is green", () => {
  const missingCheck = reviewDraft({
    ...exampleDraft,
    procedure: "Verify the controller identity, then go online."
  });
  const completedCheck = reviewDraft({
    ...exampleDraft,
    procedure: "Confirm the PLC is powered and healthy; check the model-specific status and fault indicators against the applicable manual. Stop if unexpected."
  });

  assert.ok(missingCheck.some((finding) => finding.code === "missing-controller-readiness-check"));
  assert.ok(!completedCheck.some((finding) => finding.code === "missing-controller-readiness-check"));
});

test("flags reversed upload/download directions and accepts correct terminology", () => {
  const incorrectDirections = reviewDraft({
    ...exampleDraft,
    procedure: `${exampleDraft.procedure} Upload the project to the PLC. Download the project from the controller.`
  });
  const correctDirections = reviewDraft({
    ...exampleDraft,
    procedure: `${exampleDraft.procedure} Upload the project from the PLC to the workstation, then download the approved project from the workstation to the PLC.`
  });
  const prohibitedDirections = reviewDraft({
    ...exampleDraft,
    procedure: `${exampleDraft.procedure} Do not upload to the PLC. Never download from the controller.`
  });

  assert.ok(incorrectDirections.some((finding) => finding.code === "incorrect-upload-direction" && finding.severity === "error"));
  assert.ok(incorrectDirections.some((finding) => finding.code === "incorrect-download-direction" && finding.severity === "error"));
  assert.ok(!correctDirections.some((finding) => ["incorrect-upload-direction", "incorrect-download-direction"].includes(finding.code)));
  assert.ok(!prohibitedDirections.some((finding) => ["incorrect-upload-direction", "incorrect-download-direction"].includes(finding.code)));
});

test("checks upload/download directions even when the procedure does not say go online", () => {
  const incorrectDirections = reviewDraft({
    ...exampleDraft,
    title: "PLC project transfer",
    procedure: "Upload the project from the workstation to the controller. Download the project from the PLC to the laptop."
  });
  const prohibitedDirections = reviewDraft({
    ...exampleDraft,
    title: "PLC project transfer",
    procedure: "Do not upload to the PLC. Never download from the controller."
  });

  assert.ok(incorrectDirections.some((finding) => finding.code === "incorrect-upload-direction"));
  assert.ok(incorrectDirections.some((finding) => finding.code === "incorrect-download-direction"));
  assert.ok(!prohibitedDirections.some((finding) => ["incorrect-upload-direction", "incorrect-download-direction"].includes(finding.code)));
});

test("flags Mitsubishi platform text when the cited scope is Rockwell", () => {
  const findings = reviewDraft({
    ...exampleDraft,
    title: "Mitsubishi PLC online access",
    purpose: "Connect to the Mitsubishi PLC using its approved engineering software."
  });

  const mismatch = findings.find((finding) => finding.code === "controller-platform-mismatch");
  assert.ok(mismatch);
  assert.equal(mismatch.severity, "error");
  assert.match(mismatch.correction, /Mitsubishi documentation/);
});

test("flags common grammar and technical-writing issues with suggestions", () => {
  const findings = reviewDraft({
    ...exampleDraft,
    procedure: "The PLC are ready. Check it using a Ethernet connection. Verify the the IP address as needed."
  });
  const codes = findings.map((finding) => finding.code);

  assert.ok(codes.includes("grammar-plc-agreement"));
  assert.ok(codes.includes("grammar-ethernet-article"));
  assert.ok(codes.includes("repeated-word"));
  assert.ok(codes.includes("vague-instruction-wording"));
  assert.ok(findings
    .filter((finding) => ["grammar-plc-agreement", "grammar-ethernet-article", "repeated-word", "vague-instruction-wording"].includes(finding.code))
    .every((finding) => finding.correction));
});

test("flags the Mitsubishi spelling and treats the misspelling as a platform mention", () => {
  const findings = reviewDraft({
    ...exampleDraft,
    title: "Mitshubishi PLC procedure",
    procedure: "Check the Mitshubishi PLC."
  });
  const codes = findings.map((finding) => finding.code);

  assert.ok(codes.includes("misspelled-mitsubishi"));
  assert.ok(codes.includes("controller-platform-mismatch"));
});

test("requires approved IP records, a no-change boundary, and a duplicate-address stop response", () => {
  const findings = reviewDraft({
    ...exampleDraft,
    title: "Go online via Ethernet",
    summary: "Go online to view status and stop if uncertain.",
    procedure: "Go online via Ethernet to view status. Stop if uncertain."
  });
  const codes = findings.map((finding) => finding.code);

  assert.ok(codes.includes("missing-approved-ip-record"));
  assert.ok(codes.includes("missing-ip-change-boundary"));
  assert.ok(codes.includes("missing-ip-conflict-response"));
  const ipFinding = findings.find((finding) => finding.code === "missing-approved-ip-record");
  assert.match(ipFinding.correction, /PLC IP address\/range/);
});

test("requires Octoplant records, approved IP Switcher profile, project checkout, and version closeout", () => {
  const findings = reviewDraft({
    ...exampleDraft,
    title: "Go online via Ethernet",
    summary: "Go online to view status.",
    procedure: "Go online via Ethernet to view status."
  });
  const codes = findings.map((finding) => finding.code);

  assert.ok(codes.includes("missing-octoplant-ip-records"));
  assert.ok(codes.includes("missing-ip-switcher-profile"));
  assert.ok(codes.includes("missing-octoplant-project-checkout"));
  assert.ok(codes.includes("missing-octoplant-version-comment"));
  assert.ok(codes.includes("missing-octoplant-upload-policy"));
});

test("accepts the verified-target upload-only mismatch workflow", () => {
  const procedure = [
    "In Octoplant, verify the PLC IP assignment and the maintenance laptop IP profile against current site-controlled asset records.",
    "Use IP Switcher to apply the site-approved profile to the maintenance laptop. Do not change the PLC IP address.",
    "In Octoplant, check out the correct PLC project and open it through Octoplant using the associated Studio 5000 Logix Designer version.",
    "Verify the controller identity, address, and communication path. If the asset, address, path, or displayed target does not match, stop and escalate.",
    "If the controller identity and path are verified but the project comparison indicates that the controller project differs from the checked-out project, upload the project from the PLC; never download to it.",
    "In the Connected to Upload confirmation, verify the displayed controller and project before selecting Upload.",
    "Save the project as a new version in Octoplant and add a comment describing the work performed."
  ].join(" ");
  const findings = reviewDraft({
    ...exampleDraft,
    title: "Go online via Ethernet",
    purpose: "Use Octoplant to connect to the authorised controller.",
    mustHave: "Approved work authorisation and operator approval.",
    summary: procedure,
    procedure,
    reference: "1756-UM001Q-EN-P; ENET-UM006C-EN-P; NIST SP 800-82r3"
  });
  const codes = findings.map((finding) => finding.code);

  assert.ok(!codes.includes("missing-octoplant-ip-records"));
  assert.ok(!codes.includes("missing-ip-switcher-profile"));
  assert.ok(!codes.includes("missing-ip-change-boundary"));
  assert.ok(!codes.includes("missing-octoplant-project-checkout"));
  assert.ok(!codes.includes("missing-octoplant-version-comment"));
  assert.ok(!codes.includes("missing-octoplant-upload-policy"));
  assert.ok(!codes.includes("incorrect-upload-direction"));
  assert.ok(!codes.includes("incorrect-download-direction"));
  assert.ok(!codes.includes("incorrect-download-on-project-mismatch"));
});

test("flags Download as the wrong action for a verified project mismatch", () => {
  const findings = reviewDraft({
    ...exampleDraft,
    title: "Go online via Ethernet",
    summary: "If the verified controller project differs from the checked-out project, upload the project from the PLC to the workstation; never download to the PLC.",
    procedure: "Use the Go Online command. If the controller identity and path are verified but the project comparison indicates that the controller project differs from the checked-out project, download the project from the PLC to the workstation; never download a project to the PLC."
  });
  const finding = findings.find((item) => item.code === "incorrect-download-on-project-mismatch");

  assert.ok(finding);
  assert.equal(finding.severity, "error");
  assert.match(finding.title, /Upload from the PLC/);
  assert.match(finding.detail, /upload the project from the PLC/);
  assert.match(finding.correction, /Replace the incorrect instruction/);
});

test("flags proposed active OT network scanning for review", () => {
  const safeFindings = reviewDraft(exampleDraft);
  const findings = reviewDraft({
    ...exampleDraft,
    procedure: `${exampleDraft.procedure} Scan the OT network to find the controller.`
  });

  assert.ok(!safeFindings.some((finding) => finding.code === "review-active-network-scanning"));
  assert.ok(findings.some((finding) => finding.code === "review-active-network-scanning"));
});

test("asks for site approval and monitoring when remote access is in scope", () => {
  const outOfScopeFindings = reviewDraft({
    ...exampleDraft,
    procedure: `${exampleDraft.procedure} Remote access is not in scope.`
  });
  const findings = reviewDraft({
    ...exampleDraft,
    procedure: `${exampleDraft.procedure} Use remote access to connect.`
  });
  const controlledFindings = reviewDraft({
    ...exampleDraft,
    procedure: `${exampleDraft.procedure} Use site-approved remote access with session logging and monitoring.`
  });

  assert.ok(!outOfScopeFindings.some((finding) => finding.code === "review-remote-access-controls"));
  assert.ok(findings.some((finding) => finding.code === "review-remote-access-controls"));
  assert.ok(!controlledFindings.some((finding) => finding.code === "review-remote-access-controls"));
});

test("flags example placeholders in document control", () => {
  const findings = reviewDraft(exampleDraft);
  const codes = findings.map((finding) => finding.code);

  assert.ok(findings.some((finding) => finding.code === "placeholder-author"));
  assert.ok(!codes.includes("missing-approved-ip-record"));
  assert.ok(!codes.includes("missing-ip-change-boundary"));
  assert.ok(!codes.includes("missing-ip-conflict-response"));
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
