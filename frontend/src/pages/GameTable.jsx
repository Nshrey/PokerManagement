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

  // Used to tell HandHistory to reload
  const [handRefreshKey, setHandRefreshKey] = useState(0);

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
    } catch (err) {
      setError(err.message);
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

    setCreatingPlayer(true);

    try {
      // -----------------------------------------------
      // Create player
      // -----------------------------------------------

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
        throw new Error("Could not create player");
      }

      // -----------------------------------------------
      // Add player to session
      // -----------------------------------------------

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
  // REBUY / RETURN CHIPS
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

  const cashOutPlayer = async (player) => {
    setError("");

    const amount = getActionAmount(player.player_id);

    if (amount < 0) {
      setError("Cash-out chips cannot be negative.");

      return;
    }

    const confirmed = window.confirm(
      `Cash out ${player.name} with ${amount} chips?`,
    );

    if (!confirmed) {
      return;
    }

    setProcessingPlayerId(player.player_id);

    try {
      const response = await fetch(`${API_URL}/sessions/${sessionId}/cashout`, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          player_id: player.player_id,

          final_chips: amount,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string" ? data.detail : "Cash out failed",
        );
      }

      updateActionAmount(player.player_id, "");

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
  //
  // When RecordHand successfully saves a hand:
  //
  // 1. Reload dashboard so player chip balances update.
  // 2. Increment handRefreshKey so HandHistory reloads.
  //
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

  // =====================================================
  // DASHBOARD DATA
  // =====================================================

  const { session, bank, players } = dashboard;

  const playersAlreadyInSession = new Set(
    players.map((player) => player.player_id),
  );

  const availablePlayers = allPlayers.filter(
    (player) => !playersAlreadyInSession.has(player.id),
  );

  // =====================================================
  // UI
  // =====================================================

  return (
    <div className="app">
      {/* ===============================================
          HEADER
          =============================================== */}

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
        {/* ===============================================
            ERROR
            =============================================== */}

        {error && <div className="error table-error">{error}</div>}

        {/* ===============================================
            BANK SUMMARY
            =============================================== */}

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
            <span>With Players</span>

            <strong>{bank.chips_with_players}</strong>
          </div>

          <div className="stat-card">
            <span>Difference</span>

            <strong>{bank.difference}</strong>
          </div>
        </section>

        {/* ===============================================
            RECORD HAND
            =============================================== */}

        <RecordHand
          players={players}
          sessionId={sessionId}
          gameType={session.game_type}
          apiUrl={API_URL}
          onRecorded={handleHandRecorded}
        />

        {/* ===============================================
            HAND HISTORY
            =============================================== */}

        <HandHistory
          sessionId={sessionId}
          apiUrl={API_URL}
          refreshKey={handRefreshKey}
        />

        {/* ===============================================
            ADD EXISTING PLAYER
            =============================================== */}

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
              min="0"
              value={startingChips}
              onChange={(event) => setStartingChips(event.target.value)}
            />

            <button className="create-button" disabled={addingPlayer}>
              {addingPlayer ? "Adding..." : "Add Existing Player"}
            </button>
          </form>
        </section>

        {/* ===============================================
            CREATE NEW PLAYER
            =============================================== */}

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
              min="0"
              value={newPlayerChips}
              onChange={(event) => setNewPlayerChips(event.target.value)}
            />

            <button className="create-button" disabled={creatingPlayer}>
              {creatingPlayer ? "Creating..." : "Create & Add Player"}
            </button>
          </form>
        </section>

        {/* ===============================================
            PLAYERS
            =============================================== */}

        <section className="sessions">
          <h2>Players</h2>

          {players.length === 0 ? (
            <div className="empty">No players added yet.</div>
          ) : (
            players.map((player) => {
              const isActive = player.status === "ACTIVE";

              const isProcessing = processingPlayerId === player.player_id;

              const netPosition =
                player.current_chips +
                player.total_returned -
                player.total_invested;

              const positionClass =
                netPosition > 0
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
                  {/* PLAYER INFO */}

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

                    {/* PLAYER STATS */}

                    <div className="player-stats">
                      <div>
                        <span>Current</span>

                        <strong>{player.current_chips}</strong>
                      </div>

                      <div>
                        <span>Invested</span>

                        <strong>{player.total_invested}</strong>
                      </div>

                      <div>
                        <span>Rebuys</span>

                        <strong>{player.total_rebuy}</strong>
                      </div>

                      <div>
                        <span>Returned</span>

                        <strong>{player.total_returned}</strong>
                      </div>

                      <div>
                        <span>Net</span>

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
                      </div>
                    </div>
                  </div>

                  {/* =====================================
                      PLAYER ACTIONS
                      ===================================== */}

                  {isActive && (
                    <div className="player-actions">
                      <input
                        type="number"
                        min="0"
                        placeholder="Chip amount"
                        value={actionAmounts[player.player_id] || ""}
                        onChange={(event) =>
                          updateActionAmount(
                            player.player_id,
                            event.target.value,
                          )
                        }
                      />

                      <div className="player-action-buttons">
                        {/* REBUY */}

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

                        {/* RETURN */}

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

                        {/* CASH OUT */}

                        <button
                          type="button"
                          className="action-button cashout-button"
                          disabled={isProcessing}
                          onClick={() => cashOutPlayer(player)}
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
        <EndGame
          session={session}
          players={players}
          sessionId={sessionId}
          apiUrl={API_URL}
          onEnded={loadDashboard}
        />
      </main>
    </div>
  );
}

export default GameTable;
