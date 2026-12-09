function createFinding(code, severity, title, detail, source, correction) {
  const finding = { code, severity, title, detail, source };
  if (correction) finding.correction = correction;
  return finding;
}

function hasAny(text, patterns) {
  return patterns.some((pattern) => pattern.test(text));
}

function isProhibitedInstruction(text, actionStart, actionEnd) {
  const previousBoundary = Math.max(
    text.lastIndexOf(".", actionStart - 1),
    text.lastIndexOf(";", actionStart - 1),
    text.lastIndexOf("\n", actionStart - 1)
  );
  const precedingText = text.slice(previousBoundary + 1, actionStart);
  const followingText = text.slice(actionEnd, actionEnd + 60);
  return /\b(?:do not|don't|must not|never|avoid|should not|not permitted|prohibited)\b/i.test(precedingText) ||
    /\b(?:wrong|incorrect|unsafe|not correct)\s+to\s*$/i.test(precedingText) ||
    /^\s*(?:(?:is|would be|should be)\s+)?(?:wrong|incorrect|unsafe|not correct|not permitted|prohibited)\b/i.test(followingText);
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

  if (/\bgo(?:ing)? online\b/i.test(content)) {
    const powerOffActions =
      /\b(?:(?:turn|switch|power)\s+(?:the\s+)?(?:PLC|controller)\s+(?:off|down)|(?:shut\s+down|power\s+off|switch\s+off|turn\s+off|de[- ]energiz(?:e|ed)|de[- ]energis(?:e|ed))\s+(?:the\s+)?(?:PLC|controller)|(?:PLC|controller)\s+(?:must|should|needs to|is required to|is to)\s+be\s+(?:(?:powered|switched|turned)\s+)?off)\b/gi;
    let powerOffAction = powerOffActions.exec(content);
    while (powerOffAction) {
      if (!isProhibitedInstruction(
        content,
        powerOffAction.index,
        powerOffAction.index + powerOffAction[0].length
      )) {
        findings.push(createFinding(
          "power-off-plc-during-online-task",
          "error",
          "Do not power off the PLC during online access",
          "This draft instructs staff to switch off or de-energize the controller in a procedure that requires going online. Keep the PLC powered for this task; any isolation or shutdown must be handled under a separate approved procedure.",
          "Scope of online access procedure; applicable controller manual and approved site isolation procedure",
          "Keep the PLC powered during online access. If the task requires isolation or shutdown, stop and follow the separate approved procedure."
        ));
        break;
      }
      powerOffAction = powerOffActions.exec(content);
    }

    const readinessActions = "\\b(?:check|confirm|verify|inspect|ensure|review)\\b";
    const controllerMention = "\\b(?:PLC|controller)\\b";
    const checksControllerPower = new RegExp(
      `${readinessActions}.{0,80}${controllerMention}.{0,80}\\b(?:powered|energized|energised|power is on)\\b|` +
      `${readinessActions}.{0,80}\\b(?:powered|energized|energised|power is on)\\b.{0,80}${controllerMention}`,
      "i"
    ).test(content);
    const checksControllerHealth = new RegExp(
      `${readinessActions}.{0,80}${controllerMention}.{0,80}\\b(?:healthy|operating state|status|fault|indicator|LED)\\b|` +
      `${readinessActions}.{0,80}\\b(?:healthy|operating state|status|fault|indicator|LED)\\b.{0,80}${controllerMention}`,
      "i"
    ).test(content);
    const stopsForUnexpectedControllerState =
      /\bstop\b.{0,80}\b(?:fault|unexpected|abnormal|unhealthy|status|indicator|LED)\b/i.test(content) ||
      /\b(?:fault|unexpected|abnormal|unhealthy|status|indicator|LED)\b.{0,80}\b(?:stop|escalat|do not proceed)\b/i.test(content);
    if (!checksControllerPower || !checksControllerHealth || !stopsForUnexpectedControllerState) {
      findings.push(createFinding(
        "missing-controller-readiness-check",
        "warning",
        "Check the PLC is powered and healthy before going online",
        "Add a precondition to confirm the controller is powered and in its expected operating state. Check the exact model's status/fault indicators against its applicable manual; do not assume every indicator must be green. Stop and escalate unexpected status or faults.",
        "Applicable controller user manual and approved site operating procedure",
        "Before connecting, confirm the PLC is powered and in the expected operating state. Check the model-specific status/fault indicators against the applicable manual; stop and escalate any fault or unexpected indication."
      ));
    }

  }

  const incorrectTransferDirections = [
    {
      code: "incorrect-upload-direction",
      pattern: /\bupload\b(?:(?!\b(?:upload|download)\b|[.;\n])[\s\S]){0,100}\b(?:from\s+(?:the\s+)?(?:workstation|maintenance laptop|laptop|computer|PC)|to\s+(?:the\s+)?(?:PLC|controller))\b/gi,
      direction: "Upload transfers the project from the PLC/controller to the workstation, not from the workstation or to the controller."
    },
    {
      code: "incorrect-download-direction",
      pattern: /\bdownload\b(?:(?!\b(?:upload|download)\b|[.;\n])[\s\S]){0,100}\b(?:from\s+(?:the\s+)?(?:PLC|controller)|to\s+(?:the\s+)?(?:workstation|maintenance laptop|laptop|computer|PC))\b/gi,
      direction: "Download transfers a project from the workstation to the PLC/controller, not from the controller or to the workstation."
    }
  ];
  for (const { code, pattern, direction } of incorrectTransferDirections) {
    let transfer = pattern.exec(content);
    while (transfer) {
      if (!isProhibitedInstruction(content, transfer.index, transfer.index + transfer[0].length)) {
        findings.push(createFinding(
          code,
          "error",
          "Correct the upload/download direction",
          `${direction} Check the transfer direction against the approved work instruction before proceeding.`,
          "1756-UM001Q-EN-P, Chapter 3, pp. 58–62; applicable controller/software documentation",
          "Use Rockwell terminology precisely: upload from the PLC to the workstation; download from the workstation to the PLC. Do not download to an unverified controller."
        ));
        break;
      }
      transfer = pattern.exec(content);
    }
  }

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

  const laptopShutdownActions =
    /\b(?:turn|switch|power)\s+(?:the\s+)?(?:maintenance[- ]?)?laptop\s+(?:off|down)\b|\b(?:shut\s+down|power\s+off|switch\s+off|turn\s+off)\s+(?:the\s+)?(?:maintenance[- ]?)?laptop\b/gi;
  let laptopShutdownAction = laptopShutdownActions.exec(content);
  while (laptopShutdownAction) {
    const actionIndex = laptopShutdownAction.index;
    const previousBoundary = Math.max(
      content.lastIndexOf(".", actionIndex - 1),
      content.lastIndexOf(";", actionIndex - 1),
      content.lastIndexOf("\n", actionIndex - 1)
    );
    const precedingText = content.slice(previousBoundary + 1, actionIndex);
    const followingText = content.slice(actionIndex + laptopShutdownAction[0].length, actionIndex + laptopShutdownAction[0].length + 100);
    const shutdownIsProhibited =
      /\b(?:do not|don't|must not|never|avoid|should not|not permitted|prohibited)\b/i.test(precedingText);
    const shutdownIsBeforeWork =
      /\b(?:before|prior to)\b.{0,60}\b(?:work(?:ing)?|connect(?:ing)?|go(?:ing)? online|start(?:ing)?|begin(?:ning)?)\b/i.test(followingText) ||
      /\b(?:before|prior to)\b.{0,60}\b(?:work(?:ing)?|connect(?:ing)?|go(?:ing)? online|start(?:ing)?|begin(?:ning)?)\b/i.test(precedingText);

    if (shutdownIsBeforeWork && !shutdownIsProhibited) {
      findings.push(createFinding(
        "power-off-laptop-before-work",
        "error",
        "Keep the maintenance laptop powered on for the work",
        "The laptop must be powered on to run IP Switcher and the required PLC software. Do not instruct staff to switch it off before connecting or carrying out the authorised task.",
        "Company Octoplant and IP Switcher workflow supplied for this SOP",
        "Power on the maintenance laptop, apply the site-approved IP Switcher profile, and use the required software for the authorised task. After work, go offline and close the session before shutting down only if site procedure requires it."
      ));
      break;
    }

    laptopShutdownAction = laptopShutdownActions.exec(content);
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
      "1756-RM094N-EN-P, September 2025, cover and publication footer",
      "Use the correct publication identifier: 1756-RM094N-EN-P."
    ));
  }

  const referencesSupersededEnetManual = /\bENET[- ]UM001\b/i.test(fields.reference);
  const referencesReplacementEnetManual = /\bENET[- ]UM006(?:C(?:[- ]EN[- ]P)?)?\b/i.test(fields.reference);
  if (referencesSupersededEnetManual && !referencesReplacementEnetManual) {
    findings.push(createFinding(
      "superseded-enet-um001",
      "warning",
      "Check the superseded ENET-UM001 reference",
      "The supplied ENET-UM001 cover states that it has been replaced by ENET-UM006. Cite and verify the applicable replacement manual for current network-device guidance.",
      "ENET-UM001 cover; ENET-UM006C-EN-P",
      "For current network-device guidance, cite the supplied replacement: ENET-UM006C-EN-P."
    ));
  }

  const referencesPm001 = /\b1756[- ]PM001\b/i.test(fields.reference);
  const describesPm001AsManualList = /\b(?:one[- ]page|manual list|publication list|index)\b/i.test(fields.reference);
  if (referencesPm001 && !describesPm001AsManualList) {
    findings.push(createFinding(
      "pm001-is-manual-list",
      "warning",
      "Clarify the 1756-PM001 reference",
      "The supplied 1756-PM001 PDF is a one-page manual list; it points to 1756-PM019 for Import/Export and is not the Import/Export manual itself.",
      "1756-PM001 supplied PDF; 1756-RM014D-EN-P supplied Import/Export Reference Manual",
      "Describe 1756-PM001 as a one-page manual list; cite 1756-RM014D-EN-P for Import/Export."
    ));
  }

  const usesUm001 = /\b1756[- ]UM001Q[- ]EN[- ]P\b/i.test(fields.reference);
  const sopBody = [
    fields.title,
    fields.purpose,
    fields.audience,
    fields.mustHave,
    fields.summary,
    fields.procedure
  ].join("\n");
  const referencesRockwellPlatform =
    /\b(?:Rockwell|ControlLogix|CompactLogix|Studio 5000|Logix Designer|1756[- ](?:UM|RM|PM)\d)\b/i.test(
      `${sopBody}\n${fields.reference}`
    );
  const mentionsMitsubishiPlatform =
    /\b(?:Mitsubishi|Mitshubishi|MELSEC|MELSOFT|GX Works)\b/i.test(sopBody);

  if (referencesRockwellPlatform && mentionsMitsubishiPlatform) {
    findings.push(createFinding(
      "controller-platform-mismatch",
      "error",
      "Check the PLC manufacturer and source documents",
      "The SOP body mentions a Mitsubishi/MELSEC platform, while its scope or references identify Rockwell/Logix equipment. These controller families, engineering software, and manuals are not interchangeable. Confirm the actual target and use matching approved sources throughout.",
      "SOP title, scope, procedure, and cited controller/software manuals",
      "Name the exact PLC manufacturer, family, and model, then align the procedure, engineering software, and references with that target. For a Mitsubishi PLC, replace Rockwell-specific instructions and citations with the applicable Mitsubishi documentation."
    ));
  }

  const claimsBroadControllerScope =
    /\b(?:all|any|every)\s+(?:(?:ethernet[- ]connected|ethernet)\s+)?(?:plcs?|controllers?)\b/i.test(content);

  if (usesUm001 && claimsBroadControllerScope) {
    findings.push(createFinding(
      "um001-scope-overclaim",
      "error",
      "Narrow the controller scope",
      "The cited 1756-UM001Q manual covers ControlLogix 5570/5560 controllers; it does not support a procedure for all PLCs or controller families.",
      "1756-UM001Q-EN-P, scope and Chapter 3",
      "Limit this procedure to ControlLogix 5570/5560 controllers, or cite the correct manual for the other controller family."
    ));
  } else if (usesUm001 && /\bgo(?:ing)? online\b/i.test(content) &&
      !/\b5570\b/i.test(content) && !/\b5560\b/i.test(content)) {
    findings.push(createFinding(
      "um001-model-scope",
      "warning",
      "Verify the cited manual matches the controller",
      "The cited 1756-UM001Q manual is specific to ControlLogix 5570/5560. Confirm the procedure and controller family match, or cite the applicable model-specific manual.",
      "1756-UM001Q-EN-P, title and Chapter 3",
      "Name the actual controller family/model and use its applicable manual; 1756-UM001Q applies to ControlLogix 5570/5560."
    ));
  }

  const writingFindings = [
    {
      code: "misspelled-mitsubishi",
      pattern: /\bmitshubishi\b/i,
      title: "Correct the Mitsubishi spelling",
      detail: "The manufacturer name is spelled Mitsubishi. Confirm the PLC manufacturer and model against the asset record before finalising the SOP.",
      correction: "Replace “mitshubishi” with “Mitsubishi”, then verify that the cited PLC and software documentation matches the actual platform."
    },
    {
      code: "repeated-word",
      pattern: /\b([A-Za-z]{2,})\s+\1\b/i,
      title: "Remove a repeated word",
      detail: "This sentence appears to repeat a word. Read the full instruction after editing to confirm its meaning and technical requirement are unchanged.",
      correction: "Remove the accidental duplicate word and reread the complete sentence."
    },
    {
      code: "grammar-plc-agreement",
      pattern: /\bthe PLC\s+(?:are|were|have|do)\b/i,
      title: "Check subject–verb agreement",
      detail: "“The PLC” is singular in this sentence, but the verb appears plural. Confirm whether the instruction refers to one controller or multiple PLCs.",
      correction: "For one controller, use “the PLC is/was/has/does”. If the instruction applies to multiple units, use “the PLCs are/were/have/do”."
    },
    {
      code: "grammar-ethernet-article",
      pattern: /\ba\s+Ethernet\b/i,
      title: "Check the article before Ethernet",
      detail: "Use “an” before “Ethernet” in this phrase.",
      correction: "Change “a Ethernet” to “an Ethernet” (for example, “an Ethernet connection”)."
    },
    {
      code: "vague-instruction-wording",
      pattern: /\b(?:check|verify|confirm|ensure)\s+(?:it|this|that)\b|\b(?:as needed|if necessary|etc\.?)\b/i,
      title: "Make the instruction more specific",
      detail: "This wording may leave the target, acceptance condition, or next action unclear. Name the equipment/value to check, the expected result, and what to do if it is not met.",
      correction: "State the exact item and source to verify, the expected condition, and the stop/escalation action. Do not add a technical limit or action unless it is confirmed by an approved source."
    }
  ];

  for (const { code, pattern, title, detail, correction } of writingFindings) {
    if (pattern.test(sopBody)) {
      findings.push(createFinding(
        code,
        "warning",
        title,
        detail,
        "Local grammar and technical-writing checks; verify the meaning against the approved work instruction",
        correction
      ));
    }
  }

  if (/\bgo(?:ing)? online\b/i.test(content)) {
    const check = (code, condition, title, detail, source, correction) => {
      if (!condition) findings.push(createFinding(code, "warning", title, detail, source, correction));
    };

    check(
      "missing-work-authorization",
      hasAny(normalized, [/\bauthori[sz](?:ed|ation)\b/, /\bpermit\b/, /\bchange control\b/]),
      "Confirm work authorization",
      "State the required site authorization, permit, or change-control approval and who must approve the connection.",
      "NIST SP 800-82r3, §6.2.1, pp. 97–99; site authorization procedures",
      "Before connecting, obtain the approved permit/work authorisation and change-control approval."
    );
    check(
      "missing-operator-coordination",
      /\b(?:operator|control[- ]room)\b/i.test(content) &&
        /\b(?:approval|coordinate|coordination|notify|confirm)\b/i.test(content),
      "Specify operator coordination",
      "Describe the required control-room/operator coordination and process-state check before connecting.",
      "NIST SP 800-82r3, §5.3.1–5.3.2, p. 79; site operating procedures",
      "Confirm with the control-room operator that process conditions permit the connection."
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
      "1756-UM001Q-EN-P, Chapter 3, pp. 58–59; NIST SP 800-82r3, §6.1.1, p. 91",
      "Verify the controller identity, family/model, and asset identifier against the approved asset record before going online."
    );
    check(
      "missing-approved-path",
      /\b(?:approved|authori[sz]ed|site[- ]controlled)\b.{0,60}\b(?:ethernet|communication|network)\s+(?:path|route|network)\b/i.test(content) ||
        /\bcommunication path\b/i.test(content),
      "Specify the approved communication path",
      "Require the path to come from current site-controlled records; do not infer or change network settings.",
      "1756-UM001Q-EN-P, Chapter 3, pp. 58–59; ENET-UM006C-EN-P, Chapters 3–4",
      "Use the controller's approved Ethernet communication path/route from current site-controlled records."
    );
    const usesEthernet = /\b(?:ethernet|ethernet\/ip)\b/i.test(content);
    if (usesEthernet) {
      const mentionsAddressing = /\b(?:IP address|network address|addressing|DHCP|BOOTP)\b/i.test(content);
      const usesApprovedAddressRecords = /\b(?:approved|authori[sz]ed|current|site[- ]controlled)\b.{0,100}\b(?:asset|network|address|record|register|inventory|allocation|mapping)\b/i.test(content);
      check(
        "missing-approved-ip-record",
        mentionsAddressing && usesApprovedAddressRecords,
        "Verify IP addressing against approved records",
        "Use current site-controlled records to verify the PLC IP assignment and the maintenance laptop's approved IP profile; do not infer or guess values.",
        "ENET-UM006C-EN-P, Chapter 4, pp. 25–37; NIST SP 800-82r3, §6.1.1, p. 91",
        "Record the target PLC IP address/range and maintenance laptop's approved IP profile from current Octoplant/site records; do not guess."
      );

      const octoplantHasBothIpRecords =
        /\boctoplant\b/i.test(content) &&
        /\bPLC\b.{0,80}\bIP\b/i.test(content) &&
        /\bmaintenance laptop\b.{0,80}\bIP\b/i.test(content);
      check(
        "missing-octoplant-ip-records",
        octoplantHasBothIpRecords,
        "Check both IP assignments in Octoplant",
        "State that the PLC IP assignment and maintenance-laptop IP profile are checked against the relevant Octoplant/site records before connecting.",
        "Company Octoplant workflow supplied for this SOP; NIST SP 800-82r3, §6.1.1, p. 91",
        "In Octoplant, verify the site PLC IP range/target address and the maintenance laptop's approved IP profile."
      );

      const usesApprovedIpSwitcherProfile =
        /\bIP Switcher\b/i.test(content) &&
        /\bmaintenance laptop\b/i.test(content) &&
        /\b(?:approved|authori[sz]ed|site[- ]approved)\b.{0,60}\bprofile\b/i.test(content);
      check(
        "missing-ip-switcher-profile",
        usesApprovedIpSwitcherProfile,
        "Specify the approved IP Switcher profile",
        "Describe selecting the site-approved maintenance-laptop profile in IP Switcher. Do not substitute guessed values or change the PLC address.",
        "Company IP Switcher workflow supplied for this SOP; ENET-UM006C-EN-P, Chapter 4",
        "Use IP Switcher to apply the site-approved profile to the maintenance laptop; do not change the PLC IP settings."
      );

      const hasIpChangeBoundary =
        /\b(?:do not|must not|never|without|prohibit(?:ed)?)\b.{0,100}\b(?:change|alter|modify|reset|assign|configure)\b.{0,80}\b(?:PLC|controller)\b.{0,30}\b(?:IP|address|network settings|DHCP|BOOTP)\b/i.test(content) ||
        /\b(?:PLC|controller)\b.{0,30}\b(?:IP|address|DHCP|BOOTP)\b.{0,80}\b(?:must not|must remain|do not|not to be)\b/i.test(content) ||
        /\bseparate (?:approved )?(?:PLC|controller) (?:IP|address|network)(?: configuration)? change procedure\b/i.test(content);
      check(
        "missing-ip-change-boundary",
        hasIpChangeBoundary,
        "Separate laptop and PLC IP changes",
        "State that IP Switcher applies only the approved maintenance-laptop profile. Do not change the PLC's IP/DHCP/BOOTP settings under this procedure; handle any PLC address change through a separate approved process.",
        "ENET-UM006C-EN-P, Chapter 4, p. 37; NIST SP 800-82r3, §6.2.4, p. 112",
        "IP Switcher changes only the maintenance-laptop profile. Do not change the PLC IP address under this procedure."
      );

      const mentionsAddressConflict =
        /\b(?:duplicate|conflict(?:ing)?)\b.{0,40}\b(?:IP|address|network)\b/i.test(content) ||
        /\b(?:IP|address|network)\b.{0,40}\b(?:duplicate|conflict(?:ing)?)\b/i.test(content);
      const stopsForAddressConflict =
        /\bstop\b.{0,80}\b(?:duplicate|conflict(?:ing)?)\b/i.test(content) ||
        /\b(?:duplicate|conflict(?:ing)?)\b.{0,80}\b(?:stop|escalat|do not proceed)\b/i.test(content);
      check(
        "missing-ip-conflict-response",
        mentionsAddressConflict && stopsForAddressConflict,
        "Add a response to an IP address conflict",
        "Require work to stop and the issue to be escalated if an address conflict or duplicate-IP indication appears; do not attempt an unapproved in-place resolution.",
        "ENET-UM006C-EN-P, Chapter 2, pp. 14–15; site procedures",
        "If a duplicate-IP/address conflict appears, stop and escalate; do not proceed or change addresses without approval."
      );

      const checksOutProjectInOctoplant =
        /\boctoplant\b/i.test(content) &&
        /\bcheck(?:s|ed)? out\b/i.test(content) &&
        /\bPLC project\b/i.test(content) &&
        /\bopen\b.{0,60}\b(?:from|through|using)\s+Octoplant\b/i.test(content) &&
        /\bStudio 5000 Logix Designer\b/i.test(content);
      check(
        "missing-octoplant-project-checkout",
        checksOutProjectInOctoplant,
        "Check out and open the project through Octoplant",
        "Identify the correct PLC project in Octoplant, check it out, and open it through Octoplant using the associated software version.",
        "Company Octoplant workflow supplied for this SOP",
        "In Octoplant, check out the correct PLC project and open it through Octoplant with its associated software version."
      );

      const recordsNewOctoplantVersion =
        /\boctoplant\b/i.test(content) &&
        /\bnew version\b/i.test(content) &&
        /\bcomment\b/i.test(content) &&
        /\b(?:work|changes|task)\b.{0,50}\b(?:comment|performed|completed)\b/i.test(content);
      check(
        "missing-octoplant-version-comment",
        recordsNewOctoplantVersion,
        "Record the work in a new Octoplant version",
        "After the authorised work, save the project as a new Octoplant version and add a comment describing the work performed.",
        "Company Octoplant workflow supplied for this SOP",
        "Save as a new version in Octoplant and add a comment describing the work performed."
      );

      const describesProjectMismatchUpload =
        /\bproject comparison\b[\s\S]{0,120}\b(?:differs|mismatch|does not match)\b/i.test(content) &&
        /\bupload\b[\s\S]{0,60}\bfrom the PLC\b/i.test(content) &&
        /\b(?:never|do not|must not)\b[\s\S]{0,40}\bdownload\b/i.test(content) &&
        /\b(?:controller identity|target identity|asset identity)\b[\s\S]{0,60}\bverified\b/i.test(content) &&
        /\bConnected to Upload\b[\s\S]{0,100}\bverify\b/i.test(content) &&
        /\b(?:asset|address|path|target)\b[\s\S]{0,100}\b(?:does not match|mismatch|stop and escalate)\b/i.test(content);
      check(
        "missing-octoplant-upload-policy",
        describesProjectMismatchUpload,
        "Clarify the upload-only project-mismatch rule",
        "Separate project comparison mismatches from asset/IP/path mismatches. Only after verifying the intended controller and path, state the company rule to upload from the PLC (never download), verify the target in Connected to Upload, and stop if the target or address does not match.",
        "1756-UM001Q-EN-P, Chapter 3, p. 62; company Octoplant workflow supplied for this SOP",
        "If the verified controller project differs from the checked-out project, upload from the PLC to the workstation; never download to the PLC. Verify the controller in Connected to Upload first."
      );

      const downloadMentions = /\bdownload\b/gi;
      let downloadMention = downloadMentions.exec(content);
      let directsDownloadOnProjectMismatch = false;
      while (downloadMention) {
        const downloadIndex = downloadMention.index;
        const context = content.slice(
          Math.max(0, downloadIndex - 180),
          Math.min(content.length, downloadIndex + 80)
        );
        const mentionsProjectMismatch =
          /\b(?:project comparison|project mismatch|(?:controller|PLC|checked[- ]out) project)\b/i.test(context) &&
          /\b(?:differs|different|mismatch|does not match|doesn't match|do not match|don't match)\b/i.test(context);
        const precedingText = content.slice(Math.max(0, downloadIndex - 35), downloadIndex);
        const followingText = content.slice(downloadIndex + "download".length, downloadIndex + 55);
        const downloadIsProhibited =
          /\b(?:never|do not|don't|must not|not permitted|prohibited|avoid)\b[\s\S]{0,25}$/i.test(precedingText) ||
          /^\s*(?:(?:is|would be|should be)\s+)?(?:not permitted|not allowed|incorrect|wrong|prohibited)\b/i.test(followingText);

        if (mentionsProjectMismatch && !downloadIsProhibited) {
          directsDownloadOnProjectMismatch = true;
          break;
        }
        downloadMention = downloadMentions.exec(content);
      }

      if (directsDownloadOnProjectMismatch) {
        findings.push(createFinding(
          "incorrect-download-on-project-mismatch",
          "error",
          "Use Upload from the PLC, not Download",
          "For a verified controller whose project differs from the checked-out project, upload the project from the PLC to the workstation. Do not download to the PLC; first verify the controller in the Connected to Upload confirmation. Stop if the asset, IP address, path, or displayed target does not match.",
          "1756-UM001Q-EN-P, Chapter 3, p. 62; company Octoplant workflow supplied for this SOP",
          "Replace the incorrect instruction with: “Upload the project from the PLC to the workstation; never download to the PLC.”"
        ));
      }

      const activeScanActions = /\b(?:scan|scanning|discover|discovery|probe|probing)\b.{0,50}\b(?:network|subnet|IP|address|device)\b/gi;
      const negatedScanAction = /\b(?:do not|don't|must not|never|not permitted|prohibited)\b/i;
      let activeScanAction = activeScanActions.exec(content);
      let proposesActiveScanning = false;
      while (activeScanAction) {
        const previousBoundary = Math.max(
          content.lastIndexOf(".", activeScanAction.index - 1),
          content.lastIndexOf(";", activeScanAction.index - 1),
          content.lastIndexOf("\n", activeScanAction.index - 1)
        );
        const precedingText = content.slice(previousBoundary + 1, activeScanAction.index);
        if (!negatedScanAction.test(precedingText)) {
          proposesActiveScanning = true;
          break;
        }
        activeScanAction = activeScanActions.exec(content);
      }

      if (proposesActiveScanning) {
        findings.push(createFinding(
          "review-active-network-scanning",
          "warning",
          "Review active network discovery for OT impact",
          "The draft proposes active network discovery. NIST cautions that active scanning can negatively affect OT; require site approval and prior testing on offline systems before considering it, or use approved asset records instead.",
          "NIST SP 800-82r3, §6.1.1, p. 91; ENET-UM006C-EN-P, Chapter 3",
          "Use approved Octoplant/site asset records; do not actively scan the OT network unless specifically approved and tested."
        ));
      }
    }
    const mentionsRemoteAccess = /\b(?:remote access|remote connection|remotely|VPN)\b/i.test(content);
    const remoteAccessOutOfScope =
      /\b(?:does not cover|not in scope|out of scope|excluded|no)\b.{0,60}\b(?:remote access|remote connection|VPN)\b/i.test(content) ||
      /\b(?:remote access|remote connection|VPN)\b.{0,60}\b(?:not in scope|out of scope|excluded|not covered)\b/i.test(content);
    if (mentionsRemoteAccess && !remoteAccessOutOfScope) {
      const remoteAccessIsApproved =
        /\b(?:approved|authori[sz]ed|site[- ]controlled)\b.{0,60}\b(?:remote access|remote connection|VPN)\b/i.test(content);
      const remoteAccessIsMonitored = /\b(?:monitor|monitoring|logged|logging|session log)\b/i.test(content);
      check(
        "review-remote-access-controls",
        remoteAccessIsApproved && remoteAccessIsMonitored,
        "Verify remote-access controls",
        "If remote access is in scope, identify the site-approved access method, authorized users, and required session monitoring/logging. Do not introduce an ad hoc remote connection.",
        "NIST SP 800-82r3, §6.2.10, p. 122; site remote-access policy",
        "Use only the site-approved remote-access method and authorized accounts, with required session logging and monitoring."
      );
    }
    check(
      "missing-software-version",
      /\bworkstation\b/i.test(content) &&
        /\b(?:studio 5000|logix designer)\b/i.test(content) &&
        /\bversion\b/i.test(content),
      "Identify the approved workstation and software version",
      "Specify that the approved engineering workstation and compatible, site-approved Studio 5000 Logix Designer version must be verified.",
      "1756-UM001Q-EN-P; version-specific Studio 5000 Online Help",
      "Verify the approved engineering workstation and the Studio 5000 Logix Designer version associated with the Octoplant project."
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
      "1756-UM001Q-EN-P, Chapter 3; site procedures",
      "If the controller identity, IP address, path, displayed target, project comparison, or process state is uncertain, stop and escalate."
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
        "1756-UM001Q-EN-P, Chapter 3, separate upload/download/mode procedures; site authorization",
        "For status-only work, state: “Do not upload or download, edit logic, force/toggle I/O, or change controller mode.”"
      );
    }

    check(
      "missing-closeout",
      /\b(?:offline|disconnect|close (?:the )?(?:session|project))\b/i.test(content) &&
        /\b(?:record|log|document)\b/i.test(content),
      "Add closeout and recording steps",
      "Describe how to end the session and record the asset, outcome, and any warnings in the approved site record.",
      "Site procedures; NIST SP 800-82r3, §6.2.1, p. 99",
      "Go offline, close the project/session, and record the asset, work performed, Octoplant version, and any warnings."
    );

    if (!/\b(?:least privilege|minimum privileges|minimum permissions|approved (?:user )?account|individual account|named account)\b/i.test(content)) {
      findings.push(createFinding(
        "confirm-account-privileges",
        "info",
        "Confirm account permissions under site policy",
        "The draft does not state which account or permission level to use. Check that the approved OT account is attributable to the engineer and has only the access needed for the task; follow site policy.",
        "NIST SP 800-82r3, §6.2.1, p. 99",
        "Use an individually attributable, site-approved account with only the permissions required for the task."
      ));
    }

    if (!/\b(?:ot network|ot segment|network segment|segmented network|security zone)\b/i.test(content)) {
      findings.push(createFinding(
        "confirm-ot-segment",
        "info",
        "Confirm the approved OT network segment",
        "The draft refers to an approved path but does not name its OT segment or security zone. Confirm the route against current site records; do not guess addresses or change network settings.",
        "NIST SP 800-82r3, network segmentation guidance, pp. 73 and 102",
        "Name the approved OT network segment/security zone and confirm the route against site-controlled records."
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
