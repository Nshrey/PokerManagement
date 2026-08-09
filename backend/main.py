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


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "https://poker-management-rho.vercel.app"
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

    if game_type not in ["POKER", "TEEN_PATTI"]:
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

    if data.starting_chips <= 0:
        raise HTTPException(
            status_code=400,
            detail="Starting chips must be greater than 0"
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
        status="ACTIVE",
        cashout_chips=None,
        tracking_difference=None
    )

    session.available_bank_chips -= data.starting_chips

    transaction = models.Transaction(
        session_id=session_id,
        player_id=data.player_id,
        transaction_type="BUY_IN",
        chip_amount=data.starting_chips
    )

    db.add(session_player)
    db.add(transaction)

    db.commit()
    db.refresh(session_player)

    return {
        "message": "Player added to session",
        "player_id": player.id,
        "player_name": player.name,
        "starting_chips": data.starting_chips,
        "available_bank_chips": session.available_bank_chips
    }


# =========================================================
# REBUY / RETURN CHIPS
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

    # -----------------------------------------------------
    # REBUY
    # -----------------------------------------------------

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

    # -----------------------------------------------------
    # RETURN CHIPS
    # -----------------------------------------------------

    elif transaction_type == "RETURN_CHIPS":

        session.available_bank_chips += data.chip_amount

        session_player.current_chips = max(
            0,
            session_player.current_chips - data.chip_amount
        )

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
            detail="Session is not active"
        )

    game_type = data.game_type.upper()

    if game_type != session.game_type:
        raise HTTPException(
            status_code=400,
            detail="Hand game type does not match session game type"
        )

    if len(data.results) < 2:
        raise HTTPException(
            status_code=400,
            detail="A hand must contain at least two players"
        )

    player_ids = [
        result.player_id
        for result in data.results
    ]

    if len(player_ids) != len(set(player_ids)):
        raise HTTPException(
            status_code=400,
            detail="A player cannot appear more than once in the same hand"
        )

    total_chip_change = sum(
        result.chip_change
        for result in data.results
    )

    if total_chip_change != 0:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Hand does not balance. "
                f"Difference: {total_chip_change}"
            )
        )

    for result in data.results:

        if result.bet_amount < 0:
            raise HTTPException(
                status_code=400,
                detail="Bet amount cannot be negative"
            )

        if result.payout < 0:
            raise HTTPException(
                status_code=400,
                detail="Payout cannot be negative"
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
                    f"Expected {expected_change}."
                )
            )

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

    last_hand = db.query(models.Hand).filter(
        models.Hand.session_id == session_id
    ).order_by(
        models.Hand.hand_number.desc()
    ).first()

    next_hand_number = (
        1
        if not last_hand
        else last_hand.hand_number + 1
    )

    hand = models.Hand(
        session_id=session_id,
        hand_number=next_hand_number,
        game_type=game_type
    )

    db.add(hand)
    db.flush()

    for result in data.results:

        hand_result = models.HandResult(
            hand_id=hand.id,
            player_id=result.player_id,
            bet_amount=result.bet_amount,
            payout=result.payout,
            chip_change=result.chip_change,
            folded=result.folded
        )

        db.add(hand_result)

    db.commit()
    db.refresh(hand)

    return {
        "message": "Hand recorded successfully",
        "hand_id": hand.id,
        "hand_number": hand.hand_number,
        "game_type": hand.game_type,

        "pot": sum(
            result.bet_amount
            for result in data.results
        ),

        "balance": total_chip_change
    }


# =========================================================
# GET HAND HISTORY
# =========================================================

@app.get("/sessions/{session_id}/hands")
def get_hand_history(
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

    hands = db.query(models.Hand).filter(
        models.Hand.session_id == session_id
    ).order_by(
        models.Hand.hand_number.desc()
    ).all()

    hand_history = []

    for hand in hands:

        results = db.query(models.HandResult).filter(
            models.HandResult.hand_id == hand.id
        ).all()

        result_data = []
        pot = 0

        for result in results:

            player = db.query(models.Player).filter(
                models.Player.id == result.player_id
            ).first()

            pot += result.bet_amount

            result_data.append({
                "player_id": result.player_id,
                "player_name": (
                    player.name
                    if player
                    else "Unknown"
                ),
                "bet_amount": result.bet_amount,
                "payout": result.payout,
                "chip_change": result.chip_change,
                "folded": result.folded
            })

        hand_history.append({
            "hand_id": hand.id,
            "hand_number": hand.hand_number,
            "game_type": hand.game_type,
            "pot": pot,
            "created_at": hand.created_at,
            "results": result_data
        })

    return {
        "session_id": session_id,
        "total_hands": len(hand_history),
        "hands": hand_history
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

    session_player = db.query(models.SessionPlayer).filter(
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

    # =====================================================
    # CALCULATE ESTIMATED STACK BEFORE CASH OUT
    # =====================================================

    transactions = db.query(models.Transaction).filter(
        models.Transaction.session_id == session_id,
        models.Transaction.player_id == data.player_id
    ).all()

    total_buy_in = sum(
        transaction.chip_amount
        for transaction in transactions
        if transaction.transaction_type == "BUY_IN"
    )

    total_rebuy = sum(
        transaction.chip_amount
        for transaction in transactions
        if transaction.transaction_type == "REBUY"
    )

    total_returned = sum(
        transaction.chip_amount
        for transaction in transactions
        if transaction.transaction_type == "RETURN_CHIPS"
    )

    hands = db.query(models.Hand).filter(
        models.Hand.session_id == session_id
    ).all()

    hand_ids = [
        hand.id
        for hand in hands
    ]

    if hand_ids:

        hand_results = db.query(
            models.HandResult
        ).filter(
            models.HandResult.hand_id.in_(hand_ids),
            models.HandResult.player_id == data.player_id
        ).all()

    else:

        hand_results = []

    gameplay_change = sum(
        result.chip_change
        for result in hand_results
    )

    estimated_chips = (
        total_buy_in
        + total_rebuy
        - total_returned
        + gameplay_change
    )

    tracking_difference = (
        data.final_chips
        - estimated_chips
    )

    # =====================================================
    # RETURN PHYSICAL CHIPS TO BANK
    # =====================================================

    session.available_bank_chips += data.final_chips

    # =====================================================
    # STORE CASH OUT RECONCILIATION
    # =====================================================

    session_player.cashout_chips = data.final_chips
    session_player.tracking_difference = tracking_difference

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

        "estimated_chips": estimated_chips,

        "tracking_difference": tracking_difference,

        "status": session_player.status,

        "available_bank_chips": session.available_bank_chips
    }


# =========================================================
# DASHBOARD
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

    all_transactions = db.query(
        models.Transaction
    ).filter(
        models.Transaction.session_id == session_id
    ).order_by(
        models.Transaction.created_at.asc()
    ).all()

    # =====================================================
    # PHYSICAL BANK ACCOUNTING
    # =====================================================

    total_issued = 0
    total_returned_to_bank = 0

    for transaction in all_transactions:

        if transaction.transaction_type in [
            "BUY_IN",
            "REBUY"
        ]:

            total_issued += transaction.chip_amount

        elif transaction.transaction_type in [
            "RETURN_CHIPS",
            "CASH_OUT"
        ]:

            total_returned_to_bank += transaction.chip_amount

    chips_on_table = (
        total_issued
        - total_returned_to_bank
    )

    accounted_chips = (
        session.available_bank_chips
        + chips_on_table
    )

    chip_difference = (
        session.total_bank_chips
        - accounted_chips
    )

    # =====================================================
    # GAMEPLAY / HAND DATA
    # =====================================================

    hands = db.query(models.Hand).filter(
        models.Hand.session_id == session_id
    ).all()

    hand_ids = [
        hand.id
        for hand in hands
    ]

    if hand_ids:

        all_hand_results = db.query(
            models.HandResult
        ).filter(
            models.HandResult.hand_id.in_(hand_ids)
        ).all()

    else:

        all_hand_results = []

    # =====================================================
    # PLAYER DATA
    # =====================================================

    players_data = []

    for session_player in session_players:

        player = db.query(models.Player).filter(
            models.Player.id == session_player.player_id
        ).first()

        player_transactions = [
            transaction
            for transaction in all_transactions
            if transaction.player_id == session_player.player_id
        ]

        total_buy_in = 0
        total_rebuy = 0
        total_returned = 0
        total_cashed_out = 0

        transaction_history = []

        for transaction in player_transactions:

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

        total_received_back = (
            total_returned
            + total_cashed_out
        )

        net = (
            total_received_back
            - total_invested
        )

        # =================================================
        # ESTIMATED GAMEPLAY STACK
        # =================================================

        player_hand_results = [
            result
            for result in all_hand_results
            if result.player_id == session_player.player_id
        ]

        gameplay_change = sum(
            result.chip_change
            for result in player_hand_results
        )

        estimated_chips_before_cashout = (
            total_buy_in
            + total_rebuy
            - total_returned
            + gameplay_change
        )

        estimated_chips = (
            estimated_chips_before_cashout
            if session_player.status == "ACTIVE"
            else 0
        )

        players_data.append({
            "player_id": player.id,
            "name": player.name,
            "status": session_player.status,

            "current_chips": session_player.current_chips,

            "estimated_chips": estimated_chips,
            "gameplay_change": gameplay_change,

            "total_buy_in": total_buy_in,
            "total_rebuy": total_rebuy,
            "total_invested": total_invested,

            "total_returned": total_returned,
            "total_cashed_out": total_cashed_out,
            "total_received_back": total_received_back,

            "cashout_chips": session_player.cashout_chips,

            "tracking_difference":
                session_player.tracking_difference,

            "net": net,

            "transactions": transaction_history
        })

    # =====================================================
    # GAME-LEVEL RECONCILIATION
    # =====================================================

    total_tracking_difference = sum(
        player["tracking_difference"] or 0
        for player in players_data
    )

    total_player_result = sum(
        player["net"]
        for player in players_data
        if player["status"] == "CASHED_OUT"
    )

    all_players_cashed_out = (
        len(players_data) > 0
        and all(
            player["status"] == "CASHED_OUT"
            for player in players_data
        )
    )

    reconciliation_balanced = (
        chip_difference == 0
        and total_tracking_difference == 0
        and (
            not all_players_cashed_out
            or total_player_result == 0
        )
    )

    # =====================================================
    # RESPONSE
    # =====================================================

    return {
        "session": {
            "id": session.id,
            "name": session.name,
            "game_type": session.game_type,
            "status": session.status,
            "created_at": session.created_at
        },

        "bank": {
            "total_chips": session.total_bank_chips,
            "available_chips": session.available_bank_chips,

            "total_issued": total_issued,
            "total_returned": total_returned_to_bank,

            "chips_on_table": chips_on_table,

            "accounted_chips": accounted_chips,

            "difference": chip_difference
        },

        "reconciliation": {
            "physical_difference": chip_difference,

            "tracking_difference":
                total_tracking_difference,

            "player_result_difference":
                total_player_result,

            "all_players_cashed_out":
                all_players_cashed_out,

            "balanced":
                reconciliation_balanced
        },

        "gameplay": {
            "total_hands": len(hands)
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
                "message": "Some players have not cashed out",

                "active_player_ids": [
                    player.player_id
                    for player in active_players
                ]
            }
        )

    transactions = db.query(
        models.Transaction
    ).filter(
        models.Transaction.session_id == session_id
    ).all()

    total_issued = sum(
        transaction.chip_amount
        for transaction in transactions
        if transaction.transaction_type in [
            "BUY_IN",
            "REBUY"
        ]
    )

    total_returned = sum(
        transaction.chip_amount
        for transaction in transactions
        if transaction.transaction_type in [
            "RETURN_CHIPS",
            "CASH_OUT"
        ]
    )

    chips_on_table = (
        total_issued
        - total_returned
    )

    accounted_chips = (
        session.available_bank_chips
        + chips_on_table
    )

    difference = (
        session.total_bank_chips
        - accounted_chips
    )

    if difference != 0 and not data.force:

        raise HTTPException(
            status_code=400,
            detail={
                "message": "Chip inventory does not balance",

                "total_bank_chips":
                    session.total_bank_chips,

                "available_bank_chips":
                    session.available_bank_chips,

                "total_issued":
                    total_issued,

                "total_returned":
                    total_returned,

                "chips_on_table":
                    chips_on_table,

                "difference":
                    difference
            }
        )

    if chips_on_table != 0 and not data.force:

        raise HTTPException(
            status_code=400,
            detail={
                "message":
                    "Some physical chips are still on the table",

                "chips_on_table":
                    chips_on_table
            }
        )

    session.status = "COMPLETED"

    db.commit()

    return {
        "message":
            "Session completed successfully",

        "session_id":
            session.id,

        "status":
            session.status,

        "bank": {
            "total_chips":
                session.total_bank_chips,

            "available_chips":
                session.available_bank_chips,

            "total_issued":
                total_issued,

            "total_returned":
                total_returned,

            "chips_on_table":
                chips_on_table,

            "difference":
                difference
        }
    }
# =========================================================
# GET SETTLEMENT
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

    if not session_players:
        raise HTTPException(
            status_code=400,
            detail="No players found in this session"
        )

    active_players = [
        player
        for player in session_players
        if player.status == "ACTIVE"
    ]

    if active_players:
        raise HTTPException(
            status_code=400,
            detail="All players must cash out before settlement can be calculated"
        )

    settlements = []
    creditors = []
    debtors = []

    for session_player in session_players:
        player = db.query(models.Player).filter(
            models.Player.id == session_player.player_id
        ).first()

        transactions = db.query(models.Transaction).filter(
            models.Transaction.session_id == session_id,
            models.Transaction.player_id == session_player.player_id
        ).all()

        total_invested = sum(
            transaction.chip_amount
            for transaction in transactions
            if transaction.transaction_type in [
                "BUY_IN",
                "REBUY"
            ]
        )

        total_received = sum(
            transaction.chip_amount
            for transaction in transactions
            if transaction.transaction_type in [
                "RETURN_CHIPS",
                "CASH_OUT"
            ]
        )

        net = (
            total_received
            - total_invested
        )

        if net > 0:
            creditors.append({
                "player_id": player.id,
                "name": player.name,
                "amount": net
            })

        elif net < 0:
            debtors.append({
                "player_id": player.id,
                "name": player.name,
                "amount": abs(net)
            })

    total_credit = sum(
        player["amount"]
        for player in creditors
    )

    total_debt = sum(
        player["amount"]
        for player in debtors
    )

    if total_credit != total_debt:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Player results do not balance",
                "total_credit": total_credit,
                "total_debt": total_debt,
                "difference": total_credit - total_debt
            }
        )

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

        settlements.append({
            "from_player_id": debtor["player_id"],
            "from_player_name": debtor["name"],

            "to_player_id": creditor["player_id"],
            "to_player_name": creditor["name"],

            "amount": amount
        })

        creditor["amount"] -= amount
        debtor["amount"] -= amount

        if creditor["amount"] == 0:
            creditor_index += 1

        if debtor["amount"] == 0:
            debtor_index += 1

    return {
        "session_id": session_id,
        "session_name": session.name,
        "status": session.status,
        "settlement_count": len(settlements),
        "settlements": settlements
    }