import datetime
from sqlalchemy import Column, Integer, String, DateTime
from sqlalchemy.orm import relationship
from app.db.database import Base


class User(Base):
    """User entity representing a candidate or account."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(255), nullable=True)
    email = Column(String(255), nullable=True, index=True)
    phone = Column(String(50), nullable=True)
    location = Column(String(255), nullable=True)
    created_at = Column(
        DateTime, default=datetime.datetime.utcnow, nullable=False
    )

    # Relationships
    resumes = relationship(
        "Resume", back_populates="user", cascade="all, delete-orphan"
    )
    skills = relationship(
        "Skill", back_populates="user", cascade="all, delete-orphan"
    )
    projects = relationship(
        "Project", back_populates="user", cascade="all, delete-orphan"
    )
    experiences = relationship(
        "Experience", back_populates="user", cascade="all, delete-orphan"
    )
    educations = relationship(
        "Education", back_populates="user", cascade="all, delete-orphan"
    )
    certifications = relationship(
        "Certification", back_populates="user", cascade="all, delete-orphan"
    )
    links = relationship(
        "Link", back_populates="user", cascade="all, delete-orphan"
    )
    jobs = relationship(
        "Job", back_populates="user", cascade="all, delete-orphan"
    )
    match_scores = relationship(
        "MatchScore", back_populates="user", cascade="all, delete-orphan"
    )
