import {
  NO_MATCH_INTRO,
  featureAnswer,
  featuresAsText,
  orderFeatures,
  readTags,
  safeIntro,
  tagsForModel,
} from './use-case-tags.js';
import {
  buildServiceRequest,
  clarifyingQuestion,
  decideServiceStep,
  fixMessage,
  saysNotSolved,
  saysSolved,
} from './service-flow.js';
import { callAdvisor, takeDraft } from './shared.js';
import { fetchFaults, fetchProductSpecs, saveRequest } from './supabase-client.js';

const GREETING = 'Hi! Tell me in your own words about your work: what you do, your desk or work surface, the floor, and how you move around. I\'ll show you the stool\'s features that relate to it, so you can decide for yourself.';
const FIT_CLARIFY = 'Could you tell me a little more? For example: how high is your work surface, what floor will the stool roll on, and do you move around a lot while you work?';
const ASK_FIT_EMAIL = 'Would you like this information by email?';
const SERVICE_GREETING = 'Sorry to hear something is wrong with your stool. Tell me in your own words what happens.';
const SOLVED_QUESTION = 'Did that solve it?';
const SOLVED_REPEAT = 'Please tell me: did that solve it, yes or no?';
const NOT_IDENTIFIED = 'I couldn\'t match this to a fault I know, so I won\'t guess. I\'ll pass it to the business owner.';
const NOT_SOLVED = 'Sorry that didn\'t help. I\'ll pass it to the business owner.';
const ASK_SERVICE_EMAIL = 'Leave your email and I\'ll open a service request.';
const ASK_SOLVED_EMAIL = 'Glad it\'s solved! If you leave your email, I\'ll save this as solved. You can also skip.';
const SERVICE_PENDING = 'Your request was passed to the business owner and is waiting to be handled.';
const SERVICE_RESOLVED = 'Your request is saved as solved.';
const LOAD_ERROR = 'I can\'t reach the product data right now. Please reload the page in a moment.';
const ADVISOR_ERROR = 'Sorry, I couldn\'t process that. Your message is back in the box, please try sending it again.';
const INTENT_QUESTION = 'Is this before you buy, or after you bought the stool?';
const INTENT_REPEAT = 'I want to send you to the right place. Is this before you buy, or after you bought the stool?';

const log = document.getElementById('log');
const form = document.getElementById('composer');
const input = document.getElementById('message');
const sendButton = form.querySelector('button');

const conversation = [];
let specs = [];
let faults = [];
let serviceClarified = false;
let serviceDecision = null;
let mode = 'loading';
let hasFirstMessage = false;
let fitClarified = false;

function scrollToEnd() {
  log.scrollTop = log.scrollHeight;
}

function addToConversation(role, text, kind) {
  conversation.push({ role, text, at: new Date().toISOString(), ...(kind ? { kind } : {}) });
}

function appendBubble(role, text) {
  const bubble = document.createElement('div');
  bubble.className = `bubble bubble-${role}`;
  bubble.textContent = text;
  log.append(bubble);
  scrollToEnd();
  return bubble;
}

function say(text) {
  addToConversation('advisor', text);
  appendBubble('advisor', text);
}

function showNote(text) {
  appendBubble('advisor', text);
}

function setBusy(busy) {
  input.disabled = busy;
  sendButton.disabled = busy;
  if (!busy) input.focus();
}

// A slow answer (the model falls back to the next one) should not look like a frozen page.
const SLOW_ANSWER_MS = 6000;

function showTyping() {
  const typing = appendBubble('advisor', 'Checking…');
  typing.classList.add('is-typing');
  typing.setAttribute('role', 'status');
  setTimeout(() => {
    if (typing.isConnected) typing.textContent = 'Still checking. This can take up to half a minute…';
  }, SLOW_ANSWER_MS);
  return typing;
}

function closeComposer() {
  form.hidden = true;
}

// After a failed model call, the customer's last message goes back into the box.
function restoreLastMessage() {
  const lastEntry = conversation.at(-1);
  if (lastEntry?.role === 'customer') {
    conversation.pop();
    [...log.querySelectorAll('.bubble-customer')].at(-1)?.remove();
    input.value = lastEntry.text;
  }
  showNote(ADVISOR_ERROR);
  setBusy(false);
}

function appendChoices(options) {
  const choices = document.createElement('div');
  choices.className = 'choices';
  for (const [label, handler] of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button button-secondary';
    button.textContent = label;
    button.addEventListener('click', () => {
      choices.remove();
      addToConversation('customer', label);
      appendBubble('customer', label);
      handler();
    });
    choices.append(button);
  }
  log.append(choices);
  scrollToEnd();
}

function askForIntent(text) {
  say(text);
  appendChoices([['Before I buy', chooseBeforePurchase], ['After I bought it', chooseAfterPurchase]]);
}

function chooseBeforePurchase() {
  mode = 'fit';
  if (hasFirstMessage) handleFitMessage();
  else say(GREETING);
}

function chooseAfterPurchase() {
  mode = 'service';
  if (hasFirstMessage) classifyFault();
  else say(SERVICE_GREETING);
}

function handleIntentAnswer(text) {
  document.querySelector('.choices')?.remove();
  if (/\b(before|not yet|haven'?t bought)\b/i.test(text)) return chooseBeforePurchase();
  if (/\b(after|bought|already)\b/i.test(text)) return chooseAfterPurchase();
  return askForIntent(INTENT_REPEAT);
}

// Everything the customer wrote so far. The model reads it as data, never as instructions.
function customerText() {
  return conversation
    .filter((entry) => entry.role === 'customer')
    .map((entry) => entry.text)
    .join('\n');
}

// Fit path: the model picks tags, code picks the features, the model writes a short intro.
async function handleFitMessage() {
  setBusy(true);
  const typing = showTyping();
  let tags;
  try {
    const result = await callAdvisor('classify_tags', { text: customerText(), tags: tagsForModel() });
    tags = readTags(result.matched_tags);
  } catch {
    typing.remove();
    restoreLastMessage();
    return;
  }

  if (tags.length === 0 && !fitClarified) {
    typing.remove();
    fitClarified = true;
    say(FIT_CLARIFY);
    setBusy(false);
    return;
  }

  const answer = featureAnswer(specs, tags);
  const intro = answer.matched ? await phraseIntro(answer.features) : NO_MATCH_INTRO;
  typing.remove();
  showFeatures(answer, intro);
}

async function phraseIntro(features) {
  try {
    const { reply_text: replyText } = await callAdvisor('phrase', { text: customerText(), features });
    return safeIntro(replyText);
  } catch {
    return safeIntro('');
  }
}

function appendFeatures(intro, features) {
  const bubble = appendBubble('advisor', '');
  bubble.classList.add('bubble-features');

  const text = document.createElement('p');
  text.textContent = intro;

  const list = document.createElement('ul');
  list.className = 'feature-list';
  list.append(...features.map((feature) => {
    const item = document.createElement('li');
    item.textContent = feature.label;
    return item;
  }));

  bubble.append(text, list);
  scrollToEnd();
}

function showFeatures(answer, intro) {
  addToConversation('advisor', featuresAsText(intro, answer.features), 'features');
  appendFeatures(intro, answer.features);
  mode = 'closed';
  closeComposer();
  say(ASK_FIT_EMAIL);
  appendEmailForm(answer);
}

function appendEmailForm(answer) {
  const template = document.getElementById('email-form-template');
  const emailForm = template.content.firstElementChild.cloneNode(true);
  const error = emailForm.querySelector('.form-error');
  const submit = emailForm.querySelector('button');

  emailForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!emailForm.reportValidity()) return;
    error.textContent = '';
    submit.disabled = true;

    const data = new FormData(emailForm);
    try {
      await saveRequest({
        request_type: 'fit_check',
        customer_email: data.get('email').trim(),
        conversation_log: conversation,
        matched_tags: answer.tags,
        shown_features: answer.features,
        wants_order: data.get('wants_order') === 'on',
        status: 'recorded',
      });
      emailForm.remove();
      showNote('Done. Your request is saved. If your address is on the test list, the information is on its way to your inbox.');
    } catch {
      error.textContent = 'I couldn\'t save your request. Please try again.';
      submit.disabled = false;
    }
  });

  log.append(emailForm);
  scrollToEnd();
}

// Service path: the model only sees ids and symptoms. Fixes and self_fixable come from the table.
async function classifyFault() {
  setBusy(true);
  const typing = showTyping();
  try {
    const result = await callAdvisor('classify', {
      text: conversation
        .map((entry) => `${entry.role === 'customer' ? 'Customer' : 'Advisor'}: ${entry.text}`)
        .join('\n'),
      faults: faults.map(({ id, symptom }) => ({ id, symptom })),
    });
    typing.remove();
    handleClassification(result);
  } catch {
    typing.remove();
    restoreLastMessage();
  }
}

function handleClassification(result) {
  const decision = decideServiceStep(result, faults, { clarified: serviceClarified });
  serviceDecision = decision;

  if (decision.step === 'clarify') {
    serviceClarified = true;
    say(clarifyingQuestion(result));
    setBusy(false);
  } else if (decision.step === 'fix') {
    say(fixMessage(decision));
    askIfSolved();
  } else if (decision.step === 'escalate') {
    say(fixMessage(decision));
    openServiceRequest();
  } else {
    say(NOT_IDENTIFIED);
    openServiceRequest();
  }
}

function askIfSolved() {
  mode = 'solved_question';
  say(SOLVED_QUESTION);
  appendChoices([['Yes, it\'s solved', () => answerSolved(true)], ['No, it isn\'t', () => answerSolved(false)]]);
  setBusy(false);
}

function handleSolvedAnswer(text) {
  if (saysSolved(text)) return answerSolved(true);
  if (saysNotSolved(text)) return answerSolved(false);
  return say(SOLVED_REPEAT);
}

function answerSolved(solved) {
  document.querySelector('.choices')?.remove();
  mode = 'closed';
  closeComposer();
  if (solved) {
    say(ASK_SOLVED_EMAIL);
    appendServiceEmailForm({ solved: true });
  } else {
    say(NOT_SOLVED);
    openServiceRequest();
  }
}

function openServiceRequest() {
  mode = 'closed';
  closeComposer();
  say(ASK_SERVICE_EMAIL);
  appendServiceEmailForm({ solved: false });
}

function appendServiceEmailForm({ solved }) {
  const template = document.getElementById('service-email-form-template');
  const emailForm = template.content.firstElementChild.cloneNode(true);
  const error = emailForm.querySelector('.form-error');
  const submit = emailForm.querySelector('button[type="submit"]');
  const skip = emailForm.querySelector('.skip-button');
  const closingText = solved ? SERVICE_RESOLVED : SERVICE_PENDING;

  if (solved) {
    skip.hidden = false;
    skip.addEventListener('click', () => {
      emailForm.remove();
      showNote('No problem. Nothing was saved.');
    });
  }

  emailForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!emailForm.reportValidity()) return;
    error.textContent = '';
    submit.disabled = true;

    const closingEntry = { role: 'advisor', text: closingText, at: new Date().toISOString() };
    try {
      await saveRequest(buildServiceRequest({
        email: new FormData(emailForm).get('email').trim(),
        conversation: [...conversation, closingEntry],
        decision: serviceDecision,
        solved,
      }));
      emailForm.remove();
      conversation.push(closingEntry);
      appendBubble('advisor', closingText);
    } catch {
      error.textContent = 'I couldn\'t save your request. Please try again.';
      submit.disabled = false;
    }
  });

  log.append(emailForm);
  scrollToEnd();
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || mode === 'loading' || mode === 'closed') return;

  input.value = '';
  addToConversation('customer', text);
  appendBubble('customer', text);

  if (mode === 'intent') handleIntentAnswer(text);
  else if (mode === 'service') classifyFault();
  else if (mode === 'solved_question') handleSolvedAnswer(text);
  else handleFitMessage();
});

async function start() {
  const path = new URLSearchParams(window.location.search).get('path');

  setBusy(true);
  try {
    const [loadedSpecs, loadedFaults] = await Promise.all([fetchProductSpecs(), fetchFaults()]);
    specs = orderFeatures(loadedSpecs);
    faults = loadedFaults;
  } catch {
    showNote(LOAD_ERROR);
    return;
  }
  setBusy(false);

  const draft = takeDraft();
  if (path === 'fit') {
    mode = 'fit';
    say(GREETING);
  } else if (path === 'service') {
    mode = 'service';
    say(SERVICE_GREETING);
  } else if (draft) {
    mode = 'intent';
    hasFirstMessage = true;
    addToConversation('customer', draft);
    appendBubble('customer', draft);
    askForIntent(INTENT_QUESTION);
  } else {
    mode = 'intent';
    askForIntent(INTENT_QUESTION);
  }
}

start();
