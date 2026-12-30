import re
from functools import lru_cache

# canonical skill -> (category, aliases). Aliases are normalized via norm().
TAXONOMY = {
    # languages
    "Python": ("Languages", ["python3", "py"]),
    "JavaScript": ("Languages", ["js", "javascript es6", "es6", "ecmascript"]),
    "TypeScript": ("Languages", ["ts"]),
    "Java": ("Languages", ["java 8", "java 11", "java 17", "core java"]),
    "C": ("Languages", ["c language", "ansi c"]),
    "C++": ("Languages", ["cpp", "c plus plus"]),
    "C#": ("Languages", ["csharp", "c sharp"]),
    "Go": ("Languages", ["golang"]),
    "Rust": ("Languages", []),
    "Ruby": ("Languages", []),
    "PHP": ("Languages", []),
    "Kotlin": ("Languages", []),
    "Swift": ("Languages", []),
    "Scala": ("Languages", []),
    "R": ("Languages", ["r language", "r programming"]),
    "SQL": ("Languages", ["structured query language", "t-sql", "tsql", "pl/sql", "plsql"]),
    "Bash": ("Languages", ["shell scripting", "shell", "bash scripting"]),
    "HTML": ("Frontend", ["html5"]),
    "CSS": ("Frontend", ["css3"]),
    "Dart": ("Languages", []),
    "MATLAB": ("Languages", []),
    # frontend
    "React": ("Frontend", ["react.js", "reactjs", "react js"]),
    "Next.js": ("Frontend", ["nextjs", "next js"]),
    "Angular": ("Frontend", ["angularjs", "angular.js"]),
    "Vue.js": ("Frontend", ["vue", "vuejs", "vue js"]),
    "Svelte": ("Frontend", []),
    "Redux": ("Frontend", []),
    "Tailwind CSS": ("Frontend", ["tailwind", "tailwindcss"]),
    "Bootstrap": ("Frontend", []),
    "jQuery": ("Frontend", []),
    "React Native": ("Mobile", []),
    "Flutter": ("Mobile", []),
    "Android": ("Mobile", ["android development"]),
    "iOS": ("Mobile", ["ios development"]),
    # backend
    "Node.js": ("Backend", ["node", "nodejs", "node js"]),
    "Express.js": ("Backend", ["express", "expressjs"]),
    "Django": ("Backend", []),
    "Flask": ("Backend", []),
    "FastAPI": ("Backend", ["fast api"]),
    "Spring Boot": ("Backend", ["spring", "springboot", "spring framework"]),
    ".NET": ("Backend", ["dotnet", "asp.net", "asp.net core", ".net core"]),
    "Ruby on Rails": ("Backend", ["rails", "ror"]),
    "Laravel": ("Backend", []),
    "GraphQL": ("Backend", []),
    "REST APIs": ("Backend", ["rest", "restful", "rest api", "restful apis", "restful api", "rest apis"]),
    "gRPC": ("Backend", []),
    "Microservices": ("Backend", ["microservice", "microservices architecture"]),
    # databases
    "MySQL": ("Databases", []),
    "PostgreSQL": ("Databases", ["postgres", "postgre sql", "psql"]),
    "MongoDB": ("Databases", ["mongo"]),
    "SQLite": ("Databases", []),
    "Redis": ("Databases", []),
    "Oracle Database": ("Databases", ["oracle", "oracle db"]),
    "SQL Server": ("Databases", ["mssql", "microsoft sql server", "ms sql"]),
    "Elasticsearch": ("Databases", ["elastic search", "elk"]),
    "DynamoDB": ("Databases", []),
    "Cassandra": ("Databases", []),
    "Firebase": ("Databases", ["firestore"]),
    "SQLAlchemy": ("Backend", []),
    # cloud / devops
    "AWS": ("Cloud & DevOps", ["amazon web services", "ec2", "s3", "aws lambda", "lambda"]),
    "Azure": ("Cloud & DevOps", ["microsoft azure"]),
    "GCP": ("Cloud & DevOps", ["google cloud", "google cloud platform"]),
    "Docker": ("Cloud & DevOps", ["containers", "containerization"]),
    "Kubernetes": ("Cloud & DevOps", ["k8s"]),
    "Terraform": ("Cloud & DevOps", []),
    "CI/CD": ("Cloud & DevOps", ["ci cd", "continuous integration", "continuous delivery", "continuous deployment"]),
    "Jenkins": ("Cloud & DevOps", []),
    "GitHub Actions": ("Cloud & DevOps", []),
    "Linux": ("Cloud & DevOps", ["unix", "ubuntu"]),
    "Nginx": ("Cloud & DevOps", []),
    "Git": ("Tools", ["github", "gitlab", "version control", "bitbucket"]),
    "Jira": ("Tools", []),
    "Figma": ("Tools", []),
    "Postman": ("Tools", []),
    # data / ml
    "Machine Learning": ("Data & AI", ["ml"]),
    "Deep Learning": ("Data & AI", ["dl"]),
    "Natural Language Processing": ("Data & AI", ["nlp"]),
    "Computer Vision": ("Data & AI", ["cv", "opencv"]),
    "TensorFlow": ("Data & AI", ["tf", "keras"]),
    "PyTorch": ("Data & AI", ["torch"]),
    "scikit-learn": ("Data & AI", ["sklearn", "scikit learn"]),
    "Pandas": ("Data & AI", []),
    "NumPy": ("Data & AI", []),
    "Data Analysis": ("Data & AI", ["data analytics"]),
    "Data Visualization": ("Data & AI", ["tableau", "power bi", "matplotlib"]),
    "LLMs": ("Data & AI", ["large language models", "llm", "generative ai", "genai", "openai", "gpt"]),
    "Apache Spark": ("Data & AI", ["spark", "pyspark"]),
    "Kafka": ("Data & AI", ["apache kafka"]),
    "Airflow": ("Data & AI", ["apache airflow"]),
    "ETL": ("Data & AI", ["data pipelines", "data pipeline"]),
    "Statistics": ("Data & AI", []),
    # testing / practices
    "Unit Testing": ("Practices", ["pytest", "jest", "junit", "testing", "test automation"]),
    "Selenium": ("Practices", []),
    "Playwright": ("Practices", []),
    "Agile": ("Practices", ["scrum", "kanban"]),
    "System Design": ("Practices", ["distributed systems"]),
    "Data Structures": ("Practices", ["data structures and algorithms", "dsa", "algorithms"]),
    "Object-Oriented Programming": ("Practices", ["oop", "oops", "object oriented programming"]),
    "Security": ("Practices", ["application security", "cybersecurity", "owasp"]),
    # soft
    "Communication": ("Soft Skills", ["communication skills", "verbal communication", "written communication"]),
    "Leadership": ("Soft Skills", ["team leadership"]),
    "Teamwork": ("Soft Skills", ["collaboration", "team player"]),
    "Problem Solving": ("Soft Skills", ["problem-solving", "analytical skills"]),
    "Project Management": ("Soft Skills", []),
}

# related families give partial credit (e.g. MySQL vs PostgreSQL)
FAMILIES = [
    {"MySQL", "PostgreSQL", "SQLite", "SQL Server", "Oracle Database", "SQL"},
    {"MongoDB", "DynamoDB", "Cassandra", "Firebase", "Redis"},
    {"React", "Next.js", "Angular", "Vue.js", "Svelte"},
    {"Django", "Flask", "FastAPI"},
    {"Node.js", "Express.js"},
    {"AWS", "Azure", "GCP"},
    {"TensorFlow", "PyTorch", "scikit-learn"},
    {"Jenkins", "GitHub Actions", "CI/CD"},
    {"Docker", "Kubernetes"},
    {"JavaScript", "TypeScript"},
    {"Java", "Kotlin", "Scala"},
    {"Selenium", "Playwright", "Unit Testing"},
]

# short ambiguous aliases that must not be detected in free text
_TEXT_UNSAFE = {"r", "c", "go", "py", "js", "ts", "ml", "dl", "cv", "tf", "rest", "node", "spring", "shell",
                "spark", "oracle", "lambda", "s3", "mongo", "express", "vue", "torch", "testing", "containers",
                "llm", "gpt", "openai", "elk", "ror", "rails", "swift", "dart", "communication", "security",
                "leadership", "statistics", "unix", "ubuntu", "android", "ios", "flutter", "git", "github",
                "collaboration", "agile", "scrum", "kanban", "algorithms", "oop", "oops", "dsa"}


def norm(text: str) -> str:
    t = (text or "").lower().strip()
    t = re.sub(r"[\u2013\u2014_]", " ", t)
    t = re.sub(r"\s+", " ", t)
    return t.strip(" .,;:-")


@lru_cache(maxsize=1)
def alias_index() -> dict:
    idx = {}
    for canon, (_, aliases) in TAXONOMY.items():
        idx[norm(canon)] = canon
        for a in aliases:
            idx.setdefault(norm(a), canon)
    return idx


def canonical(skill: str) -> str | None:
    return alias_index().get(norm(skill))


def category(skill: str) -> str:
    c = canonical(skill)
    return TAXONOMY[c][0] if c else "Other"


def family_of(canon: str) -> set:
    for fam in FAMILIES:
        if canon in fam:
            return fam
    return set()


@lru_cache(maxsize=1)
def _text_patterns():
    pats = []
    for alias, canon in alias_index().items():
        if len(alias) <= 2 and alias not in {"c#", "c++"}:
            continue
        esc = re.escape(alias)
        pats.append((alias, canon, re.compile(rf"(?<![\w+#.]){esc}(?![\w+#])", re.I)))
    return pats


def detect_skills_in_text(text: str, strict: bool = True) -> list:
    """Find taxonomy skills mentioned in free text."""
    found = []
    low = text or ""
    for alias, canon, pat in _text_patterns():
        if strict and alias in _TEXT_UNSAFE and alias != norm(canon):
            continue
        if canon in found:
            continue
        if pat.search(low):
            found.append(canon)
    # case-sensitive short tokens
    for token, canon in (("Go", "Go"), ("R", "R"), ("C", "C")):
        if canon not in found and re.search(rf"(?:^|[\s,(/]){token}(?:[\s,)/]|$)(?!\+|#)", low) and re.search(rf"(?:skills|languages|programming)[^\n]{{0,200}}(?:^|[\s,(/]){token}(?:[\s,)/]|$)", low, re.I):
            found.append(canon)
    return found


def dedupe_skills(skills: list) -> list:
    seen, out = set(), []
    for s in skills or []:
        s = (s or "").strip()
        if not s or len(s) > 60:
            continue
        key = canonical(s) or norm(s)
        if key in seen:
            continue
        seen.add(key)
        out.append(canonical(s) or s)
    return out
