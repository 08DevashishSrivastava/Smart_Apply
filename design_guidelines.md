{
  "theme": {
    "philosophy": "Precision Minimalist Productivity (Linear x Raycast x Notion). Zero-fluff, hyper-functional, keyboard-first clarity, crisp 1px borders, subtle ambient micro-elevations, deliberate monospaced accents, and zero emoji clutter.",
    "mode_support": "Dual theme (Dark as default command-center mode, Clean Crisp Light mode for daylight review)",
    "tokens": {
      "dark": {
        "bg_canvas": "#090A0C",
        "bg_surface": "#111317",
        "bg_subtle": "#171A21",
        "bg_overlay": "#1E222B",
        "border_subtle": "#222631",
        "border_active": "#3B4254",
        "text_primary": "#F3F5F7",
        "text_secondary": "#9CA3AF",
        "text_muted": "#64748B",
        "accent_primary": "#3B82F6",
        "accent_primary_hover": "#2563EB",
        "accent_subtle": "rgba(59, 130, 246, 0.12)",
        "accent_warning": "#F59E0B",
        "accent_warning_subtle": "rgba(245, 158, 11, 0.12)",
        "accent_danger": "#EF4444",
        "accent_danger_subtle": "rgba(239, 68, 68, 0.12)",
        "accent_success": "#10B981",
        "accent_success_subtle": "rgba(16, 185, 129, 0.12)",
        "confidence_high": "#10B981",
        "confidence_medium": "#F59E0B",
        "confidence_low": "#94A3B8"
      },
      "light": {
        "bg_canvas": "#F8FAFC",
        "bg_surface": "#FFFFFF",
        "bg_subtle": "#F1F5F9",
        "bg_overlay": "#E2E8F0",
        "border_subtle": "#E2E8F0",
        "border_active": "#CBD5E1",
        "text_primary": "#0F172A",
        "text_secondary": "#475569",
        "text_muted": "#94A3B8",
        "accent_primary": "#2563EB",
        "accent_primary_hover": "#1D4ED8",
        "accent_subtle": "rgba(37, 99, 235, 0.08)",
        "accent_warning": "#D97706",
        "accent_warning_subtle": "rgba(217, 119, 6, 0.08)",
        "accent_danger": "#DC2626",
        "accent_danger_subtle": "rgba(220, 38, 38, 0.08)",
        "accent_success": "#059669",
        "accent_success_subtle": "rgba(5, 150, 105, 0.08)",
        "confidence_high": "#059669",
        "confidence_medium": "#D97706",
        "confidence_low": "#64748B"
      }
    }
  },
  "typography": {
    "font_family_headings": "Outfit, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    "font_family_body": "IBM Plex Sans, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    "font_family_mono": "JetBrains Mono, Menlo, Monaco, Consolas, monospace",
    "hierarchy": {
      "h1": "text-3xl sm:text-4xl font-semibold tracking-tight text-foreground leading-tight",
      "h2": "text-xl sm:text-2xl font-medium tracking-tight text-foreground leading-snug",
      "h3": "text-lg font-medium tracking-normal text-foreground",
      "h4": "text-sm font-semibold uppercase tracking-[0.08em] text-muted-foreground",
      "body": "text-sm text-foreground/90 leading-relaxed font-normal",
      "caption": "text-xs text-muted-foreground font-normal tracking-wide",
      "code_badge": "font-mono text-xs font-medium px-2 py-0.5 rounded bg-muted/60 text-foreground border border-border"
    },
    "rules": [
      "No generic Inter on main headings. Use Outfit or IBM Plex Sans with distinct weights.",
      "Uppercase only for small system labels/overlines (tracking-[0.1em] text-[11px]).",
      "Keep numerical metrics and confidence scores in monospace or tabular figures (font-mono tabular-nums).",
      "Strict ban on emojis as icons. Use Lucide SVG icons exclusively."
    ]
  },
  "spacing_and_layout": {
    "web_dashboard": {
      "sidebar_width": "260px fixed desktop, collapsible drawer mobile",
      "content_max_w": "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8",
      "card_padding": "p-5 sm:p-6",
      "grid_overview": "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8",
      "bento_split": "grid grid-cols-1 lg:grid-cols-12 gap-6",
      "subtle_borders": "1px solid border-border (subtle, crisp, no fuzzy thick outlines)",
      "corner_radius": "rounded-lg (8px-10px) - avoid oversized 24px+ bubble cards"
    },
    "chrome_extension_popup": {
      "dimensions": "width: 390px to 410px; max-height: 590px; overflow-x: hidden; overflow-y: auto;",
      "density": "Ultra-compact high density. 12px padding, 8px gaps, 12px text inputs, fast 1-click approvals.",
      "safe_area": "No horizontal scrolling under any viewport or zoom. Wrap table columns or use stacked field review cards."
    }
  },
  "visual_enhancers": {
    "borders_over_shadows": "Rely on 1px crisp borders (border border-border) instead of colored drop shadows.",
    "subtle_elevations": "shadow-[0_1px_2px_rgba(0,0,0,0.06)] for cards; hover:border-border/80 transition-colors.",
    "badges": "Pill-shaped or micro-rect rounded-md with 1px border matching accent tone.",
    "confidence_indicators": {
      "high": "bg-emerald-500/10 text-emerald-500 border-emerald-500/30",
      "medium": "bg-amber-500/10 text-amber-500 border-amber-500/30",
      "low": "bg-slate-500/10 text-slate-400 border-slate-500/30"
    },
    "grounding_warning_box": "Warm amber or cinnabar alert bar with mono-spaced quote anchors and an explicit 'Needs Verification' pill."
  },
  "component_specifications": {
    "sidebar_navigation": {
      "path": "/app/frontend/src/components/layout/AppSidebar.jsx",
      "items": [
        {"id": "overview", "label": "Overview", "icon": "LayoutDashboard", "testId": "nav-item-overview"},
        {"id": "profile", "label": "My Profile", "icon": "UserCheck", "testId": "nav-item-profile"},
        {"id": "job-analysis", "label": "Job Analysis", "icon": "ScanSearch", "testId": "nav-item-job-analysis"},
        {"id": "application-assistant", "label": "Application Assistant", "icon": "Sparkles", "testId": "nav-item-application-assistant"},
        {"id": "settings", "label": "Settings & Tokens", "icon": "KeyRound", "testId": "nav-item-settings"}
      ]
    },
    "header_bar": {
      "path": "/app/frontend/src/components/layout/AppHeader.jsx",
      "requirements": "Includes breadcrumbs, live backend API status badge, active resume chip, extension download shortcut button, and theme switcher (Dark/Light). Never transparent."
    },
    "stats_overview": {
      "path": "/app/frontend/src/components/dashboard/StatsOverview.jsx",
      "cards": [
        {"id": "profile-completion", "label": "Profile Completion", "value": "92%", "testId": "stat-profile-completion"},
        {"id": "resume-status", "label": "Parsed Resume", "value": "Senior_FullStack_2026.pdf", "testId": "stat-resume-status"},
        {"id": "skills-count", "label": "Verified Skills", "value": "28 Core Skills", "testId": "stat-skills-count"},
        {"id": "latest-match-score", "label": "Latest Match Score", "value": "88% Match", "testId": "stat-latest-match-score"}
      ]
    },
    "profile_editor": {
      "path": "/app/frontend/src/components/profile/ProfileEditor.jsx",
      "sections": [
        "Personal Contact Info (Name, Email, Phone, Location, Portfolio, LinkedIn, GitHub)",
        "Interactive Skill Chips (Category tags, Add new skill, Delete, Skill proficiency rating)",
        "Experience List with inline Edit/Add modals (Title, Company, Period, Bullet points with quantified achievements)",
        "Education & Certifications records",
        "Projects showcase with tech stack tags"
      ]
    },
    "resume_dropzone": {
      "path": "/app/frontend/src/components/profile/ResumeDropzone.jsx",
      "features": "Drag & drop file upload for PDF/DOCX/TXT, simulated or real FastAPI parse preview, extracted text tabs, parse confidence metrics."
    },
    "job_analysis": {
      "path": "/app/frontend/src/components/jobs/JobAnalysisView.jsx",
      "features": "Paste raw Job Description or import active tab, calculate JD match percentage score with breakdown circle/bar, matched skills tags (emerald), missing skills tags (rose/amber), skill gap recommendations, and target role title detector."
    },
    "application_assistant": {
      "path": "/app/frontend/src/components/assistant/ApplicationAssistantView.jsx",
      "features": "Detected form fields table (First Name, Last Name, Email, Phone, Years of Experience, Salary Expectations, Notice Period, Custom Questions), confidence badges (High 98%, Med 75%, Low 40%), individual approve checkboxes, 'Fill Selected' action trigger, and status feedback banner."
    },
    "answer_generator": {
      "path": "/app/frontend/src/components/assistant/AnswerGeneratorView.jsx",
      "features": "Job question input prompt (e.g. 'Describe a challenging bug you fixed'), AI generation with evidence grounding highlights, warning banner for unsupported claims without resume backing, direct inline editing, and one-click 'Copy Answer' with Sonner toast."
    },
    "settings_and_tokens": {
      "path": "/app/frontend/src/components/settings/SettingsTokensView.jsx",
      "features": "Pair Extension section, 'Generate New Access Token' modal/dialog, token expiry selector, active tokens table with Copy token, Revoke token, Last used timestamp, and 'Download Extension (.zip)' button for local Chrome developer sideloading."
    },
    "chrome_extension_manifest_and_popup": {
      "folder": "/app/extension/",
      "files": [
        "manifest.json (Manifest V3, permissions: activeTab, scripting, storage)",
        "popup.html (400px fixed width, Linear-inspired dark styling, clean neutral UI)",
        "popup.css (CSS variables aligned with design tokens)",
        "popup.js (Auth token sync with backend, tab scraper, field filler, match widget)",
        "content.js (DOM input/select/textarea detection, highlighting, value injection)",
        "background.js (Service worker for extension life-cycle & badge status)"
      ]
    }
  },
  "data_testid_conventions": {
    "nav": "data-testid=\"nav-item-{section}\"",
    "buttons": "data-testid=\"{action}-button\" (e.g. data-testid=\"generate-token-button\", data-testid=\"fill-selected-fields-button\", data-testid=\"analyze-jd-button\")",
    "inputs": "data-testid=\"{field}-input\" (e.g. data-testid=\"token-name-input\", data-testid=\"jd-textarea-input\")",
    "cards": "data-testid=\"{name}-card\"",
    "badges": "data-testid=\"confidence-badge-{fieldName}\""
  },
  "UNIVERSAL GUIDELINES FOR MAIN AGENT": {
    "no_ai_emojis": "NEVER use 🤖, 🧠, 💡, 🔮, 🎯, etc. Use Lucide SVG icons (<Sparkles />, <Bot />, <Terminal />, <Key />).",
    "no_full_gradients": "Avoid garish full-screen gradients. Keep backgrounds solid or tinted (#090A0C or #F8FAFC) with delicate 1px border framing.",
    "no_center_disease": "Left-align dense tabular data, forms, and analytical summaries. Do not center entire page contents.",
    "hover_contrast": "Every interactive element must explicitly define hover text and background colors with adequate contrast.",
    "toasts": "Always use sonner toasts for feedback ('Token copied to clipboard', 'Selected fields approved', 'Resume parsed successfully').",
    "test_readiness": "Every button, input, toggle, tab, and card must provide a dedicated data-testid."
  }
}
