import datetime
from sqlalchemy import Column, Integer, Float, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from app.db.database import Base


class MatchScore(Base):
    """Stores candidate-to-job matching scores and eligibility analysis."""

    __tablename__ = "match_scores"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    job_id = Column(Integer, ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    # Category and overall scores (0 - 100)
    skill_score = Column(Float, nullable=False, default=0.0)
    experience_score = Column(Float, nullable=False, default=0.0)
    education_score = Column(Float, nullable=False, default=0.0)
    project_score = Column(Float, nullable=False, default=0.0)
    keyword_score = Column(Float, nullable=False, default=0.0)
    overall_score = Column(Float, nullable=False, default=0.0)

    # Eligibility classification (LIKELY_ELIGIBLE, NEEDS_REVIEW, LOW_MATCH)
    eligibility_status = Column(String(50), nullable=False, default="NEEDS_REVIEW")

    # Serialized structured results (matched skills, missing skills, explanations, projects)
    details_json = Column(Text, nullable=True)

    created_at = Column(
        DateTime, default=datetime.datetime.utcnow, nullable=False
    )

    # Relationships
    job = relationship("Job", back_populates="match_scores")
    user = relationship("User", back_populates="match_scores")
