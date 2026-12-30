/**
 * SmartApply AI — Popup Controller
 * Handles Phase 1 (Resume & Profile) and Phase 2 (Job Extraction & Auto-Fill).
 */

"use strict";

// ─── Element refs ────────────────────────────────────────────────────────────
const statusDot       = document.getElementById("statusDot");

// Nav tabs
const navTabs = document.querySelectorAll(".nav-tab");
const navSections = {
  profile: document.getElementById("nav-section-profile"),
  assistant: document.getElementById("nav-section-assistant"),
};

// Phase 1: Upload & Profile elements
const uploadZone       = document.getElementById("uploadZone");
const fileInput        = document.getElementById("fileInput");
const fileSelected     = document.getElementById("fileSelected");
const fileSelectedName = document.getElementById("fileSelectedName");
const uploadBtn        = document.getElementById("uploadBtn");
const uploadBtnText    = document.getElementById("uploadBtnText");
const uploadBtnIcon    = document.getElementById("uploadBtnIcon");
const uploadAlert      = document.getElementById("uploadAlert");
const uploadAlertIcon  = document.getElementById("uploadAlertIcon");
const uploadAlertMsg   = document.getElementById("uploadAlertMsg");

const profileEmpty      = document.getElementById("profileEmpty");
const profileCard       = document.getElementById("profileCard");
const profileName       = document.getElementById("profileName");
const profileMeta       = document.getElementById("profileMeta");
const profileEmail      = document.getElementById("profileEmail");
const profilePhone      = document.getElementById("profilePhone");
const profileLocation   = document.getElementById("profileLocation");
const profileSkills     = document.getElementById("profileSkills");
const profileExperience = document.getElementById("profileExperience");
const profileEducation  = document.getElementById("profileEducation");
const profileProjects   = document.getElementById("profileProjects");
const profileLinks      = document.getElementById("profileLinks");

const fetchProfileBtn  = document.getElementById("fetchProfileBtn");
const profileAlert     = document.getElementById("profileAlert");
const profileAlertIcon = document.getElementById("profileAlertIcon");
const profileAlertMsg  = document.getElementById("profileAlertMsg");

const tabBtns = document.querySelectorAll(".tab-btn");

// Optional Job Match Intelligence elements (Phase 3)
const toggleJobMatchBtn      = document.getElementById("toggleJobMatchBtn");
const toggleJobMatchText     = document.getElementById("toggleJobMatchText");
const jobMatchSection        = document.getElementById("jobMatchSection");
const analyzeJobBtn          = document.getElementById("analyzeJobBtn");
const analyzeJobText         = document.getElementById("analyzeJobText");
const analyzeJobIcon         = document.getElementById("analyzeJobIcon");
const jobAlert               = document.getElementById("jobAlert");
const jobAlertIcon           = document.getElementById("jobAlertIcon");
const jobAlertMsg            = document.getElementById("jobAlertMsg");
const jobCard                = document.getElementById("jobCard");
const jobTitle               = document.getElementById("jobTitle");
const jobCompany             = document.getElementById("jobCompany");
const jobDescPreview         = document.getElementById("jobDescPreview");
const matchCard              = document.getElementById("matchCard");
const overallScoreVal        = document.getElementById("overallScoreVal");
const eligibilityBadge       = document.getElementById("eligibilityBadge");
const eligibilitySummary     = document.getElementById("eligibilitySummary");
const scoreSkills            = document.getElementById("scoreSkills");
const barSkills              = document.getElementById("barSkills");
const scoreExperience        = document.getElementById("scoreExperience");
const barExperience          = document.getElementById("barExperience");
const scoreEducation         = document.getElementById("scoreEducation");
const barEducation           = document.getElementById("barEducation");
const scoreProjects          = document.getElementById("scoreProjects");
const barProjects            = document.getElementById("barProjects");
const scoreKeywords          = document.getElementById("scoreKeywords");
const barKeywords            = document.getElementById("barKeywords");
const matchedSkillsList      = document.getElementById("matchedSkillsList");
const missingSkillsList      = document.getElementById("missingSkillsList");
const toggleDetailsBtn       = document.getElementById("toggleDetailsBtn");
const toggleDetailsText      = document.getElementById("toggleDetailsText");
const matchDetailsPanel      = document.getElementById("matchDetailsPanel");
const relevantProjectsList   = document.getElementById("relevantProjectsList");
const requirementsAssessList = document.getElementById("requirementsAssessList");
const explanationsSection    = document.getElementById("explanationsSection");
const explanationsList       = document.getElementById("explanationsList");

// Application Assistant Elements
const scanFieldsBtn       = document.getElementById("scanFieldsBtn");
const scanFieldsText      = document.getElementById("scanFieldsText");
const scanFieldsIcon      = document.getElementById("scanFieldsIcon");
const formAlert           = document.getElementById("formAlert");
const formAlertIcon       = document.getElementById("formAlertIcon");
const formAlertMsg        = document.getElementById("formAlertMsg");

// Card 1: Safe Profile Autofill Preview & Approval
const autofillCard        = document.getElementById("autofillCard");
const autofillCount       = document.getElementById("autofillCount");
const selectAllBtn        = document.getElementById("selectAllBtn");
const deselectAllBtn      = document.getElementById("deselectAllBtn");
const autofillList        = document.getElementById("autofillList");
const approveFillBtn      = document.getElementById("approveFillBtn");
const approveFillIcon     = document.getElementById("approveFillIcon");
const approveFillText     = document.getElementById("approveFillText");

// Card 2: Manual Input Required
const manualCard          = document.getElementById("manualCard");
const manualCount         = document.getElementById("manualCount");
const manualList          = document.getElementById("manualList");

// Card 3: Step & Section Controller
const stepController      = document.getElementById("stepController");
const nextStepBtn         = document.getElementById("nextStepBtn");

// Card 4: Final Review & Safety Gate
const finalReviewCard     = document.getElementById("finalReviewCard");
const statFilledCount     = document.getElementById("statFilledCount");
const statManualCount     = document.getElementById("statManualCount");
const finalConfirmCb      = document.getElementById("finalConfirmCb");
const finalSubmitReadyBtn = document.getElementById("finalSubmitReadyBtn");

// Sequential Manual-Selection Autofill Elements
const seqSection            = document.getElementById("seqSection");
const seqStartBtn           = document.getElementById("seqStartBtn");
const seqStartIcon          = document.getElementById("seqStartIcon");
const seqStartText          = document.getElementById("seqStartText");
const seqAlert              = document.getElementById("seqAlert");
const seqAlertIcon          = document.getElementById("seqAlertIcon");
const seqAlertMsg           = document.getElementById("seqAlertMsg");
const seqActivePanel        = document.getElementById("seqActivePanel");
const seqPositionIndicator  = document.getElementById("seqPositionIndicator");
const seqFieldTypeBadge     = document.getElementById("seqFieldTypeBadge");
const seqCurrentFieldLabel  = document.getElementById("seqCurrentFieldLabel");
const seqCurrentValPreview  = document.getElementById("seqCurrentValPreview");
const seqProgressBar        = document.getElementById("seqProgressBar");
const seqOverwriteWarn      = document.getElementById("seqOverwriteWarn");
const seqOverwriteExistingVal = document.getElementById("seqOverwriteExistingVal");
const seqOverwriteNewVal    = document.getElementById("seqOverwriteNewVal");
const seqConfirmOverwriteBtn= document.getElementById("seqConfirmOverwriteBtn");
const seqCancelOverwriteBtn = document.getElementById("seqCancelOverwriteBtn");
const seqPrevBtn            = document.getElementById("seqPrevBtn");
const seqNextBtn            = document.getElementById("seqNextBtn");
const seqSkipBtn            = document.getElementById("seqSkipBtn");
const seqRestartBtn         = document.getElementById("seqRestartBtn");
const seqStopBtn            = document.getElementById("seqStopBtn");
const seqProfileSection     = document.getElementById("seqProfileSection");
const seqPropertiesList     = document.getElementById("seqPropertiesList");

// ─── State ───────────────────────────────────────────────────────────────────
let selectedFile = null;
let currentDetectedFields = [];
let currentMappedFields = [];
let currentAnalyzedJob = null;
let totalFilledCount = 0;
let totalManualCount = 0;
let pendingOverwritePayload = null;
let currentSequentialState = null;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function showAlert(el, iconEl, msgEl, type, icon, message) {
  el.className = `alert ${type} visible`;
  iconEl.textContent = icon;
  msgEl.textContent = message;
}

function hideAlert(el) {
  el.className = "alert";
}

function escHtml(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendMessageToActiveTab(message) {
  const tab = await getActiveTab();
  if (!tab || !tab.id) {
    throw new Error("No active browser tab found.");
  }

  try {
    return await chrome.tabs.sendMessage(tab.id, message);
  } catch (err) {
    // If content script is not yet injected on tab, inject it on-demand
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["scripts/content.js"],
      });
      return await chrome.tabs.sendMessage(tab.id, message);
    } catch (injectErr) {
      throw new Error(
        "Cannot interact with this page (system or restricted URL). Navigate to a job posting."
      );
    }
  }
}

// ─── Backend Health Check ─────────────────────────────────────────────────────

async function pollHealth() {
  const result = await checkHealth();
  if (result.ok) {
    statusDot.className = "status-dot online";
    statusDot.title = "Backend online ✓";
  } else {
    statusDot.className = "status-dot offline";
    statusDot.title = result.error;
  }
}

pollHealth();
setInterval(pollHealth, 15000);
initCandidateProfile();
initSequentialWorkflow();
window.addEventListener("focus", () => {
  initCandidateProfile();
  initSequentialWorkflow();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    initCandidateProfile();
    initSequentialWorkflow();
  }
});

// ─── Top Nav Tabs ────────────────────────────────────────────────────────────

navTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.nav;
    navTabs.forEach((t) => t.classList.remove("active"));
    Object.values(navSections).forEach((s) => s.classList.remove("active"));

    tab.classList.add("active");
    if (navSections[target]) {
      navSections[target].classList.add("active");
    }
    if (target === "assistant") {
      initSequentialWorkflow();
    }
  });
});

// ─── Phase 1: File Upload & Profile ──────────────────────────────────────────

function handleFileSelect(file) {
  if (!file) return;

  const ext = file.name.split(".").pop().toLowerCase();
  if (!["pdf", "docx"].includes(ext)) {
    showAlert(uploadAlert, uploadAlertIcon, uploadAlertMsg, "error", "❌",
      "Unsupported file type. Please select a PDF or DOCX file.");
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    showAlert(uploadAlert, uploadAlertIcon, uploadAlertMsg, "error", "❌",
      "File is too large. Maximum size is 10 MB.");
    return;
  }

  selectedFile = file;
  fileSelectedName.textContent = file.name;
  fileSelected.className = "file-selected visible";
  uploadBtn.disabled = false;
  hideAlert(uploadAlert);
}

fileInput.addEventListener("change", () => {
  if (fileInput.files.length) handleFileSelect(fileInput.files[0]);
});

uploadZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadZone.classList.add("dragover");
});
uploadZone.addEventListener("dragleave", () => uploadZone.classList.remove("dragover"));
uploadZone.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadZone.classList.remove("dragover");
  if (e.dataTransfer.files.length) handleFileSelect(e.dataTransfer.files[0]);
});

// ─── Profile Storage & Persistence Across Tabs ─────────────────────────────
const PROFILE_STORAGE_KEY = "smartapply_cached_profile";

async function getCachedProfile() {
  try {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      const data = await chrome.storage.local.get([PROFILE_STORAGE_KEY]);
      if (data && data[PROFILE_STORAGE_KEY]) {
        return data[PROFILE_STORAGE_KEY];
      }
    }
  } catch (e) {
    console.warn("chrome.storage read error:", e);
  }
  try {
    const local = localStorage.getItem(PROFILE_STORAGE_KEY);
    return local ? JSON.parse(local) : null;
  } catch (e) {
    return null;
  }
}

async function setCachedProfile(profile) {
  try {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({ [PROFILE_STORAGE_KEY]: profile });
    }
  } catch (e) {
    console.warn("chrome.storage write error:", e);
  }
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch (e) {}
}

async function clearCachedProfile() {
  try {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.remove([PROFILE_STORAGE_KEY]);
    }
  } catch (e) {}
  try {
    localStorage.removeItem(PROFILE_STORAGE_KEY);
  } catch (e) {}
}

function renderEmptyProfile() {
  profileCard.style.display = "none";
  profileEmpty.style.display = "block";
}

async function initCandidateProfile() {
  // Step 1: Immediately restore cached profile to prevent blank UI on tab switch
  const cached = await getCachedProfile();
  if (cached && (cached.skills?.length || cached.personal_information?.name || cached.experience?.length)) {
    renderProfile(cached);
  }

  // Step 2: Validate/refresh from persistent MySQL backend
  try {
    const result = await fetchProfile();
    if (result.ok && result.data) {
      renderProfile(result.data);
      await setCachedProfile(result.data);
    } else if (result.status === 404) {
      if (!cached) {
        renderEmptyProfile();
      }
    }
  } catch (err) {
    console.warn("Profile sync error:", err);
  }
}

uploadBtn.addEventListener("click", async () => {
  if (!selectedFile) return;

  uploadBtn.disabled = true;
  uploadBtnIcon.innerHTML = '<div class="spinner"></div>';
  uploadBtnText.textContent = "Processing…";
  hideAlert(uploadAlert);

  const result = await uploadResume(selectedFile);
  uploadBtn.disabled = false;
  uploadBtnIcon.textContent = "⬆️";
  uploadBtnText.textContent = "Upload & Analyse";

  if (result.ok) {
    showAlert(uploadAlert, uploadAlertIcon, uploadAlertMsg, "success", "✅",
      `Resume processed & saved to MySQL! Extracted ${result.data.profile.skills.length} skills.`);
    renderProfile(result.data.profile);
    await setCachedProfile(result.data.profile);
  } else {
    showAlert(uploadAlert, uploadAlertIcon, uploadAlertMsg, "error", "❌", result.error);
  }
});

fetchProfileBtn.addEventListener("click", async () => {
  fetchProfileBtn.disabled = true;
  fetchProfileBtn.innerHTML = '<div class="spinner"></div><span>Loading…</span>';
  hideAlert(profileAlert);

  const result = await fetchProfile();
  fetchProfileBtn.disabled = false;
  fetchProfileBtn.innerHTML = '<span>🔄</span><span>Refresh Profile</span>';

  if (result.ok) {
    renderProfile(result.data);
    await setCachedProfile(result.data);
    showAlert(profileAlert, profileAlertIcon, profileAlertMsg, "success", "✅", "Profile refreshed from MySQL database.");
    setTimeout(() => hideAlert(profileAlert), 3000);
  } else {
    if (result.status === 404) {
      await clearCachedProfile();
      renderEmptyProfile();
      showAlert(profileAlert, profileAlertIcon, profileAlertMsg, "info", "ℹ️", "No candidate profile found in database. Please upload a resume first.");
    } else {
      showAlert(profileAlert, profileAlertIcon, profileAlertMsg, "error", "❌", result.error);
    }
  }
});

function renderProfile(profile) {
  const pi = profile.personal_information || {};

  profileName.textContent = pi.name || "Unknown Candidate";
  const metaParts = [pi.email, pi.phone, pi.location].filter(Boolean);
  profileMeta.textContent = metaParts.length ? metaParts.join(" · ") : "No contact info extracted";

  profileEmail.textContent    = pi.email    || "—";
  profilePhone.textContent    = pi.phone    || "—";
  profileLocation.textContent = pi.location || "—";

  const skills = profile.skills || [];
  profileSkills.innerHTML = skills.length
    ? skills.map((s) => `<span class="chip">${escHtml(s.skill_name)}</span>`).join("")
    : '<div class="empty-state">No skills detected</div>';

  const experience = profile.experience || [];
  profileExperience.innerHTML = experience.length
    ? experience.map((e) => `
        <div class="entry">
          <div class="entry-title">${escHtml(e.role) || "Role"}</div>
          <div class="entry-subtitle">${escHtml(e.company) || ""}</div>
          ${e.duration ? `<div class="entry-meta">🗓 ${escHtml(e.duration)}</div>` : ""}
          ${e.description ? `<div class="entry-desc">${escHtml(e.description)}</div>` : ""}
        </div>`).join("")
    : '<div class="empty-state">No experience entries detected</div>';

  const education = profile.education || [];
  profileEducation.innerHTML = education.length
    ? education.map((e) => `
        <div class="entry">
          <div class="entry-title">${escHtml(e.degree) || "Degree"}</div>
          <div class="entry-subtitle">${escHtml(e.institution) || ""}</div>
          ${e.dates ? `<div class="entry-meta">🗓 ${escHtml(e.dates)}</div>` : ""}
          ${e.field ? `<div class="entry-meta">📚 ${escHtml(e.field)}</div>` : ""}
        </div>`).join("")
    : '<div class="empty-state">No education entries detected</div>';

  const projects = profile.projects || [];
  profileProjects.innerHTML = projects.length
    ? projects.map((p) => `
        <div class="entry">
          <div class="entry-title">${escHtml(p.name) || "Project"}</div>
          ${p.description ? `<div class="entry-desc">${escHtml(p.description)}</div>` : ""}
          ${p.technologies ? `<div class="entry-meta">🛠 ${escHtml(p.technologies)}</div>` : ""}
        </div>`).join("")
    : '<div class="empty-state">No projects detected</div>';

  const links = profile.links || [];
  profileLinks.innerHTML = links.length
    ? links.map((l) => `
        <div class="link-item">
          <div class="link-type">${escHtml(l.url_type) || "link"}</div>
          <a href="${escHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escHtml(l.url)}</a>
        </div>`).join("")
    : '<div class="empty-state">No links detected</div>';

  profileEmpty.style.display = "none";
  profileCard.style.display = "block";
  renderSequentialProperties(profile);
}

tabBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    tabBtns.forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${target}`).classList.add("active");
  });
});

// ─── Phase 2: Job Analysis ────────────────────────────────────────────────────

analyzeJobBtn.addEventListener("click", async () => {
  analyzeJobBtn.disabled = true;
  analyzeJobIcon.innerHTML = '<div class="spinner"></div>';
  analyzeJobText.textContent = "Analyzing…";
  hideAlert(jobAlert);

  try {
    const response = await sendMessageToActiveTab({ action: "EXTRACT_JD" });

    if (!response || !response.ok || !response.data) {
      throw new Error(response ? response.error : "Failed to extract job description.");
    }

    const extracted = response.data;
    if (!extracted.description || extracted.description.length < 20) {
      throw new Error(
        "Could not detect a clear job description on this page. Try navigating directly to the job post."
      );
    }

    // Call backend
    const apiResult = await analyzeJob(extracted);
    if (!apiResult.ok) {
      throw new Error(apiResult.error);
    }

    // Display in UI
    const jobData = apiResult.data.job;
    currentAnalyzedJob = {
      id: jobData.id,
      title: jobData.title || extracted.title || "",
      company: jobData.company || extracted.company || "",
      description: apiResult.data.description || extracted.description || "",
    };
    jobTitle.textContent = jobData.title || extracted.title || "Job Posting";
    jobCompany.textContent = jobData.company || extracted.company || "Company";
    jobDescPreview.textContent = apiResult.data.description.slice(0, 300) + "…";
    jobCard.style.display = "block";

    // Phase 3: Trigger Matching Intelligence Pipeline
    try {
      const matchResult = await matchJob(jobData.id);
      if (matchResult.ok && matchResult.data) {
        renderMatchIntelligence(matchResult.data);
        showAlert(jobAlert, jobAlertIcon, jobAlertMsg, "success", "⚡",
          `Match Score: ${Math.round(matchResult.data.overall_score)}% · Status: ${matchResult.data.eligibility.status.replace(/_/g, " ")}`);
      } else {
        showAlert(jobAlert, jobAlertIcon, jobAlertMsg, "info", "ℹ️",
          `Job recorded! Upload a resume profile to see match score & eligibility.`);
        matchCard.style.display = "none";
      }
    } catch (matchErr) {
      console.warn("Matching failed:", matchErr);
      showAlert(jobAlert, jobAlertIcon, jobAlertMsg, "success", "✅",
        `Job recorded! Title: "${jobTitle.textContent}".`);
    }
  } catch (err) {
    showAlert(jobAlert, jobAlertIcon, jobAlertMsg, "error", "❌", err.message);
  } finally {
    analyzeJobBtn.disabled = false;
    analyzeJobIcon.textContent = "🔍";
    analyzeJobText.textContent = "Analyze Job Page";
  }
});

// ─── Phase 3: Match Intelligence Renderer ────────────────────────────────────

function renderMatchIntelligence(match) {
  if (!match) return;

  // Overall Score & Eligibility
  overallScoreVal.textContent = `${Math.round(match.overall_score)}%`;

  const status = (match.eligibility.status || "NEEDS_REVIEW").toLowerCase();
  eligibilityBadge.className = `eligibility-badge ${status}`;
  eligibilityBadge.textContent = match.eligibility.status.replace(/_/g, " ");
  eligibilitySummary.textContent = match.eligibility.summary || "";

  // Category Scores
  const cats = match.category_scores || {};
  scoreSkills.textContent = `${Math.round(cats.skills || 0)}%`;
  barSkills.style.width = `${Math.min(100, Math.round(cats.skills || 0))}%`;

  scoreExperience.textContent = `${Math.round(cats.experience || 0)}%`;
  barExperience.style.width = `${Math.min(100, Math.round(cats.experience || 0))}%`;

  scoreEducation.textContent = `${Math.round(cats.education || 0)}%`;
  barEducation.style.width = `${Math.min(100, Math.round(cats.education || 0))}%`;

  scoreProjects.textContent = `${Math.round(cats.projects || 0)}%`;
  barProjects.style.width = `${Math.min(100, Math.round(cats.projects || 0))}%`;

  scoreKeywords.textContent = `${Math.round(cats.keywords || 0)}%`;
  barKeywords.style.width = `${Math.min(100, Math.round(cats.keywords || 0))}%`;

  // Matched Skills Chips
  const matched = match.matched_skills || [];
  matchedSkillsList.innerHTML = matched.length
    ? matched.map((s) => `<span class="chip match-good">✓ ${escHtml(s.job_skill)}</span>`).join("")
    : '<span class="empty">None identified</span>';

  // Missing Skills Chips
  const missing = match.missing_skills || [];
  missingSkillsList.innerHTML = missing.length
    ? missing.map((s) => `<span class="chip match-missing">✗ ${escHtml(s.skill)}</span>`).join("")
    : '<span class="empty">No critical skill gaps</span>';

  // Top Relevant Projects
  const projects = match.relevant_projects || [];
  relevantProjectsList.innerHTML = projects.length
    ? projects.map((p) => `
        <div class="project-rank-item">
          <div class="project-rank-header">
            <span>${escHtml(p.name)}</span>
            <span class="project-rank-score">${Math.round(p.relevance_score * 100)}% Match</span>
          </div>
          ${p.matching_technologies && p.matching_technologies.length
            ? `<div class="project-rank-tech">Aligned: ${escHtml(p.matching_technologies.join(", "))}</div>`
            : ""}
        </div>`).join("")
    : '<div class="empty">No projects found in profile</div>';

  // Requirements Assessments
  const reqs = match.eligibility.requirements || [];
  requirementsAssessList.innerHTML = reqs.length
    ? reqs.map((r) => `
        <div class="req-item">
          <span class="req-status-badge ${r.status.toLowerCase()}">${escHtml(r.status)}</span>
          <div class="req-content">
            <div class="req-title">${escHtml(r.requirement)}</div>
            <div class="req-explanation">${escHtml(r.explanation)}</div>
          </div>
        </div>`).join("")
    : '<div class="empty">No specific requirements extracted</div>';

  // Explanations
  const explanations = match.explanations || [];
  if (explanations.length) {
    explanationsList.innerHTML = explanations.map((e) => `<li>${escHtml(e)}</li>`).join("");
    explanationsSection.style.display = "block";
  } else {
    explanationsSection.style.display = "none";
  }

  matchCard.style.display = "block";
}

toggleDetailsBtn.addEventListener("click", () => {
  const isHidden = matchDetailsPanel.style.display === "none" || !matchDetailsPanel.style.display;
  matchDetailsPanel.style.display = isHidden ? "flex" : "none";
  toggleDetailsText.textContent = isHidden ? "Hide Match Details" : "View Match Details";
});

// Toggle optional JD Insights
if (toggleJobMatchBtn && jobMatchSection) {
  toggleJobMatchBtn.addEventListener("click", () => {
    const isHidden = jobMatchSection.style.display === "none" || !jobMatchSection.style.display;
    jobMatchSection.style.display = isHidden ? "block" : "none";
    toggleJobMatchText.textContent = isHidden ? "Hide Insights" : "Job Insights";
  });
}

// ─── Client-Side Field Classifier ────────────────────────────────────────────
// This mirrors the backend's field_mapper.py deterministically so the extension
// works even when the backend returns all-unknown or is temporarily unavailable.

const CANONICAL_TAXONOMY_MAP = {
  first_name: "first_name",
  last_name: "last_name",
  full_name: "full_name",
  name: "full_name",
  email: "email",
  phone: "phone",
  degree: "degree",
  course: "degree",
  university: "university",
  college: "university",
  skills: "skills",
  technologies: "skills",
  programming_languages: "skills",
  projects: "projects",
  work_experience: "work_experience",
  experience: "work_experience",
  linkedin: "linkedin_url",
  linkedin_url: "linkedin_url",
  github: "github_url",
  github_url: "github_url",
  portfolio: "portfolio",
  website: "website",
  city: "city",
  state: "state",
  country: "country",
  postal_code: "postal_code",
  address: "address",
  graduation_year: "graduation_year",
  field_of_study: "field_of_study",
  current_company: "current_company",
  job_title: "job_title",
  years_of_experience: "years_of_experience",
};

function toCanonicalKey(fieldType) {
  if (!fieldType) return "unknown";
  return CANONICAL_TAXONOMY_MAP[fieldType] || fieldType;
}

const CLIENT_FIELD_RULES = [
  // [ field_type, high_confidence_regex[], secondary_regex[] ]
  ["first_name",   [/\b(first[\s_\-]?name|given[\s_\-]?name|fname|forename)\b/i], [/\bfirst\b/i]],
  ["last_name",    [/\b(last[\s_\-]?name|family[\s_\-]?name|surname|lname)\b/i],  [/\b(surname|family)\b/i]],
  ["full_name",    [/\b(full[\s_\-]?name|candidate[\s_\-]?name|applicant[\s_\-]?name|your[\s_\-]?name)\b/i, /^name$/i], [/\bname\b/i]],
  ["email",        [/\b(email|e[\s\-]?mail|mail[\s_\-]?address|email[\s_\-]?address|email[\s_\-]?id)\b/i, /^email$/i], [/\be[\-\s]?mail\b/i]],
  ["phone",        [/\b(phone|telephone|mobile|cell|contact[\s_\-]?number|phone[\s_\-]?number|mobile[\s_\-]?number)\b/i, /^(phone|tel|mobile)$/i], [/\b(contact|tel|ph[\s_]?no)\b/i]],
  ["degree",       [/\b(course|degree|program|programme|highest[\s_\-]?education|qualification|highest[\s_\-]?degree|education[\s_\-]?level|highest[\s_\-]?qualification)\b/i, /^(course|degree|program|programme)$/i], [/\b(degree|education|course|major)\b/i]],
  ["university",   [/\b(college[\s_\-]?name|university[\s_\-]?name|college|university|institution|institution[\s_\-]?name|institute[\s_\-]?name|school[\s_\-]?name|alma[\s_\-]?mater)\b/i, /^(college|university|institution|school|college[\s_\-]?name|university[\s_\-]?name)$/i], [/\b(college|university|school|institution)\b/i]],
  ["skills",       [/\b(skills|technical[\s_\-]?skills|key[\s_\-]?skills|core[\s_\-]?competencies|skill[\s_\-]?set|tech[\s_\-]?skills)\b/i, /^skills?$/i], [/\bskills?\b/i]],
  ["projects",     [/\b(projects|project[\s_\-]?description|project[\s_\-]?details|key[\s_\-]?projects|personal[\s_\-]?projects|academic[\s_\-]?projects)\b/i, /^projects?$/i], [/\bprojects?\b/i]],
  ["work_experience", [/\b(work[\s_\-]?experience|past[\s_\-]?experience|professional[\s_\-]?experience|employment[\s_\-]?history|experience[\s_\-]?details)\b/i, /^(work[\s_\-]?experience|experience)$/i], [/\bexperience\b/i]],
  ["years_of_experience", [/\b(years[\s_\-]?of[\s_\-]?experience|total[\s_\-]?experience|yoe|experience[\s_\-]?in[\s_\-]?years)\b/i], [/\byears\b/i]],
  ["github",       [/\b(github[\s_\-]?profile[\s_\-]?url|github[\s_\-]?profile|github[\s_\-]?url|github|git[\s_\-]?hub)\b/i, /^github[_\-\s]?(url|profile)?$/i], [/\bgithub\b/i]],
  ["linkedin",     [/\b(linkedin[\s_\-]?profile[\s_\-]?url|linkedin[\s_\-]?profile|linkedin[\s_\-]?url|linkedin|linked[\s_\-]?in)\b/i, /^linkedin[_\-\s]?(url|profile)?$/i], [/\blinkedin\b/i]],
  ["portfolio",    [/\b(portfolio|personal[\s_\-]?site|personal[\s_\-]?website)\b/i], []],
  ["website",      [/\b(website|web[\s_\-]?site|homepage|blog[\s_\-]?url)\b/i], [/\b(url|site)\b/i]],
  ["city",         [/\b(city|town|municipality)\b/i, /^city$/i], []],
  ["state",        [/\b(state|province|region)\b/i, /^state$/i], []],
  ["country",      [/\b(country|nation|citizenship)\b/i, /^country$/i], []],
  ["postal_code",  [/\b(postal[\s_\-]?code|zip[\s_\-]?code|zipcode|pincode|postcode)\b/i, /^(zip|postal)$/i], [/\b(zip|pin)\b/i]],
  ["address",      [/\b(street[\s_\-]?address|home[\s_\-]?address|address[\s_\-]?line)\b/i, /^address$/i], [/\b(address|street)\b/i]],
  ["graduation_year", [/\b(graduation[\s_\-]?year|grad[\s_\-]?year|year[\s_\-]?of[\s_\-]?graduation|passout[\s_\-]?year)\b/i], []],
  ["field_of_study", [/\b(field[\s_\-]?of[\s_\-]?study|major|specialization|discipline|branch)\b/i], []],
  ["current_company",  [/\b(current[\s_\-]?company|current[\s_\-]?employer|present[\s_\-]?company|company[\s_\-]?name)\b/i, /^company$/i], [/\b(company|employer)\b/i]],
  ["job_title",    [/\b(job[\s_\-]?title|current[\s_\-]?title|designation|current[\s_\-]?role|current[\s_\-]?position)\b/i, /^(job_?title|role|position)$/i], [/\b(role|title|position)\b/i]],
  ["technologies", [/\b(technologies|tech[\s_\-]?stack|frameworks|tools)\b/i], []],
  // Manual-only fields
  ["expected_salary", [/\b(expected[\s_\-]?salary|desired[\s_\-]?salary|salary[\s_\-]?expectation|compensation)\b/i, /^salary$/i], [/\b(salary|pay)\b/i]],
  ["notice_period",  [/\b(notice[\s_\-]?period|start[\s_\-]?date|availability|when[\s_\-]?can[\s_\-]?you[\s_\-]?start)\b/i], [/\b(notice|availability)\b/i]],
  ["work_authorization", [/\b(work[\s_\-]?authorization|authorized[\s_\-]?to[\s_\-]?work|right[\s_\-]?to[\s_\-]?work|work[\s_\-]?permit)\b/i], []],
  ["visa_sponsorship",   [/\b(visa[\s_\-]?sponsorship|require[\s_\-]?sponsorship|h1b)\b/i], [/\bsponsorship\b/i]],
  ["relocation",         [/\b(willing[\s_\-]?to[\s_\-]?relocate|relocation)\b/i, /^relocate$/i], [/\brelocat/i]],
  ["diversity_eeoc",     [/\b(gender[\s_\-]?identity|veteran[\s_\-]?status|disability[\s_\-]?status|race|ethnicity|eeoc)\b/i], [/\b(diversity|veteran|disability)\b/i]],
];

const MANUAL_FIELD_TYPES = new Set([
  "expected_salary", "notice_period", "work_authorization",
  "visa_sponsorship", "relocation", "security_clearance", "diversity_eeoc", "custom_question"
]);

const AUTOCOMPLETE_FIELD_MAP = {
  "given-name": "first_name",
  "family-name": "last_name",
  "name": "full_name",
  "email": "email",
  "tel": "phone",
  "tel-national": "phone",
  "tel-local": "phone",
  "street-address": "address",
  "address-line1": "address",
  "address-level2": "city",
  "address-level1": "state",
  "country": "country",
  "country-name": "country",
  "postal-code": "postal_code",
  "organization": "current_company",
  "organization-title": "job_title",
  "url": "website",
};

/**
 * Normalize a string for classification: lowercase, expand camelCase,
 * replace punctuation and separators with spaces.
 */
function normalizeForClassify(str) {
  if (!str) return "";
  return str
    .replace(/[\*\:\?]+/g, " ")           // remove asterisks, colons, question marks
    .replace(/([a-z])([A-Z])/g, "$1 $2")  // camelCase
    .replace(/[_\-\.\//]+/g, " ")         // separators
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Classify a single raw field object (from content script) into
 * { field_type, confidence, display_label }.
 * Never requires the backend.
 */
function classifyFieldLocally(rawField) {
  // 1. Autocomplete
  if (rawField.autocomplete) {
    const auto = rawField.autocomplete.trim().toLowerCase();
    if (AUTOCOMPLETE_FIELD_MAP[auto]) {
      return { field_type: AUTOCOMPLETE_FIELD_MAP[auto], confidence: 0.97 };
    }
  }

  // 2. Input type cues
  const inputType = (rawField.type || "").toLowerCase();
  if (inputType === "email") return { field_type: "email", confidence: 0.95 };
  if (inputType === "tel")   return { field_type: "phone", confidence: 0.95 };

  // 2b. Email format in placeholder, label, or name
  for (const rawSig of [rawField.placeholder, rawField.label, rawField.name]) {
    if (rawSig && /@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(rawSig)) {
      return { field_type: "email", confidence: 0.92 };
    }
  }

  // 3. Build normalized signal banks
  const primarySignals = [
    normalizeForClassify(rawField.label),
    normalizeForClassify(rawField.name),
    normalizeForClassify(rawField.id),
  ];

  // Include field_id as a signal (strips "name:" prefix, ignores "smartapply-field-N")
  const fid = rawField.field_id || "";
  if (fid.startsWith("name:")) {
    primarySignals.push(normalizeForClassify(fid.slice(5)));
  } else if (!fid.startsWith("smartapply-field-") && !fid.startsWith("smartapply-gf-field-")) {
    primarySignals.push(normalizeForClassify(fid));
  }

  const secondarySignals = [
    normalizeForClassify(rawField.placeholder),
    normalizeForClassify(rawField.aria_label),
    normalizeForClassify(rawField.nearby_heading),
  ];

  let bestType = "unknown";
  let bestScore = 0.0;

  for (const [fieldType, highPatterns, secPatterns] of CLIENT_FIELD_RULES) {
    let score = 0.0;
    let primaryHits = 0;

    for (const pat of highPatterns) {
      for (const sig of primarySignals) {
        if (sig && pat.test(sig)) { primaryHits++; break; }
      }
    }

    if (primaryHits >= 2)     score = 0.95;
    else if (primaryHits === 1) score = 0.90;

    if (score === 0.0) {
      for (const pat of highPatterns) {
        for (const sig of secondarySignals) {
          if (sig && pat.test(sig)) { score = 0.85; break; }
        }
        if (score > 0) break;
      }
    }

    if (score === 0.0 && secPatterns.length > 0) {
      for (const pat of secPatterns) {
        for (const sig of primarySignals) {
          if (sig && pat.test(sig)) { score = 0.75; break; }
        }
        if (score > 0) break;
      }
      if (score === 0.0) {
        for (const pat of secPatterns) {
          for (const sig of secondarySignals) {
            if (sig && pat.test(sig)) { score = 0.70; break; }
          }
          if (score > 0) break;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestType = fieldType;
    } else if (score === bestScore && score > 0) {
      // Disambiguation: prefer specific over generic
      if (bestType === "full_name" && (fieldType === "first_name" || fieldType === "last_name")) bestType = fieldType;
      if ((bestType === "website" || bestType === "portfolio") && (fieldType === "github" || fieldType === "linkedin")) bestType = fieldType;
      if (bestType === "university" && fieldType === "college") bestType = fieldType;
      if (bestType === "work_experience" && fieldType === "years_of_experience") bestType = fieldType;
    }
  }

  return { field_type: bestType, confidence: bestScore };
}

const GENERIC_PLACEHOLDERS = new Set([
  "your answer",
  "enter your answer",
  "short answer text",
  "long answer text",
  "type your answer here",
  "option 1",
  "choose",
  "select",
]);

function isGenericPlaceholder(text) {
  if (!text) return true;
  const cleaned = text.trim().toLowerCase().replace(/[\*\:\.]/g, "");
  return GENERIC_PLACEHOLDERS.has(cleaned) || cleaned === "your answer";
}

/**
 * Return the best human-readable label for a raw field.
 * Prefers explicit label sources over fallbacks.
 * Never outputs "Unknown Field" if a label was actually extracted.
 */
function getBestLabel(rawField) {
  if (rawField.label && rawField.label.trim()) return rawField.label.trim();
  if (rawField.aria_label && rawField.aria_label.trim() && !isGenericPlaceholder(rawField.aria_label)) {
    return rawField.aria_label.trim();
  }
  if (rawField.placeholder && rawField.placeholder.trim() && !isGenericPlaceholder(rawField.placeholder)) {
    return rawField.placeholder.trim();
  }
  if (rawField.nearby_heading && rawField.nearby_heading.trim()) {
    return rawField.nearby_heading.trim();
  }
  // If name exists and doesn't look like Google Forms entry.123456
  if (rawField.name && rawField.name.trim() && !/^entry\.\d+$/i.test(rawField.name.trim())) {
    return rawField.name
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/[_\-]+/g, " ")
      .trim();
  }
  // Then id
  if (rawField.id && rawField.id.trim() && !/^entry\.\d+$/i.test(rawField.id.trim()) && !/^smartapply-/i.test(rawField.id.trim())) {
    return rawField.id
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/[_\-]+/g, " ")
      .trim();
  }
  // field_id as last resort
  const fid = rawField.field_id || "";
  if (fid.startsWith("name:") && !/^name:entry\.\d+$/i.test(fid)) return fid.slice(5).replace(/[_\-]+/g, " ");
  if (!fid.startsWith("smartapply-field-") && !fid.startsWith("smartapply-gf-field-") && !fid.startsWith("gform-field-")) {
    return fid.replace(/[_\-]+/g, " ");
  }
  return "Unknown Field";
}

/**
 * Map a cached candidate profile to the classified field_type.
 * Returns the best string value or null.
 */
function resolveProfileValue(fieldType, profile) {
  if (!profile) return null;
  const canonical = toCanonicalKey(fieldType);
  const pi = profile.personal_information || {};

  const fullName = pi.name || null;
  let firstName = null, lastName = null;
  if (fullName) {
    const parts = fullName.trim().split(/\s+/);
    firstName = parts[0] || null;
    lastName = parts.length > 1 ? parts[parts.length - 1] : null;
  }

  switch (canonical) {
    case "first_name":  return firstName;
    case "last_name":   return lastName;
    case "full_name":   return fullName;
    case "email":       return pi.email && pi.email !== "default@smartapply.local" ? pi.email : null;
    case "phone":       return pi.phone || null;
    case "address":     return pi.location || null;
    case "city": {
      const loc = pi.location || "";
      const parts = loc.split(",").map((s) => s.trim()).filter(Boolean);
      return parts.length > 0 ? parts[0] : null;
    }
    case "state": {
      const loc = pi.location || "";
      const parts = loc.split(",").map((s) => s.trim()).filter(Boolean);
      if (parts.length >= 2) {
        const candidate = parts[1].replace(/\b\d{5,6}\b/g, "").trim();
        return (candidate.length === 2 && candidate.toUpperCase() === candidate) ? candidate : null;
      }
      return null;
    }
    case "country": {
      const loc = pi.location || "";
      const parts = loc.split(",").map((s) => s.trim()).filter(Boolean);
      return parts.length >= 3 ? parts[2] : null;
    }
    case "github_url": {
      const links = profile.links || [];
      const match = links.find((l) => (l.url_type || "").toLowerCase().includes("github") || (l.url || "").toLowerCase().includes("github.com"));
      return match ? match.url : null;
    }
    case "linkedin_url": {
      const links = profile.links || [];
      const match = links.find((l) => (l.url_type || "").toLowerCase().includes("linkedin") || (l.url || "").toLowerCase().includes("linkedin.com"));
      return match ? match.url : null;
    }
    case "portfolio": {
      const links = profile.links || [];
      const match = links.find((l) => (l.url_type || "").toLowerCase().includes("portfolio") || (l.url || "").toLowerCase().includes("portfolio"));
      return match ? match.url : null;
    }
    case "website": {
      const links = profile.links || [];
      const match = links.find((l) => (l.url_type || "").toLowerCase().includes("website") || (l.url || "").toLowerCase().includes("http"));
      return match ? match.url : null;
    }
    case "skills": {
      const skills = profile.skills || [];
      if (!skills.length) return null;
      return skills.map((s) => s.skill_name).filter(Boolean).join(", ");
    }
    case "university": {
      const edu = (profile.education || []).slice().sort((a, b) => (b.id || 0) - (a.id || 0));
      return edu.length > 0 ? (edu[0].institution || null) : null;
    }
    case "degree": {
      const edu = (profile.education || []).slice().sort((a, b) => (b.id || 0) - (a.id || 0));
      return edu.length > 0 ? (edu[0].degree || null) : null;
    }
    case "field_of_study": {
      const edu = (profile.education || []).slice().sort((a, b) => (b.id || 0) - (a.id || 0));
      return edu.length > 0 ? (edu[0].field || null) : null;
    }
    case "graduation_year": {
      const edu = (profile.education || []).slice().sort((a, b) => (b.id || 0) - (a.id || 0));
      if (!edu.length) return null;
      const dates = edu[0].dates || "";
      const years = dates.match(/\b(19|20)\d{2}\b/g);
      return years ? years[years.length - 1] : null;
    }
    case "projects": {
      const projs = profile.projects || [];
      if (!projs.length) return null;
      return projs.map((p) => {
        let s = p.title || p.project_name || "Project";
        if (p.description) s += `: ${p.description}`;
        return s;
      }).join("; ");
    }
    case "work_experience": {
      const exps = profile.experience || [];
      if (!exps.length) return null;
      return exps.map((e) => {
        let s = `${e.role || "Role"} at ${e.company || "Company"}`;
        if (e.description) s += ` - ${e.description}`;
        return s;
      }).join("; ");
    }
    case "current_company": {
      const exps = profile.experience || [];
      return exps.length > 0 ? (exps[exps.length - 1].company || null) : null;
    }
    case "previous_company": {
      const exps = profile.experience || [];
      return exps.length >= 2 ? (exps[exps.length - 2].company || null) : null;
    }
    case "job_title": {
      const exps = profile.experience || [];
      return exps.length > 0 ? (exps[exps.length - 1].role || null) : null;
    }
    case "years_of_experience": {
      const exps = profile.experience || [];
      if (!exps.length) return null;
      return String(Math.max(1, exps.length));
    }
    default:
      return null;
  }
}

function getProfileFieldSource(fieldType) {
  const canonical = toCanonicalKey(fieldType);
  if (["first_name", "last_name", "full_name"].includes(canonical)) return "Resume: Personal Info";
  if (["email", "phone"].includes(canonical)) return "Resume: Contact";
  if (["address", "city", "state", "country", "postal_code"].includes(canonical)) return "Resume: Location";
  if (["github_url", "linkedin_url", "portfolio", "website"].includes(canonical)) return "Resume: Links";
  if (["skills"].includes(canonical)) return "Resume: Skills";
  if (["university", "degree", "field_of_study", "graduation_year"].includes(canonical)) return "Resume: Education";
  if (["work_experience", "current_company", "previous_company", "job_title", "years_of_experience"].includes(canonical)) return "Resume: Experience";
  if (["projects"].includes(canonical)) return "Resume: Projects";
  return "Resume Profile";
}

/**
 * Given detected raw fields and (optional) backend-mapped fields,
 * produce a unified list of canonical field objects conforming to:
 * { elementId, label, canonicalKey, inputType, proposedValue, confidence, source, status }
 */
function unifyMappedFields(rawFields, backendFields, cachedProfile) {
  const backendMap = {};
  (backendFields || []).forEach((bf) => {
    const id = bf.field_id || bf.element_id;
    if (id) backendMap[id] = bf;
  });

  return rawFields.map((rf) => {
    const elementId = rf.field_id || rf.element_id;
    const inputType = rf.input_type || rf.type || "text";
    const label = getBestLabel(rf);

    const backendResult = backendMap[elementId];

    let fieldType = "unknown";
    let canonicalKey = "unknown";
    let confidence = 0.0;
    let proposedValue = null;
    let source = "Resume Profile";
    let isManualOnly = false;

    // 1. Check backend first if available and confident
    if (backendResult && backendResult.field_type !== "unknown" && backendResult.confidence >= 0.70) {
      fieldType = backendResult.field_type;
      canonicalKey = backendResult.canonical_key || toCanonicalKey(fieldType);
      confidence = backendResult.confidence;
      proposedValue = backendResult.proposed_value !== undefined ? backendResult.proposed_value : (backendResult.value || null);
      source = backendResult.source || getProfileFieldSource(canonicalKey);
    } else {
      // 2. Client-side deterministic classification
      const local = classifyFieldLocally(rf);
      fieldType = local.field_type;
      canonicalKey = toCanonicalKey(fieldType);
      confidence = local.confidence;
    }

    // Check if manual-only field
    if (MANUAL_FIELD_TYPES.has(fieldType) || MANUAL_FIELD_TYPES.has(canonicalKey)) {
      isManualOnly = true;
    }

    // 3. Resolve proposed value from cachedProfile if not provided
    if (!proposedValue && !isManualOnly && canonicalKey !== "unknown" && cachedProfile) {
      proposedValue = resolveProfileValue(canonicalKey, cachedProfile) || resolveProfileValue(fieldType, cachedProfile);
      source = getProfileFieldSource(canonicalKey);
    }

    // If options are available (e.g. checkbox_group, radio_group, dropdown), match options
    if (proposedValue && (inputType === "checkbox_group" || inputType === "radio_group" || rf.tag === "select") && Array.isArray(rf.options) && rf.options.length > 0) {
      const propLower = String(proposedValue).toLowerCase();
      const matchedOpt = rf.options.find((opt) => {
        const optLower = (opt.label || opt.value || opt || "").toLowerCase().trim();
        return optLower && (optLower === propLower || propLower.includes(optLower) || optLower.includes(propLower));
      });
      if (matchedOpt) {
        proposedValue = typeof matchedOpt === "object" ? (matchedOpt.value || matchedOpt.label) : matchedOpt;
      }
    }

    // Determine status & reasons
    let status = "unrecognized";
    let fillable = false;
    let reason = null;
    let manualReason = null;

    if (isManualOnly) {
      status = "manual_required";
      fillable = false;
      reason = "manual_input_required";
      manualReason = `${label} requires direct input — not stored in resume profile.`;
    } else if (canonicalKey === "unknown" || confidence < 0.70) {
      status = "unrecognized";
      fillable = false;
      reason = "unrecognized_field";
      manualReason = label && label !== "Unknown Field"
        ? `"${label}" could not be matched to a standard profile field — please fill manually.`
        : "Unrecognized field — please fill manually.";
    } else if (!proposedValue) {
      status = "unresolved";
      fillable = false;
      reason = "candidate_data_not_available";
      manualReason = `${label} was recognized as ${canonicalKey.replace(/_/g, " ")}, but no matching value was found in your resume profile.`;
    } else {
      const isSafe = confidence >= 0.90;
      fillable = true;
      status = isSafe ? "safe_autofill" : "ambiguous";
      reason = isSafe ? null : "medium_confidence_verify";
      manualReason = isSafe ? null : "Ambiguous match — please verify before filling.";
    }

    return {
      elementId,
      field_id: elementId,
      label,
      canonicalKey,
      field_type: canonicalKey, // preserve for compatibility
      inputType,
      proposedValue,
      value: proposedValue,     // preserve for compatibility
      confidence,
      source,
      status,
      fillable,
      reason,
      manual_reason: manualReason,
      display_label: label,
      _raw: rf,
    };
  });
}

// ─── Application Assistant: Form Field Detection & Mapping ────────────────────

scanFieldsBtn.addEventListener("click", async () => {
  scanFieldsBtn.disabled = true;
  scanFieldsIcon.innerHTML = '<div class="spinner"></div>';
  scanFieldsText.textContent = "Scanning…";
  hideAlert(formAlert);

  try {
    const response = await sendMessageToActiveTab({ action: "DETECT_FIELDS" });

    if (!response || !response.ok || !response.data) {
      throw new Error(response ? response.error : "Failed to scan fields on this page.");
    }

    currentDetectedFields = response.data;
    console.log("[SmartApply] Detected raw fields:", currentDetectedFields.map((f) => ({
      field_id: f.field_id, tag: f.tag, type: f.type, input_type: f.input_type,
      label: f.label, placeholder: f.placeholder, name: f.name, id: f.id,
      label_source: f.label_source, nearby_heading: f.nearby_heading,
    })));

    if (!currentDetectedFields || currentDetectedFields.length === 0) {
      showAlert(formAlert, formAlertIcon, formAlertMsg, "info", "ℹ️",
        "No interactive application form fields detected on this page.");
      autofillCard.style.display = "none";
      manualCard.style.display = "none";
      const formStatsGrid = document.getElementById("formStatsGrid");
      if (formStatsGrid) formStatsGrid.style.display = "none";
      return;
    }

    // Load cached profile for client-side mapping
    const cachedProfile = await getCachedProfile();

    // Try backend first (it has access to DB for authoritative profile data)
    let backendFields = null;
    try {
      const apiResult = await getFormRelevantData(currentDetectedFields);
      if (apiResult.ok && apiResult.data && apiResult.data.fields) {
        backendFields = apiResult.data.fields;
        console.log("[SmartApply] Backend mapped fields:", backendFields.map((f) => ({
          field_id: f.field_id, field_type: f.field_type, canonical_key: f.canonical_key,
          confidence: f.confidence, status: f.status, value: f.value ? "(has value)" : null,
        })));
      }
    } catch (apiErr) {
      console.warn("[SmartApply] Backend field mapping failed, using client-side fallback:", apiErr.message);
    }

    // Merge: backend + client-side classifier + cached profile
    currentMappedFields = unifyMappedFields(currentDetectedFields, backendFields, cachedProfile);
    console.log("[SmartApply] Unified fields:", currentMappedFields.map((f) => ({
      elementId: f.elementId, label: f.label, canonicalKey: f.canonicalKey,
      status: f.status, confidence: f.confidence, proposedValue: f.proposedValue ? "(has value)" : null,
    })));

    renderAssistantView(currentDetectedFields, currentMappedFields);
  } catch (err) {
    showAlert(formAlert, formAlertIcon, formAlertMsg, "error", "❌", err.message);
    autofillCard.style.display = "none";
    manualCard.style.display = "none";
  } finally {
    scanFieldsBtn.disabled = false;
    scanFieldsIcon.textContent = "📋";
    scanFieldsText.textContent = "Scan Page Form Fields";
  }
});

function updateCounters() {
  const formStatsGrid = document.getElementById("formStatsGrid");
  if (!formStatsGrid) return;
  formStatsGrid.style.display = "grid";

  const statDetectedEl   = document.getElementById("statDetected");
  const statClassifiedEl = document.getElementById("statClassified");
  const statMatchedEl    = document.getElementById("statMatched");
  const statAwaitingEl   = document.getElementById("statAwaiting");
  const statFilledEl     = document.getElementById("statFilled");
  const statUnresolvedEl = document.getElementById("statUnresolved");

  const totalDetected = currentDetectedFields.length;
  const classified = currentMappedFields.filter((f) => f.canonicalKey && f.canonicalKey !== "unknown" && f.status !== "unrecognized").length;
  const matched = currentMappedFields.filter((f) => f.proposedValue || (f.fillable && f.value)).length;

  const checkedBoxes = autofillList ? autofillList.querySelectorAll(".field-cb:checked") : [];
  const awaiting = checkedBoxes.length;

  // Unresolved or skipped includes unclassified, candidate data missing, manual required, plus unchecked fillable
  const uncheckedFillable = (autofillList ? autofillList.querySelectorAll(".field-cb:not(:checked)") : []).length;
  const unfillable = currentMappedFields.filter((f) => !f.fillable || !f.proposedValue).length;
  const unresolvedOrSkipped = unfillable + uncheckedFillable;

  if (statDetectedEl)   statDetectedEl.textContent = totalDetected;
  if (statClassifiedEl) statClassifiedEl.textContent = classified;
  if (statMatchedEl)    statMatchedEl.textContent = matched;
  if (statAwaitingEl)   statAwaitingEl.textContent = awaiting;
  if (statFilledEl)     statFilledEl.textContent = totalFilledCount;
  if (statUnresolvedEl) statUnresolvedEl.textContent = unresolvedOrSkipped;
}

function renderAssistantView(rawFields, mappedFields) {
  const rawMap = {};
  rawFields.forEach((rf) => { rawMap[rf.field_id || rf.element_id] = rf; });

  // Separate into safe/autofill candidates and manual required fields
  const safeFields = [];
  const ambiguousFields = [];
  const manualFields = [];

  mappedFields.forEach((mf) => {
    if (mf.status === "safe_autofill" || (mf.fillable && (mf.proposedValue || mf.value) && mf.status !== "manual_required")) {
      if (mf.status === "ambiguous") {
        ambiguousFields.push(mf);
      } else {
        safeFields.push(mf);
      }
    } else {
      manualFields.push(mf);
    }
  });

  // Treat ambiguous as fillable but needing verification
  const fillableFields = [...safeFields, ...ambiguousFields];

  // Update counts
  autofillCount.textContent = fillableFields.length;
  manualCount.textContent = manualFields.length;
  totalManualCount = manualFields.length;

  // 1. Render Fillable Fields (safe + ambiguous)
  if (fillableFields.length > 0) {
    autofillList.innerHTML = fillableFields
      .map((sf) => {
        const raw = rawMap[sf.elementId || sf.field_id] || sf._raw || {};
        const label = sf.label || sf.display_label || getBestLabel(raw);
        const typeDisplay = sf.canonicalKey && sf.canonicalKey !== "unknown"
          ? sf.canonicalKey.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
          : (sf.field_type !== "unknown" ? sf.field_type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Detected Field");
        const source = sf.source || getProfileFieldSource(sf.canonicalKey || sf.field_type);
        const isAmbiguous = sf.status === "ambiguous" || sf.confidence < 0.90;
        const badgeClass = isAmbiguous ? "medium" : "high";
        const badgeText = isAmbiguous
          ? `Verify · ${Math.round(sf.confidence * 100)}%`
          : `Verified · ${Math.round(sf.confidence * 100)}%`;
        const confidenceEmoji = sf.confidence >= 0.90 ? "✓" : "⚠️";
        const val = sf.proposedValue !== undefined && sf.proposedValue !== null ? sf.proposedValue : (sf.value || "");

        return `
          <div class="field-approval-item${isAmbiguous ? " field-ambiguous" : ""}" id="item-${escHtml(sf.elementId || sf.field_id)}">
            <div class="field-approval-left">
              <input type="checkbox" class="field-cb" data-field-id="${escHtml(sf.elementId || sf.field_id)}" checked title="Check to approve, uncheck to skip" />
              <div class="field-label-group">
                <div class="field-label-text" title="${escHtml(label)}">${escHtml(label)}</div>
                <div class="field-meta-tag">${escHtml(typeDisplay)} · <span class="field-source">${escHtml(source)}</span></div>
              </div>
            </div>
            <div class="field-approval-right">
              <div class="field-input-row">
                <input type="text" class="field-value-input" data-field-id="${escHtml(sf.elementId || sf.field_id)}" value="${escHtml(val)}" title="Edit value before filling" />
                <button type="button" class="btn-fill-single" data-field-id="${escHtml(sf.elementId || sf.field_id)}" data-label="${escHtml(label)}" title="Approve & fill this field only">Fill</button>
                <button type="button" class="btn-skip-single" data-field-id="${escHtml(sf.elementId || sf.field_id)}" title="Skip this field">Skip</button>
              </div>
              <span class="confidence-badge ${badgeClass}" title="Confidence: ${Math.round(sf.confidence * 100)}%">${confidenceEmoji} ${badgeText}</span>
            </div>
          </div>
        `;
      })
      .join("");

    autofillCard.style.display = "block";

    // Individual Fill Button Handlers
    const fillSingleBtns = autofillList.querySelectorAll(".btn-fill-single");
    fillSingleBtns.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const fieldId = btn.dataset.fieldId;
        const fieldLabel = btn.dataset.label || "Field";
        const inputEl = autofillList.querySelector(`input.field-value-input[data-field-id="${fieldId}"]`);
        const value = inputEl ? inputEl.value : "";
        const mf = currentMappedFields.find((f) => (f.elementId || f.field_id) === fieldId);

        btn.disabled = true;
        btn.textContent = "…";

        try {
          const response = await sendMessageToActiveTab({
            action: "FILL_FIELDS",
            fields: [{
              field_id: fieldId,
              value: value,
              input_type: mf ? mf.inputType : undefined,
            }],
          });

          if (!response || !response.ok) {
            throw new Error(response ? response.error : "Failed to fill field");
          }

          btn.textContent = "✓ Filled";
          btn.classList.add("filled");
          const itemEl = document.getElementById(`item-${fieldId}`);
          if (itemEl) itemEl.classList.add("field-filled");

          // Uncheck checkbox to indicate it's already filled
          const cb = autofillList.querySelector(`input.field-cb[data-field-id="${fieldId}"]`);
          if (cb) cb.checked = false;

          totalFilledCount++;
          updateApproveBtnState();
          updateCounters();
          showAlert(formAlert, formAlertIcon, formAlertMsg, "success", "✓",
            `Filled "${fieldLabel}" with "${value}". Please inspect on page.`);

          stepController.style.display = "flex";
          finalReviewCard.style.display = "flex";
          statFilledCount.textContent = `${totalFilledCount} Field(s) Auto-Filled`;
          statManualCount.textContent = `${totalManualCount} Manual Field(s)`;
        } catch (err) {
          btn.disabled = false;
          btn.textContent = "Fill";
          showAlert(formAlert, formAlertIcon, formAlertMsg, "error", "❌", err.message);
        }
      });
    });

    // Individual Skip Button Handlers
    const skipSingleBtns = autofillList.querySelectorAll(".btn-skip-single");
    skipSingleBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const fieldId = btn.dataset.fieldId;
        const cb = autofillList.querySelector(`input.field-cb[data-field-id="${fieldId}"]`);
        if (cb) cb.checked = false;
        const itemEl = document.getElementById(`item-${fieldId}`);
        if (itemEl) itemEl.classList.add("field-skipped");
        btn.disabled = true;
        btn.textContent = "Skipped";
        updateApproveBtnState();
        updateCounters();
      });
    });

    const cbs = autofillList.querySelectorAll(".field-cb");
    cbs.forEach((cb) => cb.addEventListener("change", () => {
      updateApproveBtnState();
      updateCounters();
    }));
    updateApproveBtnState();
  } else {
    autofillCard.style.display = "none";
  }

  // 2. Render Manual Input Required List
  if (manualFields.length > 0) {
    manualList.innerHTML = manualFields
      .map((mf) => {
        const raw = rawMap[mf.elementId || mf.field_id] || mf._raw || {};
        const label = mf.label || mf.display_label || getBestLabel(raw);

        // Provide specific manual reason based on status
        let reason = mf.manual_reason;
        if (!reason) {
          if (mf.status === "unrecognized" || mf.canonicalKey === "unknown") {
            reason = label && label !== "Unknown Field"
              ? `"${label}" is not recognized — please fill manually on the page.`
              : "Unrecognized field — please fill manually.";
          } else if (mf.reason === "candidate_data_not_available") {
            reason = `${label} was recognized but not found in your resume profile.`;
          } else if (mf.reason === "manual_input_required") {
            reason = `${label} requires a personal response — not stored in resume data.`;
          } else {
            reason = "Please fill this field manually on the page.";
          }
        }

        const reqBadge = (raw.is_required || raw.required)
          ? '<span class="req-star" title="Required field on page">*</span>'
          : "";
        const fieldTypeTag = mf.canonicalKey && mf.canonicalKey !== "unknown"
          ? `<span class="field-type-badge">${escHtml(mf.canonicalKey.replace(/_/g, " "))}</span>`
          : "";

        return `
          <div class="manual-item">
            <div class="manual-item-left">
              <div class="manual-item-label">${escHtml(label)} ${reqBadge} ${fieldTypeTag}</div>
              <div class="manual-item-reason">${escHtml(reason)}</div>
            </div>
            <button type="button" class="btn-find-field" data-field-id="${escHtml(mf.elementId || mf.field_id)}" data-label="${escHtml(label)}">
              <span>🔍</span>
              <span>Find</span>
            </button>
          </div>
        `;
      })
      .join("");

    manualCard.style.display = "block";

    const findBtns = manualList.querySelectorAll(".btn-find-field");
    findBtns.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const fieldId = btn.dataset.fieldId;
        const fieldLabel = btn.dataset.label;
        try {
          await sendMessageToActiveTab({
            action: "HIGHLIGHT_FIELD",
            field_id: fieldId,
            label: fieldLabel,
          });
        } catch (err) {
          showAlert(formAlert, formAlertIcon, formAlertMsg, "warning", "⚠️", err.message);
        }
      });
    });
  } else {
    manualCard.style.display = "none";
  }

  // Update accurate counters
  updateCounters();

  const totalScanned = rawFields.length;
  const safeCount = safeFields.length;
  const ambigCount = ambiguousFields.length;
  const unknownCount = manualFields.filter((f) => f.status === "unrecognized" || f.canonicalKey === "unknown").length;
  const missingCount = manualFields.filter((f) => f.status !== "unrecognized" && f.canonicalKey !== "unknown").length;

  let summary = `Scanned ${totalScanned} field(s): `;
  if (safeCount > 0) summary += `${safeCount} verified match${safeCount !== 1 ? "es" : ""}`;
  if (ambigCount > 0) summary += `${safeCount > 0 ? ", " : ""}${ambigCount} need${ambigCount !== 1 ? "" : "s"} verification`;
  if (missingCount > 0) summary += `, ${missingCount} not in profile`;
  if (unknownCount > 0) summary += `, ${unknownCount} unrecognized`;
  summary += ".";

  showAlert(formAlert, formAlertIcon, formAlertMsg, fillableFields.length > 0 ? "success" : "info",
    fillableFields.length > 0 ? "✅" : "ℹ️", summary);
}

// ─── Bulk Select / Deselect Handlers ──────────────────────────────────────────

if (selectAllBtn) {
  selectAllBtn.addEventListener("click", () => {
    const cbs = autofillList.querySelectorAll(".field-cb");
    cbs.forEach((cb) => { cb.checked = true; });
    updateApproveBtnState();
    updateCounters();
  });
}

if (deselectAllBtn) {
  deselectAllBtn.addEventListener("click", () => {
    const cbs = autofillList.querySelectorAll(".field-cb");
    cbs.forEach((cb) => { cb.checked = false; });
    updateApproveBtnState();
    updateCounters();
  });
}

function updateApproveBtnState() {
  const allCbs = autofillList.querySelectorAll(".field-cb");
  const checked = autofillList.querySelectorAll(".field-cb:checked");
  approveFillBtn.disabled = (checked.length === 0);
  if (checked.length === 0) {
    approveFillText.textContent = "Select Fields to Fill";
  } else if (checked.length === allCbs.length && allCbs.length > 0) {
    approveFillText.textContent = `Approve All Matched Fields (${checked.length})`;
  } else {
    approveFillText.textContent = `Approve & Auto-Fill (${checked.length})`;
  }
}

// ─── Approve & Autofill Execution ─────────────────────────────────────────────

approveFillBtn.addEventListener("click", async () => {
  const checkedBoxes = Array.from(autofillList.querySelectorAll(".field-cb:checked"));
  if (checkedBoxes.length === 0) {
    showAlert(formAlert, formAlertIcon, formAlertMsg, "info", "ℹ️",
      "Please select at least one field to auto-fill.");
    return;
  }

  approveFillBtn.disabled = true;
  approveFillIcon.innerHTML = '<div class="spinner"></div>';
  approveFillText.textContent = "Auto-filling…";

  try {
    const payload = checkedBoxes.map((cb) => {
      const fieldId = cb.dataset.fieldId;
      const inputEl = autofillList.querySelector(`input.field-value-input[data-field-id="${fieldId}"]`);
      const value = inputEl ? inputEl.value : "";
      const mf = currentMappedFields.find((f) => (f.elementId || f.field_id) === fieldId);
      return {
        field_id: fieldId,
        value: value,
        input_type: mf ? mf.inputType : undefined,
      };
    });

    const response = await sendMessageToActiveTab({
      action: "FILL_FIELDS",
      fields: payload,
    });

    if (!response || !response.ok) {
      throw new Error(response ? response.error : "Auto-fill failed to execute on page.");
    }

    const { filledCount, skippedCount } = response.data;
    totalFilledCount += filledCount;

    showAlert(
      formAlert,
      formAlertIcon,
      formAlertMsg,
      "success",
      "⚡",
      `Successfully filled ${filledCount} field(s)! (${skippedCount} skipped). Please inspect values on the page.`
    );

    // Show step controller and final review card
    stepController.style.display = "flex";
    finalReviewCard.style.display = "flex";
    statFilledCount.textContent = `${totalFilledCount} Field(s) Auto-Filled`;
    statManualCount.textContent = `${totalManualCount} Manual Field(s)`;
    updateCounters();
  } catch (err) {
    showAlert(formAlert, formAlertIcon, formAlertMsg, "error", "❌", err.message);
  } finally {
    approveFillBtn.disabled = false;
    approveFillIcon.textContent = "✓";
    updateApproveBtnState();
    updateCounters();
  }
});

// ─── Step & Section Controller ────────────────────────────────────────────────

if (nextStepBtn) {
  nextStepBtn.addEventListener("click", async () => {
    showAlert(
      formAlert,
      formAlertIcon,
      formAlertMsg,
      "info",
      "➔",
      "Please advance to the next step on the application website, then click 'Scan Page Form Fields' above."
    );
    try {
      const tab = await getActiveTab();
      if (tab && tab.id) {
        chrome.tabs.update(tab.id, { active: true });
      }
    } catch (_) {}
  });
}

// ─── Final Review & Safety Gate ───────────────────────────────────────────────

if (finalConfirmCb && finalSubmitReadyBtn) {
  finalConfirmCb.addEventListener("change", () => {
    finalSubmitReadyBtn.disabled = !finalConfirmCb.checked;
  });

  finalSubmitReadyBtn.addEventListener("click", async () => {
    try {
      const response = await sendMessageToActiveTab({ action: "CHECK_FORM_COMPLETION" });
      if (response && response.ok) {
        const { emptyRequiredCount, emptyRequiredFields } = response.data;
        if (emptyRequiredCount > 0) {
          const names = emptyRequiredFields
            .slice(0, 3)
            .map((f) => f.label || f.placeholder || f.name || "Field")
            .join(", ");
          showAlert(
            formAlert,
            formAlertIcon,
            formAlertMsg,
            "warning",
            "⚠️",
            `Found ${emptyRequiredCount} unfilled required field(s) on page (${names}${emptyRequiredCount > 3 ? "…" : ""}). Please complete them before final submit.`
          );
          return;
        }
      }

      showAlert(
        formAlert,
        formAlertIcon,
        formAlertMsg,
        "success",
        "🛡️",
        "All checks passed! Review your answers on the page, then click the website's Submit button."
      );
    } catch (err) {
      showAlert(
        formAlert,
        formAlertIcon,
        formAlertMsg,
        "success",
        "🛡️",
        "Final review acknowledged. Please review all fields on the webpage and click Submit when ready."
      );
    }
  });
}

// ─── Sequential Manual-Selection Autofill Controller ──────────────────────────

function extractCandidateProperties(profile) {
  if (!profile) return [];
  const pi = profile.personal_information || {};
  const edu = (profile.education || []).slice().sort((a, b) => (b.id || 0) - (a.id || 0));
  const exps = profile.experience || [];
  const projs = profile.projects || [];
  const links = profile.links || [];
  const skills = (profile.skills || []).map((s) => s.skill_name).filter(Boolean);

  let fullName = pi.name || null;
  let firstName = null, lastName = null;
  if (fullName) {
    const parts = fullName.trim().split(/\s+/);
    firstName = parts[0] || null;
    lastName = parts.length > 1 ? parts.slice(1).join(" ") : null;
  }

  // Find specific links
  const ghLink = links.find((l) => (l.url_type || "").toLowerCase().includes("github") || (l.url || "").toLowerCase().includes("github.com"))?.url || null;
  const liLink = links.find((l) => (l.url_type || "").toLowerCase().includes("linkedin") || (l.url || "").toLowerCase().includes("linkedin.com"))?.url || null;
  const portfolioLink = links.find((l) => (l.url_type || "").toLowerCase().includes("portfolio") || (l.url || "").toLowerCase().includes("portfolio"))?.url || null;
  const websiteLink = links.find((l) => (l.url_type || "").toLowerCase().includes("website") || (!l.url_type && l.url))?.url || null;

  // Primary institution & degree
  const primaryEdu = edu.length > 0 ? edu[0] : null;
  const university = primaryEdu ? primaryEdu.institution : null;
  const degree = primaryEdu ? primaryEdu.degree : null;
  const fieldOfStudy = primaryEdu ? primaryEdu.field : null;
  let gradYear = null;
  if (primaryEdu && primaryEdu.dates) {
    const years = primaryEdu.dates.match(/\b(19|20)\d{2}\b/g);
    if (years) gradYear = years[years.length - 1];
  }

  // Work experience highlights
  const currentExp = exps.length > 0 ? exps[exps.length - 1] : null;
  const previousExp = exps.length >= 2 ? exps[exps.length - 2] : null;
  const currentCompany = currentExp ? currentExp.company : null;
  const jobTitle = currentExp ? currentExp.role : null;
  const yearsExp = exps.length > 0 ? String(Math.max(1, exps.length)) : null;

  const experienceSummary = exps.length > 0
    ? exps.map((e) => `${e.role || "Role"} at ${e.company || "Company"}${e.description ? ` (${e.description})` : ""}`).join("; ")
    : null;

  const projectsSummary = projs.length > 0
    ? projs.map((p) => `${p.title || p.project_name || "Project"}${p.description ? `: ${p.description}` : ""}`).join("; ")
    : null;

  const skillsSummary = skills.length > 0 ? skills.join(", ") : null;

  // Location details
  const location = pi.location || "";
  const locParts = location.split(",").map((s) => s.trim()).filter(Boolean);
  const city = locParts.length > 0 ? locParts[0] : null;
  const state = locParts.length > 1 ? locParts[1].replace(/\b\d{5,6}\b/g, "").trim() : null;
  const country = locParts.length > 2 ? locParts[2] : null;

  return [
    { key: "full_name", label: "Full Name", value: fullName },
    { key: "first_name", label: "First Name", value: firstName },
    { key: "last_name", label: "Last Name", value: lastName },
    { key: "email", label: "Email", value: pi.email && pi.email !== "default@smartapply.local" ? pi.email : null },
    { key: "phone", label: "Phone", value: pi.phone || null },
    { key: "course", label: "Course / Field of Study", value: fieldOfStudy },
    { key: "college", label: "College / University", value: university },
    { key: "degree", label: "Degree", value: degree },
    { key: "graduation_year", label: "Graduation Year", value: gradYear },
    { key: "skills", label: "Skills", value: skillsSummary },
    { key: "projects", label: "Projects", value: projectsSummary },
    { key: "experience", label: "Work Experience", value: experienceSummary },
    { key: "current_company", label: "Current Company", value: currentCompany },
    { key: "job_title", label: "Job Title / Role", value: jobTitle },
    { key: "years_of_experience", label: "Years of Experience", value: yearsExp },
    { key: "city", label: "City", value: city },
    { key: "state", label: "State", value: state },
    { key: "country", label: "Country", value: country },
    { key: "address", label: "Location / Address", value: location || null },
    { key: "linkedin", label: "LinkedIn URL", value: liLink },
    { key: "github", label: "GitHub URL", value: ghLink },
    { key: "portfolio", label: "Portfolio URL", value: portfolioLink || websiteLink },
  ];
}

function renderSequentialProperties(profile) {
  if (!seqPropertiesList) return;
  const props = extractCandidateProperties(profile);

  if (!props.length) {
    seqPropertiesList.innerHTML = '<div class="seq-loading-props">No profile data found. Upload a resume first.</div>';
    return;
  }

  seqPropertiesList.innerHTML = props.map((p) => {
    const hasValue = p.value && String(p.value).trim().length > 0;
    const valDisplay = hasValue ? escHtml(p.value) : '<span class="empty">(not in profile)</span>';
    const disabledAttr = hasValue ? "" : "disabled";
    const titleAttr = hasValue ? `Pass "${escHtml(p.value)}" into focused field` : "Value not available in profile";

    return `
      <div class="seq-prop-item">
        <div class="seq-prop-info">
          <div class="seq-prop-key">${escHtml(p.label)}</div>
          <div class="seq-prop-val" title="${hasValue ? escHtml(p.value) : ''}">${valDisplay}</div>
        </div>
        <button type="button" class="btn-pass" data-prop-key="${escHtml(p.key)}" data-prop-label="${escHtml(p.label)}" data-prop-val="${escHtml(p.value || '')}" ${disabledAttr} title="${titleAttr}">
          Pass ➔
        </button>
      </div>
    `;
  }).join("");

  // Attach click listeners to all Pass buttons
  const passBtns = seqPropertiesList.querySelectorAll(".btn-pass:not(:disabled)");
  passBtns.forEach((btn) => {
    btn.addEventListener("click", () => handlePassButtonClick(btn));
  });
}

function updateSequentialUI(state) {
  currentSequentialState = state;
  if (!state || !state.active || state.total === 0) {
    seqActivePanel.style.display = "none";
    seqStartText.textContent = "Start Sequential Fill";
    seqStartIcon.textContent = "▶";
    return;
  }

  seqActivePanel.style.display = "flex";
  seqStartText.textContent = "Rescan / Restart";
  seqStartIcon.textContent = "🔄";

  const total = state.total || 0;
  const currentIdx = state.currentIndex !== undefined ? state.currentIndex : 0;
  const completed = state.completedCount || 0;

  seqPositionIndicator.textContent = `Field ${currentIdx + 1} of ${total}`;

  if (state.currentField) {
    seqFieldTypeBadge.textContent = state.currentField.type || "Text";
    seqCurrentFieldLabel.textContent = state.currentField.label || `Field ${currentIdx + 1}`;
    seqCurrentFieldLabel.title = state.currentField.label || "";
    const curVal = state.currentField.currentValue;
    seqCurrentValPreview.textContent = (curVal && curVal.trim())
      ? `Current on page: "${curVal.substring(0, 40)}${curVal.length > 40 ? "…" : ""}"`
      : "Current on page: (Empty)";
  } else {
    seqFieldTypeBadge.textContent = "Completed";
    seqCurrentFieldLabel.textContent = "All fields passed or reviewed!";
    seqCurrentValPreview.textContent = "";
  }

  const pct = Math.min(100, Math.round(((currentIdx + (state.currentField && state.currentField.isCompleted ? 1 : 0)) / Math.max(1, total)) * 100));
  seqProgressBar.style.width = `${pct}%`;
}

async function handlePassButtonClick(btn) {
  const propKey = btn.dataset.propKey;
  const propLabel = btn.dataset.propLabel;
  const propVal = btn.dataset.propVal;

  if (!propVal || !propVal.trim()) {
    showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "warning", "⚠️",
      `Value for "${propLabel}" is empty. Cannot insert.`);
    return;
  }

  // If sequential fill hasn't been started yet, start it automatically!
  if (!currentSequentialState || !currentSequentialState.active) {
    try {
      const startRes = await sendMessageToActiveTab({ action: "SEQ_START" });
      if (!startRes || !startRes.ok) {
        throw new Error(startRes ? startRes.error : "Could not start sequential navigation.");
      }
      updateSequentialUI(startRes);
    } catch (e) {
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "error", "❌", e.message);
      return;
    }
  }

  btn.disabled = true;
  const originalText = btn.textContent;
  btn.textContent = "…";

  try {
    const res = await sendMessageToActiveTab({
      action: "SEQ_PASS_VALUE",
      property: propLabel || propKey,
      value: propVal,
      forceOverwrite: false,
    });

    if (!res) throw new Error("No response from active tab.");

    // Handle overwrite confirmation requirement
    if (res.requireOverwriteConfirmation) {
      pendingOverwritePayload = { property: propLabel || propKey, value: propVal };
      seqOverwriteExistingVal.textContent = res.currentValue;
      seqOverwriteNewVal.textContent = `"${propVal.substring(0, 30)}${propVal.length > 30 ? "…" : ""}"`;
      seqOverwriteWarn.style.display = "flex";
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "warning", "⚠️",
        `Field already contains a value. Confirm below to overwrite, or Skip to keep existing.`);
      btn.disabled = false;
      btn.textContent = originalText;
      return;
    }

    if (!res.ok) {
      throw new Error(res.error || "Failed to pass value into field.");
    }

    // Success!
    btn.classList.add("passed-success");
    btn.textContent = "✓ Passed";
    setTimeout(() => {
      btn.classList.remove("passed-success");
      btn.textContent = originalText;
      btn.disabled = false;
    }, 1500);

    updateSequentialUI(res);
    hideAlert(seqAlert);
    showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "success", "✓",
      `Inserted "${propLabel}" into field. Focused next field.`);
    setTimeout(() => hideAlert(seqAlert), 3500);

  } catch (err) {
    btn.disabled = false;
    btn.textContent = originalText;
    showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "error", "❌", err.message);
  }
}

// Confirmation button handlers for non-empty overwrite
if (seqConfirmOverwriteBtn && seqCancelOverwriteBtn) {
  seqConfirmOverwriteBtn.addEventListener("click", async () => {
    if (!pendingOverwritePayload) return;
    seqConfirmOverwriteBtn.disabled = true;
    try {
      const res = await sendMessageToActiveTab({
        action: "SEQ_PASS_VALUE",
        property: pendingOverwritePayload.property,
        value: pendingOverwritePayload.value,
        forceOverwrite: true,
      });

      if (!res || !res.ok) {
        throw new Error(res ? res.error : "Failed to overwrite value.");
      }

      seqOverwriteWarn.style.display = "none";
      pendingOverwritePayload = null;
      updateSequentialUI(res);
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "success", "✓",
        `Overwrote field with "${res.passedProperty}". Focused next field.`);
      setTimeout(() => hideAlert(seqAlert), 3500);
    } catch (e) {
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "error", "❌", e.message);
    } finally {
      seqConfirmOverwriteBtn.disabled = false;
    }
  });

  seqCancelOverwriteBtn.addEventListener("click", () => {
    seqOverwriteWarn.style.display = "none";
    pendingOverwritePayload = null;
    hideAlert(seqAlert);
  });
}

// Start Sequential Fill button handler
if (seqStartBtn) {
  seqStartBtn.addEventListener("click", async () => {
    seqStartBtn.disabled = true;
    seqStartIcon.innerHTML = '<div class="spinner"></div>';
    hideAlert(seqAlert);

    try {
      const res = await sendMessageToActiveTab({ action: "SEQ_START" });
      if (!res || !res.ok) {
        throw new Error(res ? res.error : "Failed to scan fields on page.");
      }

      updateSequentialUI(res);
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "success", "⚡",
        `Started sequential navigation (${res.total} fields detected). Field 1 is now focused.`);
      setTimeout(() => hideAlert(seqAlert), 3000);
    } catch (err) {
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "error", "❌", err.message);
    } finally {
      seqStartBtn.disabled = false;
      seqStartIcon.textContent = "▶";
    }
  });
}

// Previous Field navigation
if (seqPrevBtn) {
  seqPrevBtn.addEventListener("click", async () => {
    hideAlert(seqAlert);
    try {
      const res = await sendMessageToActiveTab({ action: "SEQ_PREV_FIELD" });
      if (res && res.ok) updateSequentialUI(res);
    } catch (e) {
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "error", "❌", e.message);
    }
  });
}

// Next Field navigation (strictly moves focus without inserting any value)
if (seqNextBtn) {
  seqNextBtn.addEventListener("click", async () => {
    hideAlert(seqAlert);
    try {
      const res = await sendMessageToActiveTab({ action: "SEQ_NEXT_FIELD" });
      if (res && res.ok) updateSequentialUI(res);
    } catch (e) {
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "error", "❌", e.message);
    }
  });
}

// Skip Field navigation
if (seqSkipBtn) {
  seqSkipBtn.addEventListener("click", async () => {
    hideAlert(seqAlert);
    try {
      const res = await sendMessageToActiveTab({ action: "SEQ_SKIP_FIELD" });
      if (res && res.ok) {
        updateSequentialUI(res);
        showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "info", "↷", "Skipped field. Advanced to next.");
        setTimeout(() => hideAlert(seqAlert), 2000);
      }
    } catch (e) {
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "error", "❌", e.message);
    }
  });
}

// Restart Sequence
if (seqRestartBtn) {
  seqRestartBtn.addEventListener("click", async () => {
    hideAlert(seqAlert);
    try {
      const res = await sendMessageToActiveTab({ action: "SEQ_RESTART" });
      if (res && res.ok) {
        updateSequentialUI(res);
        showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "info", "🔄", "Sequence restarted at Field 1.");
        setTimeout(() => hideAlert(seqAlert), 2500);
      }
    } catch (e) {
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "error", "❌", e.message);
    }
  });
}

// Stop Sequence
if (seqStopBtn) {
  seqStopBtn.addEventListener("click", async () => {
    hideAlert(seqAlert);
    try {
      await sendMessageToActiveTab({ action: "SEQ_STOP" });
      currentSequentialState = null;
      seqActivePanel.style.display = "none";
      seqStartText.textContent = "Start Sequential Fill";
      seqStartIcon.textContent = "▶";
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "info", "⏹", "Sequential navigation stopped.");
      setTimeout(() => hideAlert(seqAlert), 2500);
    } catch (e) {
      showAlert(seqAlert, seqAlertIcon, seqAlertMsg, "error", "❌", e.message);
    }
  });
}

// Query sequential state on popup open / restore
async function initSequentialWorkflow() {
  try {
    const cached = await getCachedProfile();
    if (cached) {
      renderSequentialProperties(cached);
    }
    const stateRes = await sendMessageToActiveTab({ action: "SEQ_GET_STATE" });
    if (stateRes && stateRes.ok && stateRes.active) {
      updateSequentialUI(stateRes);
    }
  } catch (e) {
    // Tab might be restricted or content script not ready yet
  }
}


