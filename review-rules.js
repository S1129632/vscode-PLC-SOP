function createFinding(code, severity, title, detail, source) {
  return { code, severity, title, detail, source };
}

function hasAny(text, patterns) {
  return patterns.some((pattern) => pattern.test(text));
}

function isEmpty(value) {
  return String(value ?? "").trim() === "";
}

function reviewDraft(draft) {
  const fields = Object.fromEntries(
    Object.entries(draft).map(([name, value]) => [name, String(value ?? "").trim()])
  );
  const content = [
    fields.title,
    fields.purpose,
    fields.audience,
    fields.mustHave,
    fields.summary,
    fields.procedure,
    fields.reference
  ].join("\n");
  const normalized = content.toLowerCase();
  const findings = [];

  for (const [name, label] of [
    ["title", "SOP title"],
    ["author", "Author"],
    ["revision", "Revision number"],
    ["date", "Date"]
  ]) {
    if (isEmpty(fields[name])) {
      findings.push(createFinding(
        `missing-${name}`,
        "warning",
        `Add ${label.toLowerCase()}`,
        `${label} is blank and is required before the SOP can be completed.`,
        "Document control"
      ));
    }
  }

  for (const [name, label] of [["title", "SOP title"], ["author", "Author"]]) {
    if (/\b(?:replace with|enter (?:your|the)|your name|placeholder|tbd|todo)\b/i.test(fields[name])) {
      findings.push(createFinding(
        `placeholder-${name}`,
        "warning",
        `Replace the example ${label.toLowerCase()}`,
        `${label} appears to contain placeholder text and should be completed before approval.`,
        "Document control"
      ));
    }
  }

  for (const [name, label, allowNotApplicable] of [
    ["purpose", "Purpose", false],
    ["audience", "Who", false],
    ["mustHave", "Must Have", true],
    ["summary", "Summary Must Do's", true],
    ["procedure", "Procedure / engineering notes", false]
  ]) {
    const value = String(fields[name] ?? "").toLowerCase();
    if (isEmpty(value) || (!allowNotApplicable && /^(n\/a|not applicable)$/i.test(value))) {
      findings.push(createFinding(
        `missing-${name}`,
        "warning",
        `Review the ${label} section`,
        `${label} is empty. Add relevant information or, where appropriate, state N/A.`,
        "SOP template"
      ));
    }
  }

  if (/\b1756[- ]RM094[- ]EN[- ]P\b/i.test(fields.reference)) {
    findings.push(createFinding(
      "outdated-rm094-identifier",
      "error",
      "Correct the 1756-RM094 publication identifier",
      "The supplied September 2025 manual is 1756-RM094N-EN-P, not 1756-RM094-EN-P.",
      "1756-RM094N-EN-P, September 2025, cover and publication footer"
    ));
  }

  const usesUm001 = /\b1756[- ]UM001Q[- ]EN[- ]P\b/i.test(fields.reference);
  const claimsBroadControllerScope =
    /\b(?:all|any|every)\s+(?:(?:ethernet[- ]connected|ethernet)\s+)?(?:plcs?|controllers?)\b/i.test(content);

  if (usesUm001 && claimsBroadControllerScope) {
    findings.push(createFinding(
      "um001-scope-overclaim",
      "error",
      "Narrow the controller scope",
      "The cited 1756-UM001Q manual covers ControlLogix 5570/5560 controllers; it does not support a procedure for all PLCs or controller families.",
      "1756-UM001Q-EN-P, scope and Chapter 3"
    ));
  } else if (usesUm001 && /\bgo(?:ing)? online\b/i.test(content) &&
      !/\b5570\b/i.test(content) && !/\b5560\b/i.test(content)) {
    findings.push(createFinding(
      "um001-model-scope",
      "warning",
      "Verify the cited manual matches the controller",
      "The cited 1756-UM001Q manual is specific to ControlLogix 5570/5560. Confirm the procedure and controller family match, or cite the applicable model-specific manual.",
      "1756-UM001Q-EN-P, title and Chapter 3"
    ));
  }

  if (/\bgo(?:ing)? online\b/i.test(content)) {
    const check = (code, condition, title, detail, source) => {
      if (!condition) findings.push(createFinding(code, "warning", title, detail, source));
    };

    check(
      "missing-work-authorization",
      hasAny(normalized, [/\bauthori[sz](?:ed|ation)\b/, /\bpermit\b/, /\bchange control\b/]),
      "Confirm work authorization",
      "State the required site authorization, permit, or change-control approval and who must approve the connection.",
      "NIST SP 800-82r3, risk management guidance; site procedures"
    );
    check(
      "missing-operator-coordination",
      /\b(?:operator|control[- ]room)\b/i.test(content) &&
        /\b(?:approval|coordinate|coordination|notify|confirm)\b/i.test(content),
      "Specify operator coordination",
      "Describe the required control-room/operator coordination and process-state check before connecting.",
      "NIST SP 800-82r3, OT risk management guidance; site procedures"
    );
    check(
      "missing-target-identification",
      hasAny(normalized, [
        /\bcontroller identity\b/,
        /\basset identifier\b/,
        /\bcontroller (?:family|model)\b/,
        /\btarget controller\b/
      ]),
      "Require positive target identification",
      "Require the controller identity/model to be checked against an authorised asset record before going online.",
      "1756-UM001Q-EN-P, Chapter 3, communication path and go-online procedure"
    );
    check(
      "missing-approved-path",
      /\b(?:approved|authori[sz]ed|site[- ]controlled)\b.{0,60}\b(?:ethernet|communication|network)\s+(?:path|route|network)\b/i.test(content) ||
        /\bcommunication path\b/i.test(content),
      "Specify the approved communication path",
      "Require the path to come from current site-controlled records; do not infer or change network settings.",
      "1756-UM001Q-EN-P, Chapter 3; ENET-UM006C-EN-P, network configuration"
    );
    check(
      "missing-software-version",
      /\bworkstation\b/i.test(content) &&
        /\b(?:studio 5000|logix designer)\b/i.test(content) &&
        /\bversion\b/i.test(content),
      "Identify the approved workstation and software version",
      "Specify that the approved engineering workstation and compatible, site-approved Studio 5000 Logix Designer version must be verified.",
      "1756-UM001Q-EN-P; version-specific Studio 5000 Online Help"
    );
    check(
      "missing-stop-condition",
      hasAny(normalized, [
        /\bstop\b.{0,80}\b(?:if|when)\b/,
        /\bdo not proceed\b/,
        /\bcancel\b.{0,80}\b(?:if|when)\b/,
        /\bescalat(?:e|ion)\b/
      ]),
      "Add a stop and escalation condition",
      "State what to do if the target, communication path, project comparison, or process state is uncertain or unexpected.",
      "1756-UM001Q-EN-P, Chapter 3; site procedures"
    );

    const readOnlyIntent = hasAny(normalized, [
      /\bread[- ]only\b/,
      /\bobserve only\b/,
      /\bview(?:ing)? (?:the )?(?:status|state)\b/,
      /\bmonitor(?:ing)? (?:the )?(?:status|state)\b/
    ]);
    if (readOnlyIntent) {
      const actions = /\b(?:upload|download|edit|force|toggle|inhibit)\b|\bchange controller mode\b/gi;
      const negation = /\b(?:do not|don't|must not|never|without|prohibit(?:ed)?|not permitted)\b/i;
      let action = actions.exec(content);
      let permittedAction = false;
      while (action) {
        const previousBoundary = Math.max(
          content.lastIndexOf(".", action.index - 1),
          content.lastIndexOf(";", action.index - 1),
          content.lastIndexOf("\n", action.index - 1)
        );
        const precedingText = content.slice(previousBoundary + 1, action.index);
        if (!negation.test(precedingText)) {
          permittedAction = true;
          break;
        }
        action = actions.exec(content);
      }

      check(
        "missing-read-only-boundary",
        !permittedAction && hasAny(normalized, [
          /\bdo not\b/,
          /\bmust not\b/,
          /\bread[- ]only\b/,
          /\bwithout (?:editing|changing|uploading|downloading)\b/
        ]),
        permittedAction ? "Review potentially change-making actions" : "State the read-only boundary",
        permittedAction
          ? "This draft describes viewing status but also appears to permit an upload, download, edit, force, toggle, inhibit, or mode change. Confirm the intended scope against the approved work instruction."
          : "For a status-only task, explicitly prohibit unapproved uploads, downloads, edits, forces, I/O changes, and controller-mode changes.",
        "1756-UM001Q-EN-P, Chapter 3, separate upload/download/mode procedures; site authorization"
      );
    }

    check(
      "missing-closeout",
      /\b(?:offline|disconnect|close (?:the )?(?:session|project))\b/i.test(content) &&
        /\b(?:record|log|document)\b/i.test(content),
      "Add closeout and recording steps",
      "Describe how to end the session and record the asset, outcome, and any warnings in the approved site record.",
      "Site procedures; NIST SP 800-82r3, monitoring and accountability guidance"
    );

    if (!/\b(?:least privilege|minimum privileges|minimum permissions|approved (?:user )?account|individual account|named account)\b/i.test(content)) {
      findings.push(createFinding(
        "confirm-account-privileges",
        "info",
        "Confirm account permissions under site policy",
        "The draft does not state which account or permission level to use. Check that the approved OT account is attributable to the engineer and has only the access needed for the task; follow site policy.",
        "NIST SP 800-82r3, §6.2.1, p. 99"
      ));
    }

    if (!/\b(?:ot network|ot segment|network segment|segmented network|security zone)\b/i.test(content)) {
      findings.push(createFinding(
        "confirm-ot-segment",
        "info",
        "Confirm the approved OT network segment",
        "The draft refers to an approved path but does not name its OT segment or security zone. Confirm the route against current site records; do not guess addresses or change network settings.",
        "NIST SP 800-82r3, network segmentation guidance, pp. 73 and 102"
      ));
    }
  }

  return findings;
}

const reviewApi = { reviewDraft };

if (typeof module !== "undefined" && module.exports) {
  module.exports = reviewApi;
} else {
  globalThis.SopReview = reviewApi;
}
