import { useMemo, useState } from "react";

function RecordHand({ players, sessionId, gameType, apiUrl, onRecorded }) {
  const activePlayers = players.filter((player) => player.status === "ACTIVE");

  const [bets, setBets] = useState({});
  const [winnerIds, setWinnerIds] = useState([]);
  const [foldedIds, setFoldedIds] = useState([]);

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // =====================================================
  // POT
  // =====================================================

  const pot = useMemo(() => {
    return activePlayers.reduce((sum, player) => {
      return sum + Number(bets[player.player_id] || 0);
    }, 0);
  }, [bets, activePlayers]);

  // =====================================================
  // FOLD
  // =====================================================

  const toggleFold = (playerId) => {
    setFoldedIds((current) => {
      const alreadyFolded = current.includes(playerId);

      if (alreadyFolded) {
        return current.filter((id) => id !== playerId);
      }

      setWinnerIds((currentWinners) =>
        currentWinners.filter((id) => id !== playerId),
      );

      return [...current, playerId];
    });
  };

  // =====================================================
  // WINNER
  // =====================================================

  const toggleWinner = (playerId) => {
    if (foldedIds.includes(playerId)) {
      return;
    }

    setWinnerIds((current) =>
      current.includes(playerId)
        ? current.filter((id) => id !== playerId)
        : [...current, playerId],
    );
  };

  // =====================================================
  // CALCULATE RESULT
  // =====================================================

  const calculatedResults = useMemo(() => {
    if (winnerIds.length === 0 || pot <= 0) {
      return [];
    }

    const eligibleWinnerIds = winnerIds.filter((id) => !foldedIds.includes(id));

    if (eligibleWinnerIds.length === 0) {
      return [];
    }

    const baseShare = Math.floor(pot / eligibleWinnerIds.length);

    let remainder = pot % eligibleWinnerIds.length;

    return activePlayers.map((player) => {
      const bet = Number(bets[player.player_id] || 0);

      const folded = foldedIds.includes(player.player_id);

      let payout = 0;

      if (!folded && eligibleWinnerIds.includes(player.player_id)) {
        payout = baseShare;

        if (remainder > 0) {
          payout += 1;
          remainder -= 1;
        }
      }

      return {
        player_id: player.player_id,
        name: player.name,
        bet,
        payout,
        chip_change: payout - bet,
        folded,
      };
    });
  }, [activePlayers, bets, winnerIds, foldedIds, pot]);

  const totalChange = calculatedResults.reduce(
    (sum, result) => sum + result.chip_change,
    0,
  );

  // =====================================================
  // BET INPUT
  // =====================================================

  const updateBet = (playerId, value) => {
    setBets((current) => ({
      ...current,
      [playerId]: value,
    }));
  };

  // =====================================================
  // RECORD HAND
  // =====================================================

  const recordHand = async () => {
    setError("");

    if (activePlayers.length < 2) {
      setError("At least two active players are required.");
      return;
    }

    if (pot <= 0) {
      setError("Enter at least one bet.");
      return;
    }

    const nonFoldedPlayers = activePlayers.filter(
      (player) => !foldedIds.includes(player.player_id),
    );

    if (nonFoldedPlayers.length === 0) {
      setError("At least one player must remain in the hand.");
      return;
    }

    if (winnerIds.length === 0) {
      setError("Select at least one winner.");
      return;
    }

    // ---------------------------------------------------
    // Validate estimated stacks
    // ---------------------------------------------------

    for (const player of activePlayers) {
      const bet = Number(bets[player.player_id] || 0);

      if (bet < 0) {
        setError("Bets cannot be negative.");
        return;
      }

      if (bet > player.estimated_chips) {
        setError(
          `${player.name} only has an estimated ${player.estimated_chips} chips.`,
        );
        return;
      }
    }

    // ---------------------------------------------------
    // Hand must conserve chips
    // ---------------------------------------------------

    if (totalChange !== 0) {
      setError(`Calculated hand does not balance. Difference: ${totalChange}`);
      return;
    }

    const results = calculatedResults.map((result) => ({
      player_id: result.player_id,
      bet_amount: result.bet,
      payout: result.payout,
      chip_change: result.chip_change,
      folded: result.folded,
    }));

    if (results.length < 2) {
      setError("The hand must contain at least two players.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(`${apiUrl}/sessions/${sessionId}/hands`, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          game_type: gameType,
          results,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Could not record hand",
        );
      }

      // Reset form
      setBets({});
      setWinnerIds([]);
      setFoldedIds([]);

      if (onRecorded) {
        await onRecorded();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // UI
  // =====================================================

  return (
    <section className="card hand-card">
      <div className="hand-header">
        <div>
          <h2>Record Hand</h2>

          <p>
            Enter each player's contribution, mark folds, then select the
            winner.
          </p>
        </div>

        <div className="hand-pot">Pot: {pot}</div>
      </div>

      {activePlayers.length < 2 ? (
        <div className="empty">
          Add at least two active players to record a hand.
        </div>
      ) : (
        <>
          <div className="hand-player-list">
            {activePlayers.map((player) => {
              const isWinner = winnerIds.includes(player.player_id);

              const isFolded = foldedIds.includes(player.player_id);

              return (
                <div
                  className={`hand-player-row ${
                    isFolded ? "hand-player-folded" : ""
                  }`}
                  key={player.player_id}
                >
                  <div className="hand-player-info">
                    <strong>{player.name}</strong>

                    <span>Estimated: {player.estimated_chips}</span>
                  </div>

                  <input
                    type="number"
                    min="0"
                    max={player.estimated_chips}
                    placeholder="Bet"
                    value={bets[player.player_id] || ""}
                    onChange={(event) =>
                      updateBet(player.player_id, event.target.value)
                    }
                  />

                  <button
                    type="button"
                    className={
                      isFolded ? "fold-button selected-fold" : "fold-button"
                    }
                    onClick={() => toggleFold(player.player_id)}
                  >
                    {isFolded ? "✓ Folded" : "Fold"}
                  </button>

                  <button
                    type="button"
                    className={
                      isWinner
                        ? "winner-button selected-winner"
                        : "winner-button"
                    }
                    disabled={isFolded}
                    onClick={() => toggleWinner(player.player_id)}
                  >
                    {isWinner ? "✓ Winner" : "Winner"}
                  </button>
                </div>
              );
            })}
          </div>

          {calculatedResults.length > 0 && (
            <div className="hand-preview">
              <h3>Calculated Result</h3>

              {calculatedResults.map((result) => (
                <div className="hand-result-row" key={result.player_id}>
                  <span>
                    {result.name}

                    {result.folded ? " • FOLDED" : ""}
                  </span>

                  <span>Bet: {result.bet}</span>

                  <span>Payout: {result.payout}</span>

                  <strong
                    className={
                      result.chip_change > 0
                        ? "positive-result"
                        : result.chip_change < 0
                          ? "negative-result"
                          : ""
                    }
                  >
                    {result.chip_change > 0 ? "+" : ""}

                    {result.chip_change}
                  </strong>
                </div>
              ))}

              <div className="hand-total">
                Balance:{" "}
                <span
                  className={
                    totalChange === 0 ? "positive-result" : "negative-result"
                  }
                >
                  {totalChange}
                </span>
              </div>
            </div>
          )}

          {error && <div className="error">{error}</div>}

          <button
            type="button"
            className="create-button"
            onClick={recordHand}
            disabled={
              saving || pot <= 0 || winnerIds.length === 0 || totalChange !== 0
            }
          >
            {saving ? "Recording..." : "Record Hand"}
          </button>
        </>
      )}
    </section>
  );
}

export default RecordHand;
