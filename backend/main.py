from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

import models
import schemas

from database import get_db


app = FastAPI(
    title="Poker Chip Management API",
    version="1.0"
)


# =========================================================
# CORS
# =========================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://https://poker-management-rho.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =========================================================
# ROOT
# =========================================================

@app.get("/")
def root():
    return {
        "message": "Poker Chip Management API is running"
    }


# =========================================================
# PLAYERS
# =========================================================

@app.post("/players")
def create_player(
    player: schemas.PlayerCreate,
    db: Session = Depends(get_db)
):
    new_player = models.Player(
        name=player.name
    )

    db.add(new_player)
    db.commit()
    db.refresh(new_player)

    return new_player


@app.get("/players")
def get_players(
    db: Session = Depends(get_db)
):
    return db.query(models.Player).all()


# =========================================================
# GAME SESSIONS
# =========================================================

@app.post("/sessions")
def create_session(
    session: schemas.GameSessionCreate,
    db: Session = Depends(get_db)
):
    game_type = session.game_type.upper()

    if game_type not in [
        "POKER",
        "TEEN_PATTI"
    ]:
        raise HTTPException(
            status_code=400,
            detail="Game type must be POKER or TEEN_PATTI"
        )

    if session.total_bank_chips <= 0:
        raise HTTPException(
            status_code=400,
            detail="Total bank chips must be greater than 0"
        )

    new_session = models.GameSession(
        name=session.name,
        game_type=game_type,
        status="ACTIVE",
        total_bank_chips=session.total_bank_chips,
        available_bank_chips=session.total_bank_chips
    )

    db.add(new_session)
    db.commit()
    db.refresh(new_session)

    return new_session


@app.get("/sessions")
def get_sessions(
    db: Session = Depends(get_db)
):
    return db.query(models.GameSession).all()


# =========================================================
# ADD PLAYER TO SESSION
# =========================================================

@app.post("/sessions/{session_id}/players")
def add_player_to_session(
    session_id: int,
    data: schemas.AddPlayerToSession,
    db: Session = Depends(get_db)
):
    session = db.query(models.GameSession).filter(
        models.GameSession.id == session_id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    if session.status != "ACTIVE":
        raise HTTPException(
            status_code=400,
            detail="Session is not active"
        )

    player = db.query(models.Player).filter(
        models.Player.id == data.player_id
    ).first()

    if not player:
        raise HTTPException(
            status_code=404,
            detail="Player not found"
        )

    existing = db.query(models.SessionPlayer).filter(
        models.SessionPlayer.session_id == session_id,
        models.SessionPlayer.player_id == data.player_id
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Player already added to session"
        )

    if data.starting_chips < 0:
        raise HTTPException(
            status_code=400,
            detail="Starting chips cannot be negative"
        )

    if data.starting_chips > session.available_bank_chips:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Insufficient chips in bank. "
                f"Available: {session.available_bank_chips}"
            )
        )

    session_player = models.SessionPlayer(
        session_id=session_id,
        player_id=data.player_id,
        current_chips=data.starting_chips,
        status="ACTIVE"
    )

    session.available_bank_chips -= data.starting_chips

    db.add(session_player)

    if data.starting_chips > 0:
        transaction = models.Transaction(
            session_id=session_id,
            player_id=data.player_id,
            transaction_type="BUY_IN",
            chip_amount=data.starting_chips
        )

        db.add(transaction)

    db.commit()
    db.refresh(session_player)

    return {
        "message": "Player added to session",
        "player_id": player.id,
        "player_name": player.name,
        "starting_chips": session_player.current_chips,
        "available_bank_chips": session.available_bank_chips
    }


# =========================================================
# BANK / PLAYER TRANSACTIONS
# =========================================================

@app.post("/sessions/{session_id}/transactions")
def create_transaction(
    session_id: int,
    data: schemas.TransactionCreate,
    db: Session = Depends(get_db)
):
    session = db.query(models.GameSession).filter(
        models.GameSession.id == session_id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    if session.status != "ACTIVE":
        raise HTTPException(
            status_code=400,
            detail="Session is not active"
        )

    session_player = db.query(models.SessionPlayer).filter(
        models.SessionPlayer.session_id == session_id,
        models.SessionPlayer.player_id == data.player_id
    ).first()

    if not session_player:
        raise HTTPException(
            status_code=404,
            detail="Player is not part of this session"
        )

    if session_player.status != "ACTIVE":
        raise HTTPException(
            status_code=400,
            detail="Player is not active in this session"
        )

    transaction_type = data.transaction_type.upper()

    allowed_types = [
        "REBUY",
        "RETURN_CHIPS"
    ]

    if transaction_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail=f"Transaction type must be one of: {allowed_types}"
        )

    if data.chip_amount <= 0:
        raise HTTPException(
            status_code=400,
            detail="chip_amount must be greater than 0"
        )

    if transaction_type == "REBUY":
        if data.chip_amount > session.available_bank_chips:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Insufficient chips in bank. "
                    f"Available: {session.available_bank_chips}"
                )
            )

        session.available_bank_chips -= data.chip_amount
        session_player.current_chips += data.chip_amount

    elif transaction_type == "RETURN_CHIPS":
        if data.chip_amount > session_player.current_chips:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Player does not have enough chips. "
                    f"Current chips: {session_player.current_chips}"
                )
            )

        session_player.current_chips -= data.chip_amount
        session.available_bank_chips += data.chip_amount

    transaction = models.Transaction(
        session_id=session_id,
        player_id=data.player_id,
        transaction_type=transaction_type,
        chip_amount=data.chip_amount
    )

    db.add(transaction)
    db.commit()
    db.refresh(transaction)

    return {
        "message": "Transaction completed successfully",
        "transaction_id": transaction.id,
        "transaction_type": transaction.transaction_type,
        "chip_amount": transaction.chip_amount,
        "player_current_chips": session_player.current_chips,
        "available_bank_chips": session.available_bank_chips
    }


# =========================================================
# RECORD HAND
# =========================================================

@app.post("/sessions/{session_id}/hands")
def record_hand(
    session_id: int,
    data: schemas.HandCreate,
    db: Session = Depends(get_db)
):
    session = db.query(models.GameSession).filter(
        models.GameSession.id == session_id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    if session.status != "ACTIVE":
        raise HTTPException(
            status_code=400,
            detail="Cannot record a hand for an inactive session"
        )

    if not data.results:
        raise HTTPException(
            status_code=400,
            detail="At least one hand result is required"
        )

    player_ids = [
        result.player_id
        for result in data.results
    ]

    if len(player_ids) != len(set(player_ids)):
        raise HTTPException(
            status_code=400,
            detail="A player cannot appear more than once in a hand"
        )

    # -----------------------------------------------------
    # BET / PAYOUT / FOLD VALIDATION
    # -----------------------------------------------------

    for result in data.results:

        if result.bet_amount < 0:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Bet amount cannot be negative "
                    f"for player {result.player_id}"
                )
            )

        if result.payout < 0:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Payout cannot be negative "
                    f"for player {result.player_id}"
                )
            )

        if result.folded and result.payout > 0:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Player {result.player_id} is folded "
                    f"and cannot receive a payout"
                )
            )

        expected_change = (
            result.payout
            - result.bet_amount
        )

        if result.chip_change != expected_change:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Invalid chip change for player "
                    f"{result.player_id}. "
                    f"Expected {expected_change}, "
                    f"received {result.chip_change}"
                )
            )

    # -----------------------------------------------------
    # POT VALIDATION
    # -----------------------------------------------------

    total_bets = sum(
        result.bet_amount
        for result in data.results
    )

    total_payouts = sum(
        result.payout
        for result in data.results
    )

    if total_bets <= 0:
        raise HTTPException(
            status_code=400,
            detail="Pot must be greater than 0"
        )

    if total_bets != total_payouts:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Pot does not balance. "
                f"Total bets: {total_bets}, "
                f"total payouts: {total_payouts}"
            )
        )

    total_change = sum(
        result.chip_change
        for result in data.results
    )

    if total_change != 0:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Hand does not balance. "
                f"Chip difference: {total_change}"
            )
        )

    # At least one non-folded player must exist.
    non_folded_players = [
        result
        for result in data.results
        if not result.folded
    ]

    if not non_folded_players:
        raise HTTPException(
            status_code=400,
            detail="At least one player must remain in the hand"
        )

    # -----------------------------------------------------
    # PLAYER / BALANCE VALIDATION
    # -----------------------------------------------------

    session_players = {}

    for result in data.results:

        session_player = db.query(
            models.SessionPlayer
        ).filter(
            models.SessionPlayer.session_id == session_id,
            models.SessionPlayer.player_id == result.player_id
        ).first()

        if not session_player:
            raise HTTPException(
                status_code=404,
                detail=(
                    f"Player {result.player_id} "
                    f"is not part of this session"
                )
            )

        if session_player.status != "ACTIVE":
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Player {result.player_id} "
                    f"is not active"
                )
            )

        if result.bet_amount > session_player.current_chips:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Player {result.player_id} only has "
                    f"{session_player.current_chips} chips "
                    f"but attempted to bet "
                    f"{result.bet_amount}"
                )
            )

        new_balance = (
            session_player.current_chips
            + result.chip_change
        )

        if new_balance < 0:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Player {result.player_id} would end "
                    f"with a negative chip balance"
                )
            )

        session_players[
            result.player_id
        ] = session_player

    # -----------------------------------------------------
    # NEXT HAND NUMBER
    # -----------------------------------------------------

    last_hand = (
        db.query(models.Hand)
        .filter(
            models.Hand.session_id == session_id
        )
        .order_by(
            models.Hand.hand_number.desc()
        )
        .first()
    )

    next_hand_number = (
        last_hand.hand_number + 1
        if last_hand
        else 1
    )

    # -----------------------------------------------------
    # CREATE HAND
    # -----------------------------------------------------

    hand = models.Hand(
        session_id=session_id,
        hand_number=next_hand_number,
        game_type=data.game_type.upper()
    )

    db.add(hand)
    db.flush()

    # -----------------------------------------------------
    # SAVE RESULTS + UPDATE STACKS
    # -----------------------------------------------------

    for result in data.results:

        session_player = session_players[
            result.player_id
        ]

        session_player.current_chips += (
            result.chip_change
        )

        hand_result = models.HandResult(
            hand_id=hand.id,
            player_id=result.player_id,
            bet_amount=result.bet_amount,
            payout=result.payout,
            chip_change=result.chip_change,
            folded=result.folded
        )

        db.add(hand_result)

    try:
        db.commit()
        db.refresh(hand)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Hand recorded successfully",

        "hand": {
            "id": hand.id,
            "hand_number": hand.hand_number,
            "game_type": hand.game_type,
            "pot": total_bets
        },

        "results": [
            {
                "player_id": result.player_id,
                "bet_amount": result.bet_amount,
                "payout": result.payout,
                "chip_change": result.chip_change,
                "folded": result.folded,
                "current_chips":
                    session_players[
                        result.player_id
                    ].current_chips
            }
            for result in data.results
        ]
    }


# =========================================================
# CASH OUT
# =========================================================

@app.post("/sessions/{session_id}/cashout")
def cash_out_player(
    session_id: int,
    data: schemas.CashOutRequest,
    db: Session = Depends(get_db)
):
    session = db.query(models.GameSession).filter(
        models.GameSession.id == session_id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    if session.status != "ACTIVE":
        raise HTTPException(
            status_code=400,
            detail="Session is not active"
        )

    session_player = db.query(
        models.SessionPlayer
    ).filter(
        models.SessionPlayer.session_id == session_id,
        models.SessionPlayer.player_id == data.player_id
    ).first()

    if not session_player:
        raise HTTPException(
            status_code=404,
            detail="Player is not part of this session"
        )

    if session_player.status == "CASHED_OUT":
        raise HTTPException(
            status_code=400,
            detail="Player has already cashed out"
        )

    if data.final_chips < 0:
        raise HTTPException(
            status_code=400,
            detail="Final chips cannot be negative"
        )

    session.available_bank_chips += data.final_chips

    session_player.current_chips = 0
    session_player.status = "CASHED_OUT"

    transaction = models.Transaction(
        session_id=session_id,
        player_id=data.player_id,
        transaction_type="CASH_OUT",
        chip_amount=data.final_chips
    )

    db.add(transaction)
    db.commit()
    db.refresh(transaction)

    return {
        "message": "Player cashed out successfully",
        "player_id": data.player_id,
        "chips_returned": data.final_chips,
        "player_current_chips": 0,
        "status": session_player.status,
        "available_bank_chips":
            session.available_bank_chips
    }


# =========================================================
# SESSION DASHBOARD
# =========================================================

@app.get("/sessions/{session_id}/dashboard")
def get_session_dashboard(
    session_id: int,
    db: Session = Depends(get_db)
):
    session = db.query(models.GameSession).filter(
        models.GameSession.id == session_id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    session_players = db.query(
        models.SessionPlayer
    ).filter(
        models.SessionPlayer.session_id == session_id
    ).all()

    players_data = []
    player_chip_total = 0

    for session_player in session_players:

        player = db.query(models.Player).filter(
            models.Player.id ==
            session_player.player_id
        ).first()

        transactions = db.query(
            models.Transaction
        ).filter(
            models.Transaction.session_id == session_id,
            models.Transaction.player_id ==
            session_player.player_id
        ).order_by(
            models.Transaction.created_at.asc()
        ).all()

        total_buy_in = 0
        total_rebuy = 0
        total_returned = 0
        total_cashed_out = 0

        transaction_history = []

        for transaction in transactions:

            if transaction.transaction_type == "BUY_IN":
                total_buy_in += transaction.chip_amount

            elif transaction.transaction_type == "REBUY":
                total_rebuy += transaction.chip_amount

            elif transaction.transaction_type == "RETURN_CHIPS":
                total_returned += transaction.chip_amount

            elif transaction.transaction_type == "CASH_OUT":
                total_cashed_out += transaction.chip_amount

            transaction_history.append({
                "id": transaction.id,
                "type": transaction.transaction_type,
                "chip_amount": transaction.chip_amount,
                "created_at": transaction.created_at
            })

        total_invested = (
            total_buy_in
            + total_rebuy
        )

        total_received = (
            total_returned
            + total_cashed_out
        )

        live_net_position = (
            session_player.current_chips
            + total_returned
            - total_invested
        )

        final_net_result = (
            total_received
            - total_invested
        )

        player_chip_total += (
            session_player.current_chips
        )

        players_data.append({
            "player_id": player.id,
            "name": player.name,
            "status": session_player.status,
            "current_chips": session_player.current_chips,
            "total_buy_in": total_buy_in,
            "total_rebuy": total_rebuy,
            "total_invested": total_invested,
            "total_returned": total_returned,
            "total_cashed_out": total_cashed_out,
            "total_received": total_received,
            "live_net_position": live_net_position,
            "net_result": final_net_result,
            "transactions": transaction_history
        })

    accounted_chips = (
        session.available_bank_chips
        + player_chip_total
    )

    chip_difference = (
        session.total_bank_chips
        - accounted_chips
    )

    return {
        "session": {
            "id": session.id,
            "name": session.name,
            "game_type": session.game_type,
            "status": session.status,
            "created_at": session.created_at
        },

        "bank": {
            "total_chips":
                session.total_bank_chips,

            "available_chips":
                session.available_bank_chips,

            "chips_with_players":
                player_chip_total,

            "accounted_chips":
                accounted_chips,

            "difference":
                chip_difference
        },

        "players": players_data
    }


# =========================================================
# END SESSION
# =========================================================

@app.post("/sessions/{session_id}/end")
def end_session(
    session_id: int,
    data: schemas.EndSessionRequest,
    db: Session = Depends(get_db)
):
    session = db.query(models.GameSession).filter(
        models.GameSession.id == session_id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    if session.status == "COMPLETED":
        raise HTTPException(
            status_code=400,
            detail="Session is already completed"
        )

    active_players = db.query(
        models.SessionPlayer
    ).filter(
        models.SessionPlayer.session_id == session_id,
        models.SessionPlayer.status == "ACTIVE"
    ).all()

    if active_players and not data.force:
        raise HTTPException(
            status_code=400,
            detail={
                "message":
                    "Some players have not cashed out",

                "active_player_ids": [
                    player.player_id
                    for player in active_players
                ]
            }
        )

    session_players = db.query(
        models.SessionPlayer
    ).filter(
        models.SessionPlayer.session_id == session_id
    ).all()

    chips_with_players = sum(
        player.current_chips
        for player in session_players
    )

    accounted_chips = (
        session.available_bank_chips
        + chips_with_players
    )

    difference = (
        session.total_bank_chips
        - accounted_chips
    )

    if difference != 0 and not data.force:
        raise HTTPException(
            status_code=400,
            detail={
                "message":
                    "Chip inventory does not balance",

                "total_bank_chips":
                    session.total_bank_chips,

                "available_bank_chips":
                    session.available_bank_chips,

                "chips_with_players":
                    chips_with_players,

                "difference":
                    difference
            }
        )

    session.status = "COMPLETED"
    db.commit()

    return {
        "message": "Session completed successfully",
        "session_id": session.id,
        "status": session.status,

        "bank": {
            "total_chips":
                session.total_bank_chips,

            "available_chips":
                session.available_bank_chips,

            "chips_with_players":
                chips_with_players,

            "difference":
                difference
        }
    }
# =========================================================
# HAND HISTORY
# =========================================================

@app.get("/sessions/{session_id}/hands")
def get_hand_history(
    session_id: int,
    db: Session = Depends(get_db)
):
    # -----------------------------------------------------
    # CHECK SESSION
    # -----------------------------------------------------

    session = db.query(models.GameSession).filter(
        models.GameSession.id == session_id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    # -----------------------------------------------------
    # GET HANDS
    # Newest hand first
    # -----------------------------------------------------

    hands = (
        db.query(models.Hand)
        .filter(
            models.Hand.session_id == session_id
        )
        .order_by(
            models.Hand.hand_number.desc()
        )
        .all()
    )

    history = []

    # -----------------------------------------------------
    # BUILD HISTORY
    # -----------------------------------------------------

    for hand in hands:

        results = (
            db.query(models.HandResult)
            .filter(
                models.HandResult.hand_id == hand.id
            )
            .all()
        )

        hand_results = []

        total_pot = 0

        for result in results:

            player = db.query(models.Player).filter(
                models.Player.id == result.player_id
            ).first()

            total_pot += result.bet_amount

            hand_results.append({
                "player_id": result.player_id,

                "name": (
                    player.name
                    if player
                    else f"Player {result.player_id}"
                ),

                "bet_amount":
                    result.bet_amount,

                "payout":
                    result.payout,

                "chip_change":
                    result.chip_change,

                "folded":
                    result.folded,

                "winner":
                    result.payout > 0
            })

        history.append({
            "id":
                hand.id,

            "hand_number":
                hand.hand_number,

            "game_type":
                hand.game_type,

            "pot":
                total_pot,

            "created_at":
                hand.created_at,

            "results":
                hand_results
        })

    return history
# =========================================================
# SETTLEMENT
# =========================================================

@app.get("/sessions/{session_id}/settlement")
def get_settlement(
    session_id: int,
    db: Session = Depends(get_db)
):
    session = db.query(models.GameSession).filter(
        models.GameSession.id == session_id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    session_players = db.query(
        models.SessionPlayer
    ).filter(
        models.SessionPlayer.session_id == session_id
    ).all()

    standings = []

    for session_player in session_players:
        player = db.query(models.Player).filter(
            models.Player.id == session_player.player_id
        ).first()

        transactions = db.query(
            models.Transaction
        ).filter(
            models.Transaction.session_id == session_id,
            models.Transaction.player_id == session_player.player_id
        ).all()

        total_buy_in = 0
        total_rebuy = 0
        total_returned = 0
        total_cashed_out = 0

        for transaction in transactions:
            if transaction.transaction_type == "BUY_IN":
                total_buy_in += transaction.chip_amount

            elif transaction.transaction_type == "REBUY":
                total_rebuy += transaction.chip_amount

            elif transaction.transaction_type == "RETURN_CHIPS":
                total_returned += transaction.chip_amount

            elif transaction.transaction_type == "CASH_OUT":
                total_cashed_out += transaction.chip_amount

        total_invested = (
            total_buy_in
            + total_rebuy
        )

        total_received = (
            total_returned
            + total_cashed_out
        )

        net_result = (
            total_received
            - total_invested
        )

        standings.append({
            "player_id": player.id,
            "name": player.name,
            "total_invested": total_invested,
            "total_received": total_received,
            "net_result": net_result
        })

    # -----------------------------------------------------
    # VERIFY FINAL RESULTS BALANCE
    # -----------------------------------------------------

    total_net = sum(
        player["net_result"]
        for player in standings
    )

    if total_net != 0:
        return {
            "balanced": False,
            "difference": total_net,
            "standings": sorted(
                standings,
                key=lambda player: player["net_result"],
                reverse=True
            ),
            "payments": []
        }

    # -----------------------------------------------------
    # SPLIT WINNERS / LOSERS
    # -----------------------------------------------------

    creditors = [
        {
            "player_id": player["player_id"],
            "name": player["name"],
            "amount": player["net_result"]
        }
        for player in standings
        if player["net_result"] > 0
    ]

    debtors = [
        {
            "player_id": player["player_id"],
            "name": player["name"],
            "amount": abs(player["net_result"])
        }
        for player in standings
        if player["net_result"] < 0
    ]

    payments = []

    creditor_index = 0
    debtor_index = 0

    while (
        creditor_index < len(creditors)
        and debtor_index < len(debtors)
    ):
        creditor = creditors[creditor_index]
        debtor = debtors[debtor_index]

        amount = min(
            creditor["amount"],
            debtor["amount"]
        )

        if amount > 0:
            payments.append({
                "from_player_id":
                    debtor["player_id"],

                "from_player":
                    debtor["name"],

                "to_player_id":
                    creditor["player_id"],

                "to_player":
                    creditor["name"],

                "amount":
                    amount
            })

        creditor["amount"] -= amount
        debtor["amount"] -= amount

        if creditor["amount"] == 0:
            creditor_index += 1

        if debtor["amount"] == 0:
            debtor_index += 1

    return {
        "balanced": True,
        "difference": 0,

        "standings": sorted(
            standings,
            key=lambda player: player["net_result"],
            reverse=True
        ),

        "payments": payments
    }