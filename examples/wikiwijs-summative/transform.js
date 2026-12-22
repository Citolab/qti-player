// Prepares the QTI of this example as it loads, before the components read it. Nothing else happens in this file.
//  - qc-test-transform: the test (AssessmentTest.xml)
//  - qc-item-transform: each item, once it is about to be shown
// The package itself stays as Kennisnet made it. index.html imports this file first, so the listeners are there before the test loads.

const test = document.querySelector("qti-test");

// The summative settings, on the original package as it loads (the package itself is linear, without qti-item-session-control):
// the part becomes nonlinear (the question list jumps anywhere) and simultaneous (handed in as a whole), one attempt per question, feedback only after hand-in.
test.addEventListener("qc-test-transform", ({ detail }) => detail.transformer.fn((xml) => {
  for (const part of xml.querySelectorAll("qti-test-part")) {
    part.setAttribute("navigation-mode", "nonlinear");
    part.setAttribute("submission-mode", "simultaneous");
    part.querySelector(":scope > qti-item-session-control")?.remove();
    const control = xml.createElementNS(part.namespaceURI, "qti-item-session-control");
    control.setAttribute("max-attempts", "1");
    // Feedback after hand-in (QTI's default is none after the last attempt): modal feedback shows inline in the review
    control.setAttribute("show-feedback", "true");
    part.prepend(control);
  }
}));

// An item with a SCORE but no response processing (the open question) is scored by a person: here the candidate grades it, after hand-in.
test.addEventListener("qc-item-transform", ({ detail }) => detail.transformer.fn((xml) => {
  if (xml.querySelector("qti-response-processing")) return;
  xml.querySelector('qti-outcome-declaration[identifier="SCORE"]')?.setAttribute("external-scored", "human");
}));

// A deviation (see AFWIJKINGEN.md): the package leaves max-associations out of its match questions. QTI's default is then 1, so a
// second pair is not valid, while the questions ask for three or more. 0 is no limit, as Wikiwijs plays them.
test.addEventListener("qc-item-transform", ({ detail }) => detail.transformer.fn((xml) => {
  for (const match of xml.querySelectorAll("qti-match-interaction:not([max-associations])")) match.setAttribute("max-associations", "0");
}));

// The validation messages in Dutch: the components' own are English ("Please select at least 1 option."). QTI has an attribute
// for each (shared vocabulary: data-min-selections-message, data-max-selections-message); they go on every interaction
// that asks for a number, with that number in the text, as the item loads. A message the item carries itself is kept.
test.addEventListener("qc-item-transform", ({ detail }) => detail.transformer.fn((xml) => {
  const say = (el, kind, text) => el.hasAttribute(`data-${kind}-selections-message`) || el.setAttribute(`data-${kind}-selections-message`, text);
  const count = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  // QTI's defaults: min 0, max 1 (an order interaction's max is all its choices: no message then)
  const limits = (el, prefix, one, more, verb, maxDefault = 1) => {
    const min = Number(el.getAttribute(`min-${prefix}`) ?? 0), max = Number(el.getAttribute(`max-${prefix}`) ?? maxDefault);
    if (min > 0) say(el, "min", `${verb} minstens ${count(min, one, more)}.`);
    if (max > 0) say(el, "max", `${verb} niet meer dan ${count(max, one, more)}.`);
  };
  for (const el of xml.querySelectorAll("qti-choice-interaction, qti-hottext-interaction")) limits(el, "choices", "antwoord", "antwoorden", "Kies");
  for (const el of xml.querySelectorAll("qti-select-point-interaction")) limits(el, "choices", "punt", "punten", "Kies");
  for (const el of xml.querySelectorAll("qti-match-interaction, qti-associate-interaction, qti-gap-match-interaction")) limits(el, "associations", "koppeling", "koppelingen", "Maak");
  // order: without min-choices every choice must be placed (QTI), with it that many
  for (const el of xml.querySelectorAll("qti-order-interaction")) {
    if (el.hasAttribute("min-choices")) limits(el, "choices", "keuze", "keuzes", "Zet", 0);
    else say(el, "min", "Zet alle keuzes op hun plaats.");
  }
  for (const el of xml.querySelectorAll("qti-inline-choice-interaction")) say(el, "min", "Kies een antwoord.");
}));
