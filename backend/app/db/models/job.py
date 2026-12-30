import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from app.db.database import Base


class Job(Base):
    """Job posting entity extracted from webpage."""

    __tablename__ = "jobs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    title = Column(String(255), nullable=True, index=True)
    company = Column(String(255), nullable=True, index=True)
    url = Column(String(1024), nullable=True)
    description = Column(Text, nullable=False)
    requirements_json = Column(Text, nullable=True)
    created_at = Column(
        DateTime, default=datetime.datetime.utcnow, nullable=False
    )

    # Relationships
    user = relationship("User", back_populates="jobs")
    match_scores = relationship(
        "MatchScore", back_populates="job", cascade="all, delete-orphan"
    )
