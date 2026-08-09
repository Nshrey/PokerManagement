from sqlalchemy import (
    Column,
    Integer,
    String,
    DateTime,
    ForeignKey,
    Boolean
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from database import Base


class GameSession(Base):
    __tablename__ = "game_sessions"

    id = Column(Integer, primary_key=True, index=True)

    name = Column(String, nullable=False)
    game_type = Column(String, nullable=False)

    status = Column(
        String,
        nullable=False,
        default="ACTIVE"
    )

    total_bank_chips = Column(
        Integer,
        nullable=False,
        default=0
    )

    available_bank_chips = Column(
        Integer,
        nullable=False,
        default=0
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    players = relationship(
        "SessionPlayer",
        back_populates="session",
        cascade="all, delete-orphan"
    )

    transactions = relationship(
        "Transaction",
        back_populates="session",
        cascade="all, delete-orphan"
    )


class Player(Base):
    __tablename__ = "players"

    id = Column(Integer, primary_key=True, index=True)

    name = Column(
        String,
        nullable=False
    )

    sessions = relationship(
        "SessionPlayer",
        back_populates="player"
    )

    transactions = relationship(
        "Transaction",
        back_populates="player"
    )


class SessionPlayer(Base):
    __tablename__ = "session_players"

    id = Column(Integer, primary_key=True, index=True)

    session_id = Column(
        Integer,
        ForeignKey("game_sessions.id"),
        nullable=False
    )

    player_id = Column(
        Integer,
        ForeignKey("players.id"),
        nullable=False
    )

    current_chips = Column(
        Integer,
        nullable=False,
        default=0
    )

    status = Column(
        String,
        nullable=False,
        default="ACTIVE"
    )

    cashout_chips = Column(
        Integer,
        nullable=True
    )

    tracking_difference = Column(
        Integer,
        nullable=True
    )

    session = relationship(
        "GameSession",
        back_populates="players"
    )

    player = relationship(
        "Player",
        back_populates="sessions"
    )

class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, index=True)

    session_id = Column(
        Integer,
        ForeignKey("game_sessions.id"),
        nullable=False
    )

    player_id = Column(
        Integer,
        ForeignKey("players.id"),
        nullable=False
    )

    transaction_type = Column(
        String,
        nullable=False
    )

    chip_amount = Column(
        Integer,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    session = relationship(
        "GameSession",
        back_populates="transactions"
    )

    player = relationship(
        "Player",
        back_populates="transactions"
    )


class Hand(Base):
    __tablename__ = "hands"

    id = Column(Integer, primary_key=True, index=True)

    session_id = Column(
        Integer,
        ForeignKey("game_sessions.id"),
        nullable=False
    )

    hand_number = Column(
        Integer,
        nullable=False
    )

    game_type = Column(
        String(50),
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    results = relationship(
        "HandResult",
        back_populates="hand",
        cascade="all, delete-orphan"
    )


class HandResult(Base):
    __tablename__ = "hand_results"

    id = Column(Integer, primary_key=True, index=True)

    hand_id = Column(
        Integer,
        ForeignKey("hands.id"),
        nullable=False
    )

    player_id = Column(
        Integer,
        ForeignKey("players.id"),
        nullable=False
    )

    bet_amount = Column(
        Integer,
        nullable=False,
        default=0
    )

    payout = Column(
        Integer,
        nullable=False,
        default=0
    )

    chip_change = Column(
        Integer,
        nullable=False
    )

    folded = Column(
        Boolean,
        nullable=False,
        default=False
    )

    hand = relationship(
        "Hand",
        back_populates="results"
    )

    player = relationship("Player")