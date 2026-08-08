from pydantic import BaseModel


class GameSessionCreate(BaseModel):
    name: str
    game_type: str
    total_bank_chips: int


class PlayerCreate(BaseModel):
    name: str


class AddPlayerToSession(BaseModel):
    player_id: int
    starting_chips: int = 0


class TransactionCreate(BaseModel):
    player_id: int
    transaction_type: str
    chip_amount: int


class CashOutRequest(BaseModel):
    player_id: int
    final_chips: int


class EndSessionRequest(BaseModel):
    force: bool = False


class HandPlayerResult(BaseModel):
    player_id: int
    bet_amount: int
    payout: int
    chip_change: int
    folded: bool = False


class HandCreate(BaseModel):
    game_type: str
    results: list[HandPlayerResult]