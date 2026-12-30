from sqlalchemy import Column, Integer, String, ForeignKey
from sqlalchemy.orm import relationship
from app.db.database import Base


class Education(Base):
    """Education entity representing degrees and institutions attended."""

    __tablename__ = "educations"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    degree = Column(String(255), nullable=True)
    institution = Column(String(255), nullable=False)
    field = Column(String(255), nullable=True)
    dates = Column(String(100), nullable=True)

    # Relationships
    user = relationship("User", back_populates="educations")
