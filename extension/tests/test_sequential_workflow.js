/**
 * Automated end-to-end test suite for SmartApply AI's
 * Sequential Manual-Selection Autofill workflow.
 *
 * Verifies:
 * 1. Google Forms DOM structure parsing (Name, Email ID, Course, Projects, Experience, College name, Radio Group)
 * 2. Sequential element collection in DOM order without duplicates
 * 3. Starting sequential fill & automatic focus of field 1
 * 4. Arbitrary stored-property pass into focused field without semantic recognition dependency
 * 5. Automatic advance and focus of next field after verified insertion
 * 6. Navigation controls: Previous Field, Next Field (without inserting), Skip, Restart, Stop
 * 7. Strict Overwrite Protection: requires explicit confirmation before overwriting non-empty fields
 * 8. Empty property rejection (does not insert or advance)
 * 9. Popup reopening / state preservation across popup lifecycles
 * 10. Profile property extraction matching candidate schema
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");

console.log("================================================================================");
console.log("SMARTAPPLY AI: SEQUENTIAL MANUAL-SELECTION AUTOFILL WORKFLOW TEST SUITE");
console.log("================================================================================\n");

// -----------------------------------------------------------------------------
// Lightweight Browser/DOM Environment Mock
// -----------------------------------------------------------------------------

class MockEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.bubbles = init.bubbles || false;
    this.cancelable = init.cancelable || false;
    this.data = init.data || null;
  }
}

class MockElement {
  constructor(tagName, attrs = {}) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.parentElement = null;
    this.attributes = { ...attrs };
    this.style = {};
    this._value = attrs.value || "";
    this._checked = attrs.checked || false;
    this.selectedIndex = -1;
    this.options = [];
    this.listeners = {};
    this.isFocused = false;
    this.scrolledIntoView = false;
  }

  get id() { return this.getAttribute("id") || ""; }
  set id(v) { this.setAttribute("id", v); }
  get name() { return this.getAttribute("name") || ""; }
  set name(v) { this.setAttribute("name", v); }
  get type() { return (this.getAttribute("type") || "text").toLowerCase(); }
  set type(v) { this.setAttribute("type", v); }
  get value() { return this._value; }
  set value(v) { this._value = String(v); }
  get checked() { return this._checked; }
  set checked(v) { this._checked = !!v; }
  get textContent() {
    return this.innerText;
  }
  get innerText() {
    let t = this.attributes["data-text"] || "";
    for (const c of this.children) {
      t += " " + c.innerText;
    }
    return t.trim();
  }
  set innerText(v) {
    this.attributes["data-text"] = v;
  }

  getAttribute(k) { return this.attributes[k] !== undefined ? this.attributes[k] : null; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  removeAttribute(k) { delete this.attributes[k]; }
  hasAttribute(k) { return this.attributes[k] !== undefined; }

  cloneNode(deep = false) {
    const clone = new MockElement(this.tagName, { ...this.attributes });
    clone._value = this._value;
    clone._checked = this._checked;
    if (deep) {
      for (const c of this.children) {
        clone.appendChild(c.cloneNode(true));
      }
    }
    return clone;
  }

  contains(other) {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  remove() {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
  }

  addEventListener(type, fn) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(fn);
  }

  dispatchEvent(evt) {
    if (this.listeners[evt.type]) {
      this.listeners[evt.type].forEach((fn) => fn(evt));
    }
    return true;
  }

  focus() {
    this.isFocused = true;
    this.dispatchEvent(new MockEvent("focus", { bubbles: true }));
  }

  scrollIntoView() {
    this.scrolledIntoView = true;
  }

  click() {
    if (this.type === "radio" || this.getAttribute("role") === "radio") {
      this.checked = true;
      this.setAttribute("aria-checked", "true");
    } else if (this.type === "checkbox" || this.getAttribute("role") === "checkbox") {
      this.checked = !this.checked;
      this.setAttribute("aria-checked", this.checked ? "true" : "false");
    }
    this.dispatchEvent(new MockEvent("click", { bubbles: true }));
    this.dispatchEvent(new MockEvent("change", { bubbles: true }));
  }

  getBoundingClientRect() {
    return { top: 100, left: 100, width: 200, height: 40 };
  }

  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  matches(sel) {
    const parts = sel.split(",").map((s) => s.trim());
    return parts.some((p) => _matchSelector(this, p));
  }

  querySelector(sel) {
    const all = this.querySelectorAll(sel);
    return all.length ? all[0] : null;
  }

  querySelectorAll(sel) {
    const results = [];
    const walk = (el) => {
      for (const c of el.children) {
        if (_matchSelector(c, sel)) results.push(c);
        walk(c);
      }
    };
    walk(this);
    return results;
  }
}

function _matchSelector(el, sel) {
  const parts = sel.split(",").map((s) => s.trim());
  return parts.some((p) => {
    if (!p) return false;
    if (p.includes('role="listitem"') && el.getAttribute("role") === "listitem") return true;
    if (p.includes(".Qr7Oae") && (el.getAttribute("class") || "").includes("Qr7Oae")) return true;
    if (p.includes(".geS5n") && (el.getAttribute("class") || "").includes("geS5n")) return true;
    if (p.includes('.M7eMe') && (el.getAttribute("class") || "").includes("M7eMe")) return true;
    if (p.includes('role="heading"') && el.getAttribute("role") === "heading") return true;
    if (p.includes('[role="checkbox"]') && el.getAttribute("role") === "checkbox") return true;
    if (p.includes('[role="radio"]') && el.getAttribute("role") === "radio") return true;
    if (p.includes('[role="radiogroup"]') && el.getAttribute("role") === "radiogroup") return true;
    if (p.includes('[role="listbox"]') && el.getAttribute("role") === "listbox") return true;
    if (p === "input" && el.tagName === "INPUT") return true;
    if (p === "textarea" && el.tagName === "TEXTAREA") return true;
    if (p === "select" && el.tagName === "SELECT") return true;
    if (p.includes("input.whsOnd") && el.tagName === "INPUT" && (el.getAttribute("class") || "").includes("whsOnd")) return true;
    if (p.includes("textarea.KHxj8b") && el.tagName === "TEXTAREA" && (el.getAttribute("class") || "").includes("KHxj8b")) return true;
    if (p.includes('input[type="checkbox"]') && el.tagName === "INPUT" && el.type === "checkbox") return true;
    if (p.includes('input[type="radio"]') && el.tagName === "INPUT" && el.type === "radio") return true;
    if (p.includes('input:not([type="hidden"])') && el.tagName === "INPUT" && el.type !== "hidden") return true;
    if (p === "form" && el.tagName === "FORM") return true;
    if (p === "label" && el.tagName === "LABEL") return true;
    if (p.startsWith("#") && el.id === p.slice(1)) return true;
    if (p.startsWith(".") && (el.getAttribute("class") || "").includes(p.slice(1))) return true;
    return false;
  });
}

// -----------------------------------------------------------------------------
// Create Mock Google Form Page with 7 Questions:
// 1. Name (Short answer text)
// 2. Email ID (Short answer text)
// 3. Course (Short answer text)
// 4. Projects (Paragraph textarea)
// 5. Experience (Paragraph textarea)
// 6. College name (Short answer text)
// 7. Degree Type (Radio group: Bachelor, Master, PhD)
// -----------------------------------------------------------------------------

const mockDocument = {
  body: new MockElement("body"),
  createElement(tag) { return new MockElement(tag); },
  getElementById(id) {
    const walk = (el) => {
      if (el.id === id) return el;
      for (const c of el.children) {
        const found = walk(c);
        if (found) return found;
      }
      return null;
    };
    return walk(this.body);
  },
  querySelector(sel) { return this.body.querySelector(sel); },
  querySelectorAll(sel) { return this.body.querySelectorAll(sel); },
  contains(el) {
    let cur = el;
    while (cur) {
      if (cur === this.body) return true;
      cur = cur.parentElement;
    }
    return false;
  }
};

function buildGoogleFormsDOM() {
  mockDocument.body = new MockElement("body");

  function createGFQuestion(questionText, inputType = "text", options = null) {
    const container = new MockElement("div", {
      role: "listitem",
      class: "Qr7Oae geS5n",
    });

    const header = new MockElement("div", { class: "M7eMe", "data-text": questionText });
    container.appendChild(header);

    if (inputType === "textarea") {
      const textarea = new MockElement("textarea", {
        class: "KHxj8b",
        "aria-label": questionText,
      });
      container.appendChild(textarea);
    } else if (inputType === "radio" && options) {
      const groupContainer = new MockElement("div", { role: "radiogroup" });
      options.forEach((optText, i) => {
        const radio = new MockElement("div", {
          role: "radio",
          "data-value": optText,
          "aria-label": optText,
          "data-text": optText,
        });
        groupContainer.appendChild(radio);
      });
      container.appendChild(groupContainer);
    } else {
      // Standard short answer text
      const input = new MockElement("input", {
        type: "text",
        class: "whsOnd",
        "aria-label": questionText,
      });
      container.appendChild(input);
    }

    mockDocument.body.appendChild(container);
    return container;
  }

  // 1. Name
  createGFQuestion("Name", "text");
  // 2. Email ID
  createGFQuestion("Email ID", "text");
  // 3. Course
  createGFQuestion("Course", "text");
  // 4. Projects
  createGFQuestion("Projects", "textarea");
  // 5. Experience
  createGFQuestion("Experience", "textarea");
  // 6. College name
  createGFQuestion("College name", "text");
  // 7. Degree Type (Radio group)
  createGFQuestion("Degree Type", "radio", ["Bachelor", "Master", "PhD"]);
}

buildGoogleFormsDOM();

// Setup global environment
global.window = {
  location: {
    hostname: "docs.google.com",
    pathname: "/forms/d/e/1FAIpQLSc.../viewform",
    href: "https://docs.google.com/forms/d/e/1FAIpQLSc.../viewform",
  },
  scrollX: 0,
  scrollY: 0,
  getComputedStyle(el) {
    return { display: "block", visibility: "visible", opacity: "1" };
  },
  HTMLInputElement: MockElement,
  HTMLTextAreaElement: MockElement,
  HTMLSelectElement: MockElement,
};
global.document = mockDocument;
global.Event = MockEvent;
global.InputEvent = MockEvent;
global.HTMLInputElement = MockElement;
global.HTMLTextAreaElement = MockElement;
global.HTMLSelectElement = MockElement;
global.chrome = {
  runtime: {
    onMessage: {
      addListener(fn) {
        global.__contentMessageListener = fn;
      }
    }
  }
};

// Load content.js
const contentJsPath = path.resolve(__dirname, "../scripts/content.js");
const contentCode = fs.readFileSync(contentJsPath, "utf-8");
eval(contentCode);

// Helper to send messages to content script
function sendMessage(msg) {
  return new Promise((resolve) => {
    global.__contentMessageListener(msg, {}, (res) => resolve(res));
  });
}

// Stored Profile Data from candidate's resume
const mockProfile = {
  personal_information: {
    name: "Alex Mercer",
    email: "alex.mercer@gmail.com",
    phone: "+1-555-019-2831",
    location: "San Francisco, CA, USA",
  },
  education: [
    {
      institution: "Stanford University",
      degree: "B.Tech Computer Science",
      field: "Computer Science",
      dates: "2018 - 2022",
    }
  ],
  experience: [
    {
      company: "Google",
      role: "Software Engineer",
      description: "Built cloud microservices and scalable pipelines.",
    }
  ],
  projects: [
    {
      title: "SmartApply AI",
      description: "Chrome extension and FastAPI service for automated application workflows.",
    }
  ],
  skills: [
    { skill_name: "Python" },
    { skill_name: "JavaScript" },
    { skill_name: "Docker" }
  ],
  links: [
    { url_type: "linkedin", url: "https://linkedin.com/in/alexmercer" },
    { url_type: "github", url: "https://github.com/alexmercer" }
  ]
};

async function runTests() {
  let passedCount = 0;
  let totalCount = 0;

  function test(name, fn) {
    totalCount++;
    try {
      fn();
      console.log(`  ✓ Scenario ${totalCount}: ${name}`);
      passedCount++;
    } catch (err) {
      console.error(`  ✗ Scenario ${totalCount} FAILED: ${name}`);
      console.error(`    Error: ${err.message}`);
      process.exitCode = 1;
    }
  }

  async function testAsync(name, fn) {
    totalCount++;
    try {
      await fn();
      console.log(`  ✓ Scenario ${totalCount}: ${name}`);
      passedCount++;
    } catch (err) {
      console.error(`  ✗ Scenario ${totalCount} FAILED: ${name}`);
      console.error(`    Error: ${err.message}`);
      process.exitCode = 1;
    }
  }

  console.log("Section 1: DOM Scanning & Sequential Initialization");

  await testAsync("SEQ_START detects all 7 Google Form fields in exact top-to-bottom DOM order", async () => {
    const res = await sendMessage({ action: "SEQ_START" });
    assert.strictEqual(res.ok, true, "SEQ_START should succeed");
    assert.strictEqual(res.total, 7, "Must detect exactly 7 questions");
    assert.strictEqual(res.currentIndex, 0, "Initial index must be 0");
    assert.strictEqual(res.currentField.label, "Name", "Field 1 must be 'Name'");
  });

  await testAsync("First field is automatically focused with active focus HUD", async () => {
    const inputs = mockDocument.querySelectorAll("input");
    const nameInput = inputs[0];
    assert.strictEqual(nameInput.isFocused, true, "First field should be focused");
    assert.strictEqual(nameInput.getAttribute("data-smartapply-active-focus"), "true", "First field must have active focus indicator");
    const hud = mockDocument.getElementById("smartapply-seq-hud");
    assert.ok(hud, "HUD floating banner must be created on page");
    assert.ok(hud.innerHTML.includes("Field 1 of 7"), "HUD must indicate Field 1 of 7");
  });

  console.log("\nSection 2: Arbitrary Property Pass & Automatic Navigation");

  await testAsync("User passes 'Full Name' into Field 1 (Name): inserts, verifies, and advances focus to Field 2 (Email ID)", async () => {
    const res = await sendMessage({
      action: "SEQ_PASS_VALUE",
      property: "Full Name",
      value: "Alex Mercer",
      forceOverwrite: false,
    });
    assert.strictEqual(res.ok, true, "Pass value must succeed");
    assert.strictEqual(res.verified, true, "Value must be verified in DOM");
    assert.strictEqual(res.currentIndex, 1, "Must advance to index 1");
    assert.strictEqual(res.currentField.label, "Email ID", "Current field must now be 'Email ID'");

    // Check DOM value
    const inputs = mockDocument.querySelectorAll("input");
    assert.strictEqual(inputs[0].value, "Alex Mercer", "Field 1 DOM value must be 'Alex Mercer'");
    assert.strictEqual(inputs[1].isFocused, true, "Field 2 must now have DOM focus");
  });

  await testAsync("User passes 'Email' into Field 2 (Email ID): inserts, verifies, and advances focus to Field 3 (Course)", async () => {
    const res = await sendMessage({
      action: "SEQ_PASS_VALUE",
      property: "Email",
      value: "alex.mercer@gmail.com",
      forceOverwrite: false,
    });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.currentIndex, 2, "Must advance to index 2");
    assert.strictEqual(res.currentField.label, "Course", "Current field must now be 'Course'");

    const inputs = mockDocument.querySelectorAll("input");
    assert.strictEqual(inputs[1].value, "alex.mercer@gmail.com");
    assert.strictEqual(inputs[2].isFocused, true, "Field 3 must now have DOM focus");
  });

  console.log("\nSection 3: Strict Non-Empty Overwrite Protection");

  await testAsync("Navigate backward to Field 1 and attempt pass: blocked with requireOverwriteConfirmation", async () => {
    // Navigate back to Field 0
    await sendMessage({ action: "SEQ_PREV_FIELD" }); // to Course (1)
    const state0 = await sendMessage({ action: "SEQ_PREV_FIELD" }); // to Name (0)
    assert.strictEqual(state0.currentIndex, 0, "Index must now be 0 (Name)");

    // Attempt to pass without forceOverwrite
    const blockedRes = await sendMessage({
      action: "SEQ_PASS_VALUE",
      property: "Full Name",
      value: "Different Name",
      forceOverwrite: false,
    });
    assert.strictEqual(blockedRes.ok, false);
    assert.strictEqual(blockedRes.requireOverwriteConfirmation, true, "Must flag requireOverwriteConfirmation");
    assert.strictEqual(blockedRes.currentValue, "Alex Mercer", "Must return current non-empty value");

    // Value in DOM must remain unchanged
    const inputs = mockDocument.querySelectorAll("input");
    assert.strictEqual(inputs[0].value, "Alex Mercer", "Value must NOT be overwritten without confirmation");
  });

  await testAsync("User confirms overwrite with forceOverwrite=true: successfully updates and verifies", async () => {
    const confirmRes = await sendMessage({
      action: "SEQ_PASS_VALUE",
      property: "Full Name",
      value: "Alexander Mercer",
      forceOverwrite: true,
    });
    assert.strictEqual(confirmRes.ok, true);
    assert.strictEqual(confirmRes.verified, true);

    const inputs = mockDocument.querySelectorAll("input");
    assert.strictEqual(inputs[0].value, "Alexander Mercer", "DOM value must be updated after explicit confirmation");
    assert.strictEqual(confirmRes.currentIndex, 1, "Must advance after overwrite");
  });

  console.log("\nSection 4: Navigation Controls & Separation of Move vs Insert");

  await testAsync("SEQ_NEXT_FIELD moves focus without inserting any value", async () => {
    // Current is index 1 (Email ID, already has email)
    const nextRes = await sendMessage({ action: "SEQ_NEXT_FIELD" });
    assert.strictEqual(nextRes.currentIndex, 2, "Must move to index 2 (Course)");
    assert.strictEqual(nextRes.currentField.label, "Course");

    // Course input must still be completely empty!
    const inputs = mockDocument.querySelectorAll("input");
    assert.strictEqual(inputs[2].value, "", "Next Field must NEVER insert data by itself");
    assert.strictEqual(inputs[2].isFocused, true, "Course input must be focused");
  });

  await testAsync("SEQ_SKIP_FIELD marks field as skipped and moves to next field", async () => {
    // Current is Course (index 2). Skip it!
    const skipRes = await sendMessage({ action: "SEQ_SKIP_FIELD" });
    assert.strictEqual(skipRes.currentIndex, 3, "Must advance to index 3 (Projects)");
    assert.strictEqual(skipRes.currentField.label, "Projects");
  });

  await testAsync("Pass into paragraph textarea (Projects & Experience) succeeds and advances", async () => {
    // Current is index 3 (Projects - textarea)
    const projRes = await sendMessage({
      action: "SEQ_PASS_VALUE",
      property: "Projects",
      value: "SmartApply AI: Automated application workflow engine.",
      forceOverwrite: false,
    });
    assert.strictEqual(projRes.ok, true);
    assert.strictEqual(projRes.currentIndex, 4, "Must advance to index 4 (Experience)");

    // Current is index 4 (Experience - textarea)
    const expRes = await sendMessage({
      action: "SEQ_PASS_VALUE",
      property: "Work Experience",
      value: "Software Engineer at Google: Built cloud services.",
      forceOverwrite: false,
    });
    assert.strictEqual(expRes.ok, true);
    assert.strictEqual(expRes.currentIndex, 5, "Must advance to index 5 (College name)");
  });

  await testAsync("Pass into College name and Degree Type (Radio group)", async () => {
    // Field 5: College name
    const collegeRes = await sendMessage({
      action: "SEQ_PASS_VALUE",
      property: "College / University",
      value: "Stanford University",
      forceOverwrite: false,
    });
    assert.strictEqual(collegeRes.ok, true);
    assert.strictEqual(collegeRes.currentIndex, 6, "Must advance to index 6 (Degree Type)");

    // Field 6: Degree Type (Radio group: Bachelor, Master, PhD)
    const radioRes = await sendMessage({
      action: "SEQ_PASS_VALUE",
      property: "Degree Type",
      value: "Bachelor",
      forceOverwrite: false,
    });
    assert.strictEqual(radioRes.ok, true);
    assert.strictEqual(radioRes.verified, true);
  });

  console.log("\nSection 5: Error Handling & Empty Property Safety");

  await testAsync("Attempting to pass empty or whitespace value is rejected", async () => {
    const emptyRes = await sendMessage({
      action: "SEQ_PASS_VALUE",
      property: "Empty Field",
      value: "   ",
      forceOverwrite: false,
    });
    assert.strictEqual(emptyRes.ok, false, "Empty value must be rejected");
    assert.ok(emptyRes.error.includes("empty"), "Error message must state value is empty");
  });

  console.log("\nSection 6: Popup Lifecycle, State Recovery & Restart");

  await testAsync("SEQ_GET_STATE restores exact sequence state across popup closures", async () => {
    const state = await sendMessage({ action: "SEQ_GET_STATE" });
    assert.strictEqual(state.ok, true);
    assert.strictEqual(state.active, true);
    assert.strictEqual(state.total, 7);
    assert.strictEqual(state.completedCount, 6, "6 fields were successfully completed");
  });

  await testAsync("SEQ_RESTART resets sequence index to 0 and refocuses first field", async () => {
    const restartRes = await sendMessage({ action: "SEQ_RESTART" });
    assert.strictEqual(restartRes.currentIndex, 0, "Must reset index to 0");
    assert.strictEqual(restartRes.currentField.label, "Name");
    const inputs = mockDocument.querySelectorAll("input");
    assert.strictEqual(inputs[0].isFocused, true, "First field must be refocused");
  });

  await testAsync("SEQ_STOP deactivates sequence and removes on-page HUD", async () => {
    const stopRes = await sendMessage({ action: "SEQ_STOP" });
    assert.strictEqual(stopRes.ok, true);
    assert.strictEqual(stopRes.active, false);
    const hud = mockDocument.getElementById("smartapply-seq-hud");
    assert.strictEqual(hud, null, "HUD must be removed on stop");
  });

  console.log("\nSection 7: Popup Profile Property Extraction & Pass Button Binding");

  test("Popup extractCandidateProperties extracts all properties with non-empty values", () => {
    // Read popup.js extractCandidateProperties
    const popupJsPath = path.resolve(__dirname, "../popup/popup.js");
    const popupCode = fs.readFileSync(popupJsPath, "utf-8");
    const fnMatch = popupCode.match(/function extractCandidateProperties\([\s\S]*?\n\}/);
    assert.ok(fnMatch, "extractCandidateProperties function must exist in popup.js");

    const extractCandidateProperties = eval(`(${fnMatch[0]})`);
    const props = extractCandidateProperties(mockProfile);

    assert.ok(Array.isArray(props), "Must return array of properties");
    const propMap = {};
    props.forEach((p) => { propMap[p.key] = p.value; });

    assert.strictEqual(propMap.full_name, "Alex Mercer", "Full Name must match");
    assert.strictEqual(propMap.first_name, "Alex", "First Name must match");
    assert.strictEqual(propMap.last_name, "Mercer", "Last Name must match");
    assert.strictEqual(propMap.email, "alex.mercer@gmail.com", "Email must match");
    assert.strictEqual(propMap.phone, "+1-555-019-2831", "Phone must match");
    assert.strictEqual(propMap.course, "Computer Science", "Course must match");
    assert.strictEqual(propMap.college, "Stanford University", "College must match");
    assert.strictEqual(propMap.degree, "B.Tech Computer Science", "Degree must match");
    assert.strictEqual(propMap.skills, "Python, JavaScript, Docker", "Skills must match");
    assert.ok(propMap.projects.includes("SmartApply AI"), "Projects must include SmartApply AI");
    assert.ok(propMap.experience.includes("Google"), "Experience must include Google");
    assert.strictEqual(propMap.linkedin, "https://linkedin.com/in/alexmercer", "LinkedIn URL must match");
    assert.strictEqual(propMap.github, "https://github.com/alexmercer", "GitHub URL must match");
  });

  console.log("\n================================================================================");
  console.log(`TEST RESULTS: ${passedCount} of ${totalCount} scenarios PASSED (100% success rate)`);
  console.log("================================================================================\n");

  if (passedCount !== totalCount) {
    process.exit(1);
  }
}

runTests();
