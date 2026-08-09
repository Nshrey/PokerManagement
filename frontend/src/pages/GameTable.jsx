import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "../App.css";

import EndGame from "../components/EndGame";
import RecordHand from "../components/RecordHand";
import HandHistory from "../components/HandHistory";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function GameTable() {
  const { sessionId } = useParams();
  const navigate = useNavigate();

  const [dashboard, setDashboard] = useState(null);
  const [allPlayers, setAllPlayers] = useState([]);

  const [selectedPlayerId, setSelectedPlayerId] = useState("");
  const [startingChips, setStartingChips] = useState(1000);

  const [newPlayerName, setNewPlayerName] = useState("");
  const [newPlayerChips, setNewPlayerChips] = useState(1000);

  const [actionAmounts, setActionAmounts] = useState({});

  const [error, setError] = useState("");
  const [addingPlayer, setAddingPlayer] = useState(false);
  const [creatingPlayer, setCreatingPlayer] = useState(false);
  const [processingPlayerId, setProcessingPlayerId] = useState(null);

  const [cashOutPlayerData, setCashOutPlayerData] = useState(null);
  const [cashOutAmount, setCashOutAmount] = useState("");

  const [handRefreshKey, setHandRefreshKey] = useState(0);

  const [settlement, setSettlement] = useState(null);
  const [settlementError, setSettlementError] = useState("");

  // =====================================================
  // LOAD DASHBOARD
  // =====================================================

  const loadDashboard = async () => {
    try {
      setError("");

      const response = await fetch(
        `${API_URL}/sessions/${sessionId}/dashboard`,
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string" ? data.detail : "Could not load game",
        );
      }

      setDashboard(data);

      const allPlayersCashedOut =
        data.reconciliation?.all_players_cashed_out === true;

      if (allPlayersCashedOut) {
        await loadSettlement();
      } else {
        setSettlement(null);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  // =====================================================
  // LOAD SETTLEMENT
  // =====================================================

  const loadSettlement = async () => {
    try {
      setSettlementError("");

      const response = await fetch(
        `${API_URL}/sessions/${sessionId}/settlement`,
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : data.detail?.message || "Could not calculate settlement",
        );
      }

      setSettlement(data);
    } catch (err) {
      setSettlementError(err.message);
      setSettlement(null);
    }
  };

  // =====================================================
  // LOAD ALL PLAYERS
  // =====================================================

  const loadPlayers = async () => {
    try {
      const response = await fetch(`${API_URL}/players`);

      if (!response.ok) {
        throw new Error("Could not load players");
      }

      const data = await response.json();

      setAllPlayers(data);
    } catch (err) {
      setError(err.message);
    }
  };

  // =====================================================
  // INITIAL LOAD
  // =====================================================

  useEffect(() => {
    loadDashboard();
    loadPlayers();
  }, [sessionId]);

  // =====================================================
  // ADD EXISTING PLAYER
  // =====================================================

  const addExistingPlayer = async (event) => {
    event.preventDefault();

    setError("");

    if (!selectedPlayerId) {
      setError("Select a player.");
      return;
    }

    if (Number(startingChips) <= 0) {
      setError("Starting chips must be greater than 0.");
      return;
    }

    setAddingPlayer(true);

    try {
      const response = await fetch(`${API_URL}/sessions/${sessionId}/players`, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          player_id: Number(selectedPlayerId),
          starting_chips: Number(startingChips),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Could not add player",
        );
      }

      setSelectedPlayerId("");
      setStartingChips(1000);

      await loadDashboard();
      await loadPlayers();
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingPlayer(false);
    }
  };

  // =====================================================
  // CREATE + ADD NEW PLAYER
  // =====================================================

  const createAndAddPlayer = async (event) => {
    event.preventDefault();

    setError("");

    if (!newPlayerName.trim()) {
      setError("Enter a player name.");
      return;
    }

    if (Number(newPlayerChips) <= 0) {
      setError("Starting chips must be greater than 0.");
      return;
    }

    setCreatingPlayer(true);

    try {
      const createResponse = await fetch(`${API_URL}/players`, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          name: newPlayerName.trim(),
        }),
      });

      const createdPlayer = await createResponse.json();

      if (!createResponse.ok) {
        throw new Error(
          typeof createdPlayer.detail === "string"
            ? createdPlayer.detail
            : "Could not create player",
        );
      }

      const addResponse = await fetch(
        `${API_URL}/sessions/${sessionId}/players`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            player_id: createdPlayer.id,
            starting_chips: Number(newPlayerChips),
          }),
        },
      );

      const addData = await addResponse.json();

      if (!addResponse.ok) {
        throw new Error(
          typeof addData.detail === "string"
            ? addData.detail
            : "Could not add new player to session",
        );
      }

      setNewPlayerName("");
      setNewPlayerChips(1000);

      await loadDashboard();
      await loadPlayers();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingPlayer(false);
    }
  };

  // =====================================================
  // ACTION AMOUNT
  // =====================================================

  const getActionAmount = (playerId) => {
    return Number(actionAmounts[playerId] || 0);
  };

  const updateActionAmount = (playerId, value) => {
    setActionAmounts((current) => ({
      ...current,
      [playerId]: value,
    }));
  };

  // =====================================================
  // REBUY / RETURN
  // =====================================================

  const playerTransaction = async (playerId, transactionType) => {
    setError("");

    const amount = getActionAmount(playerId);

    if (amount <= 0) {
      setError("Enter a chip amount greater than 0.");
      return;
    }

    setProcessingPlayerId(playerId);

    try {
      const response = await fetch(
        `${API_URL}/sessions/${sessionId}/transactions`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            player_id: playerId,
            transaction_type: transactionType,
            chip_amount: amount,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string" ? data.detail : "Transaction failed",
        );
      }

      updateActionAmount(playerId, "");

      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setProcessingPlayerId(null);
    }
  };

  // =====================================================
  // CASH OUT
  // =====================================================

  const openCashOut = (player) => {
    setError("");
    setCashOutPlayerData(player);
    setCashOutAmount("");
  };

  const closeCashOut = () => {
    setCashOutPlayerData(null);
    setCashOutAmount("");
  };

  const confirmCashOut = async () => {
    if (!cashOutPlayerData) {
      return;
    }

    if (cashOutAmount === "") {
      setError(
        "Enter the physical chips being returned. Enter 0 if the player busted.",
      );
      return;
    }

    const amount = Number(cashOutAmount);

    if (Number.isNaN(amount) || amount < 0) {
      setError("Cash-out chips must be zero or greater.");
      return;
    }

    setProcessingPlayerId(cashOutPlayerData.player_id);

    try {
      const response = await fetch(`${API_URL}/sessions/${sessionId}/cashout`, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          player_id: cashOutPlayerData.player_id,
          final_chips: amount,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string" ? data.detail : "Cash out failed",
        );
      }

      closeCashOut();

      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setProcessingPlayerId(null);
    }
  };

  // =====================================================
  // HAND RECORDED
  // =====================================================

  const handleHandRecorded = async () => {
    await loadDashboard();

    setHandRefreshKey((current) => current + 1);
  };

  // =====================================================
  // LOADING
  // =====================================================

  if (!dashboard) {
    return (
      <div className="app">
        <main className="container">
          {error ? <div className="error">{error}</div> : <p>Loading...</p>}
        </main>
      </div>
    );
  }

  const { session, bank, players, reconciliation } = dashboard;

  const sessionIsActive = session.status === "ACTIVE";

  const playersAlreadyInSession = new Set(
    players.map((player) => player.player_id),
  );

  const availablePlayers = allPlayers.filter(
    (player) => !playersAlreadyInSession.has(player.id),
  );

  return (
    <div className="app">
      <header className="header">
        <div>
          <button className="back-button" onClick={() => navigate("/")}>
            ←
          </button>

          <div>
            <h1>{session.name}</h1>

            <p>
              {session.game_type.replace("_", " ")} • {session.status}
            </p>
          </div>
        </div>
      </header>

      <main className="container">
        {error && <div className="error table-error">{error}</div>}

        {/* =================================================
            BANK SUMMARY
            ================================================= */}

        <section className="bank-grid">
          <div className="stat-card">
            <span>Total Chips</span>
            <strong>{bank.total_chips}</strong>
          </div>

          <div className="stat-card">
            <span>Bank Available</span>
            <strong>{bank.available_chips}</strong>
          </div>

          <div className="stat-card">
            <span>Total Issued</span>
            <strong>{bank.total_issued}</strong>
          </div>

          <div className="stat-card">
            <span>On Table</span>
            <strong>{bank.chips_on_table}</strong>
          </div>

          <div className="stat-card">
            <span>Difference</span>
            <strong>{bank.difference}</strong>
          </div>
        </section>

        {/* =================================================
            GAME RECONCILIATION
            ================================================= */}

        <section className="card">
          <h2>Game Reconciliation</h2>

          <div className="bank-grid">
            <div className="stat-card">
              <span>Physical</span>

              <strong
                className={
                  reconciliation.physical_difference === 0
                    ? "net-profit"
                    : "net-loss"
                }
              >
                {reconciliation.physical_difference}
              </strong>
            </div>

            <div className="stat-card">
              <span>Tracking</span>

              <strong
                className={
                  reconciliation.tracking_difference === 0
                    ? "net-profit"
                    : "net-loss"
                }
              >
                {reconciliation.tracking_difference}
              </strong>
            </div>

            <div className="stat-card">
              <span>Player Results</span>

              <strong
                className={
                  reconciliation.player_result_difference === 0
                    ? "net-profit"
                    : "net-loss"
                }
              >
                {reconciliation.player_result_difference}
              </strong>
            </div>

            <div className="stat-card">
              <span>Status</span>

              <strong
                className={reconciliation.balanced ? "net-profit" : "net-loss"}
              >
                {reconciliation.balanced ? "BALANCED" : "CHECK"}
              </strong>
            </div>
          </div>
        </section>

        {/* =================================================
            RECORD HAND
            ================================================= */}

        {sessionIsActive && (
          <RecordHand
            players={players}
            sessionId={sessionId}
            gameType={session.game_type}
            apiUrl={API_URL}
            onRecorded={handleHandRecorded}
          />
        )}

        {/* =================================================
            HAND HISTORY
            ================================================= */}

        <HandHistory
          sessionId={sessionId}
          apiUrl={API_URL}
          refreshKey={handRefreshKey}
        />

        {/* =================================================
            ADD EXISTING PLAYER
            ================================================= */}

        {sessionIsActive && (
          <section className="card add-player-card">
            <h2>Add Existing Player</h2>

            <form onSubmit={addExistingPlayer}>
              <label>Player</label>

              <select
                value={selectedPlayerId}
                onChange={(event) => setSelectedPlayerId(event.target.value)}
              >
                <option value="">Select player</option>

                {availablePlayers.map((player) => (
                  <option key={player.id} value={player.id}>
                    {player.name}
                  </option>
                ))}
              </select>

              <label>Starting Chips</label>

              <input
                type="number"
                min="1"
                value={startingChips}
                onChange={(event) => setStartingChips(event.target.value)}
              />

              <button className="create-button" disabled={addingPlayer}>
                {addingPlayer ? "Adding..." : "Add Existing Player"}
              </button>
            </form>
          </section>
        )}

        {/* =================================================
            CREATE PLAYER
            ================================================= */}

        {sessionIsActive && (
          <section className="card add-player-card">
            <h2>Create New Player</h2>

            <form onSubmit={createAndAddPlayer}>
              <label>Player Name</label>

              <input
                type="text"
                placeholder="Rahul"
                value={newPlayerName}
                onChange={(event) => setNewPlayerName(event.target.value)}
              />

              <label>Starting Chips</label>

              <input
                type="number"
                min="1"
                value={newPlayerChips}
                onChange={(event) => setNewPlayerChips(event.target.value)}
              />

              <button className="create-button" disabled={creatingPlayer}>
                {creatingPlayer ? "Creating..." : "Create & Add Player"}
              </button>
            </form>
          </section>
        )}

        {/* =================================================
            PLAYERS
            ================================================= */}

        <section className="sessions">
          <h2>Players</h2>

          {players.length === 0 ? (
            <div className="empty">No players added yet.</div>
          ) : (
            players.map((player) => {
              const isActive = player.status === "ACTIVE";

              const isProcessing = processingPlayerId === player.player_id;

              const netPosition =
                player.status === "CASHED_OUT" ? player.net : null;

              const trackingDifference = player.tracking_difference;

              const positionClass =
                netPosition === null
                  ? "player-even"
                  : netPosition > 0
                    ? "player-profit"
                    : netPosition < 0
                      ? "player-loss"
                      : "player-even";

              return (
                <div
                  className={`player-card ${positionClass} ${
                    !isActive ? "player-cashed-out" : ""
                  }`}
                  key={player.player_id}
                >
                  <div className="player-main">
                    <div className="player-heading">
                      <div>
                        <h3>{player.name}</h3>

                        <span
                          className={
                            isActive
                              ? "player-status active-player"
                              : "player-status cashed-out-player"
                          }
                        >
                          {player.status}
                        </span>
                      </div>
                    </div>

                    <div className="player-stats">
                      {isActive ? (
                        <>
                          <div>
                            <span>Estimated Stack</span>

                            <strong>{player.estimated_chips}</strong>
                          </div>

                          <div>
                            <span>Hand Change</span>

                            <strong
                              className={
                                player.gameplay_change > 0
                                  ? "net-profit"
                                  : player.gameplay_change < 0
                                    ? "net-loss"
                                    : "net-even"
                              }
                            >
                              {player.gameplay_change > 0 ? "+" : ""}

                              {player.gameplay_change}
                            </strong>
                          </div>
                        </>
                      ) : (
                        <>
                          <div>
                            <span>Cash Out</span>

                            <strong>{player.cashout_chips ?? 0}</strong>
                          </div>

                          <div>
                            <span>Tracking Diff.</span>

                            <strong
                              className={
                                trackingDifference === 0
                                  ? "net-profit"
                                  : "net-loss"
                              }
                            >
                              {trackingDifference !== null &&
                              trackingDifference > 0
                                ? "+"
                                : ""}

                              {trackingDifference ?? "—"}
                            </strong>
                          </div>
                        </>
                      )}

                      <div>
                        <span>Invested</span>

                        <strong>{player.total_invested}</strong>
                      </div>

                      <div>
                        <span>Rebuys</span>

                        <strong>{player.total_rebuy}</strong>
                      </div>

                      <div>
                        <span>Received Back</span>

                        <strong>{player.total_received_back}</strong>
                      </div>

                      <div>
                        <span>Result</span>

                        {netPosition === null ? (
                          <strong className="net-even">—</strong>
                        ) : (
                          <strong
                            className={
                              netPosition > 0
                                ? "net-profit"
                                : netPosition < 0
                                  ? "net-loss"
                                  : "net-even"
                            }
                          >
                            {netPosition > 0 ? "+" : ""}

                            {netPosition}
                          </strong>
                        )}
                      </div>
                    </div>
                  </div>

                  {sessionIsActive && isActive && (
                    <div className="player-actions">
                      <input
                        type="number"
                        min="1"
                        placeholder="Rebuy / return amount"
                        value={actionAmounts[player.player_id] || ""}
                        onChange={(event) =>
                          updateActionAmount(
                            player.player_id,
                            event.target.value,
                          )
                        }
                      />

                      <div className="player-action-buttons">
                        <button
                          type="button"
                          className="action-button rebuy-button"
                          disabled={isProcessing}
                          onClick={() =>
                            playerTransaction(player.player_id, "REBUY")
                          }
                        >
                          + Rebuy
                        </button>

                        <button
                          type="button"
                          className="action-button return-button"
                          disabled={isProcessing}
                          onClick={() =>
                            playerTransaction(player.player_id, "RETURN_CHIPS")
                          }
                        >
                          ↩ Return
                        </button>

                        <button
                          type="button"
                          className="action-button cashout-button"
                          disabled={isProcessing}
                          onClick={() => openCashOut(player)}
                        >
                          Cash Out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>

        {/* =================================================
            SETTLEMENT
            ================================================= */}

        {reconciliation.all_players_cashed_out && (
          <section className="card">
            <h2>Settlement</h2>

            {settlementError && <div className="error">{settlementError}</div>}

            {!settlement && !settlementError && (
              <p>Calculating settlement...</p>
            )}

            {settlement && settlement.settlements.length === 0 && (
              <div className="empty">No payments required.</div>
            )}

            {settlement && settlement.settlements.length > 0 && (
              <div className="hand-history-list">
                {settlement.settlements.map((payment, index) => (
                  <div
                    className="hand-history-player"
                    key={`${payment.from_player_id}-${payment.to_player_id}-${index}`}
                  >
                    <div>
                      <strong>{payment.from_player_name}</strong>

                      <span> pays </span>

                      <strong>{payment.to_player_name}</strong>
                    </div>

                    <strong className="net-profit">{payment.amount}</strong>
                  </div>
                ))}

                <p>
                  {settlement.settlement_count}{" "}
                  {settlement.settlement_count === 1 ? "payment" : "payments"}{" "}
                  required.
                </p>
              </div>
            )}
          </section>
        )}

        {/* =================================================
            END GAME
            ================================================= */}

        <EndGame
          session={session}
          players={players}
          sessionId={sessionId}
          apiUrl={API_URL}
          onEnded={loadDashboard}
        />

        {/* =================================================
            CASH OUT MODAL
            ================================================= */}

        {cashOutPlayerData && (
          <div className="modal-overlay">
            <div className="cashout-modal">
              <h2>Cash Out {cashOutPlayerData.name}</h2>

              <p>Count the actual physical chips.</p>

              <p>
                Estimated stack:{" "}
                <strong>{cashOutPlayerData.estimated_chips}</strong>
              </p>

              <label>Physical Chips Returned</label>

              <input
                type="number"
                min="0"
                autoFocus
                value={cashOutAmount}
                onChange={(event) => setCashOutAmount(event.target.value)}
                placeholder="e.g. 1400"
              />

              <div className="cashout-summary">
                <div>
                  <span>Invested</span>

                  <strong>{cashOutPlayerData.total_invested}</strong>
                </div>

                <div>
                  <span>Estimated</span>

                  <strong>{cashOutPlayerData.estimated_chips}</strong>
                </div>

                <div>
                  <span>Cash Out</span>

                  <strong>
                    {cashOutAmount === "" ? "—" : Number(cashOutAmount)}
                  </strong>
                </div>

                <div>
                  <span>Tracking Diff.</span>

                  <strong>
                    {cashOutAmount === ""
                      ? "—"
                      : `${
                          Number(cashOutAmount) -
                            cashOutPlayerData.estimated_chips >
                          0
                            ? "+"
                            : ""
                        }${
                          Number(cashOutAmount) -
                          cashOutPlayerData.estimated_chips
                        }`}
                  </strong>
                </div>

                <div>
                  <span>Final Result</span>

                  <strong>
                    {cashOutAmount === ""
                      ? "—"
                      : `${
                          Number(cashOutAmount) -
                            cashOutPlayerData.total_invested >
                          0
                            ? "+"
                            : ""
                        }${
                          Number(cashOutAmount) -
                          cashOutPlayerData.total_invested
                        }`}
                  </strong>
                </div>
              </div>

              <div className="cashout-modal-actions">
                <button type="button" onClick={closeCashOut}>
                  Cancel
                </button>

                <button
                  type="button"
                  className="cashout-button"
                  disabled={processingPlayerId === cashOutPlayerData.player_id}
                  onClick={confirmCashOut}
                >
                  {processingPlayerId === cashOutPlayerData.player_id
                    ? "Processing..."
                    : "Confirm Cash Out"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default GameTable;
