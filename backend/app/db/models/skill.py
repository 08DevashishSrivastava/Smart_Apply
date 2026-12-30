from sqlalchemy import Column, Integer, String, ForeignKey
from sqlalchemy.orm import relationship
from app.db.database import Base


class Skill(Base):
    """Skill entity extracted from resume or user profile."""

    __tablename__ = "skills"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    skill_name = Column(String(150), nullable=False, index=True)
    proficiency = Column(String(50), nullable=True)
    source = Column(String(50), default="resume_parser", nullable=True)

    # Relationships
    user = relationship("User", back_populates="skills")
