import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from app.db.database import Base


class Resume(Base):
    """Resume entity representing an uploaded and processed CV file."""

    __tablename__ = "resumes"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    file_name = Column(String(255), nullable=False)
    file_type = Column(String(50), nullable=True)
    file_size_bytes = Column(Integer, nullable=True)
    raw_text = Column(Text, nullable=True)
    parsed_text = Column(Text, nullable=True)
    version = Column(Integer, default=1, nullable=False)
    created_at = Column(
        DateTime, default=datetime.datetime.utcnow, nullable=False
    )

    # Relationships
    user = relationship("User", back_populates="resumes")
