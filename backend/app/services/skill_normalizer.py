"""Skill normalization service.

Normalizes varied skill expressions and aliases into canonical taxonomy concepts.
"""
from __future__ import annotations

import re
from typing import Dict

# ---------------------------------------------------------------------------
# Canonical Skill Aliases Mapping
# ---------------------------------------------------------------------------

SKILL_ALIASES: Dict[str, str] = {
    # AI / ML
    "ml": "Machine Learning",
    "machine learning": "Machine Learning",
    "machine-learning": "Machine Learning",
    "ai": "Artificial Intelligence",
    "artificial intelligence": "Artificial Intelligence",
    "dl": "Deep Learning",
    "deep learning": "Deep Learning",
    "nlp": "Natural Language Processing",
    "natural language processing": "Natural Language Processing",
    "cv": "Computer Vision",
    "computer vision": "Computer Vision",
    "genai": "Generative AI",
    "generative ai": "Generative AI",
    "llm": "Large Language Models",
    "llms": "Large Language Models",
    "large language models": "Large Language Models",
    "pytorch": "PyTorch",
    "torch": "PyTorch",
    "tensorflow": "TensorFlow",
    "tf": "TensorFlow",
    "keras": "Keras",
    "scikit-learn": "Scikit-Learn",
    "scikit learn": "Scikit-Learn",
    "sklearn": "Scikit-Learn",
    "pandas": "Pandas",
    "numpy": "NumPy",

    # Languages
    "python": "Python",
    "py": "Python",
    "js": "JavaScript",
    "javascript": "JavaScript",
    "ts": "TypeScript",
    "typescript": "TypeScript",
    "golang": "Go",
    "go lang": "Go",
    "go": "Go",
    "c++": "C++",
    "cpp": "C++",
    "c#": "C#",
    "csharp": "C#",
    "java": "Java",
    "ruby": "Ruby",
    "php": "PHP",
    "rust": "Rust",
    "scala": "Scala",
    "kotlin": "Kotlin",
    "swift": "Swift",
    "r": "R",

    # Web & Backend Frameworks
    "fastapi": "FastAPI",
    "fast api": "FastAPI",
    "django": "Django",
    "django rest framework": "Django",
    "drf": "Django",
    "flask": "Flask",
    "spring": "Spring Boot",
    "spring boot": "Spring Boot",
    "springboot": "Spring Boot",
    "node": "Node.js",
    "node.js": "Node.js",
    "nodejs": "Node.js",
    "express": "Express.js",
    "express.js": "Express.js",
    "expressjs": "Express.js",
    "nest": "NestJS",
    "nestjs": "NestJS",
    "react": "React",
    "react.js": "React",
    "reactjs": "React",
    "react native": "React Native",
    "vue": "Vue",
    "vue.js": "Vue",
    "vuejs": "Vue",
    "angular": "Angular",
    "angular.js": "Angular",
    "angularjs": "Angular",
    "next.js": "Next.js",
    "nextjs": "Next.js",
    "next": "Next.js",
    "rest": "REST APIs",
    "rest api": "REST APIs",
    "rest apis": "REST APIs",
    "restful": "REST APIs",
    "restful api": "REST APIs",
    "restful apis": "REST APIs",
    "graphql": "GraphQL",
    "grpc": "gRPC",

    # Databases & Storage
    "postgres": "PostgreSQL",
    "postgresql": "PostgreSQL",
    "psql": "PostgreSQL",
    "mysql": "MySQL",
    "sqlite": "SQLite",
    "sql server": "Microsoft SQL Server",
    "mssql": "Microsoft SQL Server",
    "oracle": "Oracle DB",
    "mongodb": "MongoDB",
    "mongo": "MongoDB",
    "redis": "Redis",
    "elasticsearch": "Elasticsearch",
    "elastic search": "Elasticsearch",
    "cassandra": "Cassandra",
    "dynamodb": "DynamoDB",
    "sql": "SQL",
    "nosql": "NoSQL",

    # Cloud & DevOps
    "k8s": "Kubernetes",
    "kubernetes": "Kubernetes",
    "docker": "Docker",
    "containerization": "Docker",
    "docker containers": "Docker",
    "aws": "AWS",
    "amazon web services": "AWS",
    "gcp": "Google Cloud",
    "google cloud": "Google Cloud",
    "google cloud platform": "Google Cloud",
    "azure": "Azure",
    "microsoft azure": "Azure",
    "ci/cd": "CI/CD",
    "cicd": "CI/CD",
    "continuous integration": "CI/CD",
    "jenkins": "Jenkins",
    "github actions": "GitHub Actions",
    "terraform": "Terraform",
    "ansible": "Ansible",
    "linux": "Linux",
    "unix": "Linux",
    "git": "Git",
    "github": "GitHub",
    "gitlab": "GitLab",

    # Frontend UI
    "html": "HTML",
    "html5": "HTML",
    "css": "CSS",
    "css3": "CSS",
    "tailwind": "TailwindCSS",
    "tailwindcss": "TailwindCSS",
    "bootstrap": "Bootstrap",
}


def clean_skill_token(skill: str) -> str:
    """Lowercase and strip noise words from a raw skill token."""
    if not skill:
        return ""
    text = skill.strip().lower()
    # Remove surrounding punctuation (quotes, parens, brackets)
    text = re.sub(r"^[\W_]+|[\W_]+$", "", text)
    # Remove extraneous words like 'developer', 'engineer', 'development', 'programming', 'language'
    text = re.sub(r"\b(developer|engineer|development|programming|framework|library)\b", "", text).strip()
    # Collapse whitespace
    text = re.sub(r"\s+", " ", text)
    return text


def normalize_skill(skill: str) -> str:
    """
    Map a raw skill name to its canonical form.
    If not in canonical alias table, returns cleaned title-cased token.
    """
    if not skill:
        return ""
    cleaned = clean_skill_token(skill)
    if not cleaned:
        return skill.strip()

    if cleaned in SKILL_ALIASES:
        return SKILL_ALIASES[cleaned]

    # Try raw lowercased
    raw_lower = skill.strip().lower()
    if raw_lower in SKILL_ALIASES:
        return SKILL_ALIASES[raw_lower]

    # Return clean title case
    return skill.strip()


def are_skills_equivalent(skill1: str, skill2: str) -> bool:
    """Check if two skill strings represent the same canonical skill concept."""
    norm1 = normalize_skill(skill1).lower()
    norm2 = normalize_skill(skill2).lower()
    return norm1 == norm2
