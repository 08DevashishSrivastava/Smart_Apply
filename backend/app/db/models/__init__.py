"""Database models package — import all models so Alembic can detect them."""
from app.db.models.user import User
from app.db.models.resume import Resume
from app.db.models.skill import Skill
from app.db.models.project import Project
from app.db.models.experience import Experience
from app.db.models.education import Education
from app.db.models.certification import Certification
from app.db.models.link import Link
from app.db.models.job import Job
from app.db.models.match_score import MatchScore
from app.db.models.embedding_cache import EmbeddingCache

__all__ = [
    "User",
    "Resume",
    "Skill",
    "Project",
    "Experience",
    "Education",
    "Certification",
    "Link",
    "Job",
    "MatchScore",
    "EmbeddingCache",
]
