/**
 * SmartApply AI — Chrome Extension API helper
 * Communicates with the FastAPI backend at localhost:8000
 */

const BASE_URL = "http://localhost:8000";

/**
 * Check backend health.
 * @returns {Promise<{ok: boolean, status?: string, error?: string}>}
 */
async function checkHealth() {
  try {
    const res = await fetch(`${BASE_URL}/health`, {
      method: "GET",
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const data = await res.json();
      return { ok: true, status: data.status };
    }
    return { ok: false, error: `Server returned ${res.status}` };
  } catch (err) {
    return { ok: false, error: "Backend unreachable. Is FastAPI running on port 8000?" };
  }
}

/**
 * Upload a resume file to the backend.
 * @param {File} file
 * @returns {Promise<{ok: boolean, data?: object, error?: string}>}
 */
async function uploadResume(file) {
  try {
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${BASE_URL}/resume/upload`, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(30000),
    });

    let data = {};
    try {
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        data = await res.json();
      } else {
        const text = await res.text();
        data = { message: text ? text.slice(0, 300) : `HTTP ${res.status}` };
      }
    } catch (_) {
      data = { message: `Server returned HTTP ${res.status}` };
    }

    if (res.ok) {
      return { ok: true, data };
    }
    return {
      ok: false,
      status: res.status,
      error: data.message || data.detail || `Upload failed (HTTP ${res.status})`,
    };
  } catch (err) {
    const isTimeout =
      err.name === "TimeoutError" ||
      err.name === "AbortError" ||
      (typeof err.message === "string" && err.message.toLowerCase().includes("timed out"));

    if (isTimeout) {
      return {
        ok: false,
        error: "Resume upload timed out (exceeded 30s). Please check that the FastAPI backend and MySQL database are running and responsive.",
      };
    }
    if (typeof err.message === "string" && err.message.includes("Failed to fetch")) {
      return {
        ok: false,
        error: "Cannot connect to SmartApply backend at localhost:8000. Please check if the server is running.",
      };
    }
    return { ok: false, error: `Upload network error: ${err.message}` };
  }
}

/**
 * Fetch the candidate profile from the backend.
 * @returns {Promise<{ok: boolean, data?: object, status?: number, error?: string}>}
 */
async function fetchProfile() {
  try {
    const res = await fetch(`${BASE_URL}/profile`, {
      method: "GET",
      signal: AbortSignal.timeout(8000),
    });

    let data = {};
    try {
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        data = await res.json();
      } else {
        const text = await res.text();
        data = { message: text ? text.slice(0, 300) : `HTTP ${res.status}` };
      }
    } catch (_) {
      data = { message: `Server returned HTTP ${res.status}` };
    }

    if (res.ok) {
      return { ok: true, data };
    }
    return {
      ok: false,
      status: res.status,
      error: data.message || data.detail || `Profile fetch failed (HTTP ${res.status})`,
    };
  } catch (err) {
    const isTimeout =
      err.name === "TimeoutError" ||
      err.name === "AbortError" ||
      (typeof err.message === "string" && err.message.toLowerCase().includes("timed out"));

    if (isTimeout) {
      return { ok: false, error: "Profile fetch timed out (exceeded 8s). Backend may be busy." };
    }
    return { ok: false, error: `Network error: ${err.message}` };
  }
}

/**
 * Send extracted job description to backend for analysis and persistence.
 * @param {{url?: string, title?: string, company?: string, description: string}} jobData
 * @returns {Promise<{ok: boolean, data?: object, error?: string}>}
 */
async function analyzeJob(jobData) {
  try {
    const res = await fetch(`${BASE_URL}/job/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(jobData),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json();
    if (res.ok) {
      return { ok: true, data };
    }
    return {
      ok: false,
      error: data.message || data.detail || `Job analysis failed (${res.status})`,
    };
  } catch (err) {
    return { ok: false, error: `Network error: ${err.message}` };
  }
}

/**
 * Send detected form field metadata to backend to receive mapped candidate data.
 * @param {Array<object>} fields
 * @returns {Promise<{ok: boolean, data?: object, error?: string}>}
 */
async function getFormRelevantData(fields) {
  try {
    const res = await fetch(`${BASE_URL}/form/relevant-data`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields }),
      signal: AbortSignal.timeout(12000),
    });
    const data = await res.json();
    if (res.ok) {
      return { ok: true, data };
    }
    return {
      ok: false,
      error: data.message || data.detail || `Form data mapping failed (${res.status})`,
    };
  } catch (err) {
    return { ok: false, error: `Network error: ${err.message}` };
  }
}

/**
 * Request candidate matching intelligence against a job posting.
 * @param {number} jobId
 * @param {number|null} userId
 * @returns {Promise<{ok: boolean, data?: object, error?: string}>}
 */
async function matchJob(jobId, userId = null) {
  try {
    const res = await fetch(`${BASE_URL}/job/match`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ job_id: jobId, user_id: userId }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    if (res.ok) {
      return { ok: true, data };
    }
    return {
      ok: false,
      error: data.message || data.detail || `Job match failed (${res.status})`,
    };
  } catch (err) {
    return { ok: false, error: `Network error: ${err.message}` };
  }
}

/**
 * Request structured requirement-by-requirement eligibility assessment.
 * @param {number} jobId
 * @param {number|null} userId
 * @returns {Promise<{ok: boolean, data?: object, error?: string}>}
 */
async function getJobEligibility(jobId, userId = null) {
  try {
    const res = await fetch(`${BASE_URL}/job/eligibility`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ job_id: jobId, user_id: userId }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    if (res.ok) {
      return { ok: true, data };
    }
    return {
      ok: false,
      error: data.message || data.detail || `Eligibility fetch failed (${res.status})`,
    };
  } catch (err) {
    return { ok: false, error: `Network error: ${err.message}` };
  }
}

