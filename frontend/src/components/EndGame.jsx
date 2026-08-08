import { useState } from "react";

function EndGame({ session, players, sessionId, apiUrl, onEnded }) {
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState("");
  const [settlement, setSettlement] = useState(null);

  const activePlayers = players.filter((player) => player.status === "ACTIVE");

  const endGame = async () => {
    setError("");

    if (activePlayers.length > 0) {
      setError(`${activePlayers.length} player(s) still need to cash out.`);
      return;
    }

    const confirmed = window.confirm(
      "All players have cashed out. End this game?",
    );

    if (!confirmed) {
      return;
    }

    setEnding(true);

    try {
      const endResponse = await fetch(`${apiUrl}/sessions/${sessionId}/end`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          force: false,
        }),
      });

      const endData = await endResponse.json();

      if (!endResponse.ok) {
        throw new Error(
          typeof endData.detail === "string"
            ? endData.detail
            : endData.detail?.message || "Could not end game",
        );
      }

      const settlementResponse = await fetch(
        `${apiUrl}/sessions/${sessionId}/settlement`,
      );

      const settlementData = await settlementResponse.json();

      if (!settlementResponse.ok) {
        throw new Error(
          typeof settlementData.detail === "string"
            ? settlementData.detail
            : "Could not calculate settlement",
        );
      }

      setSettlement(settlementData);

      await onEnded();
    } catch (err) {
      setError(err.message);
    } finally {
      setEnding(false);
    }
  };

  const loadSettlement = async () => {
    setError("");

    try {
      const response = await fetch(
        `${apiUrl}/sessions/${sessionId}/settlement`,
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Could not load settlement",
        );
      }

      setSettlement(data);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section className="card end-game-card">
      <div className="end-game-header">
        <div>
          <h2>
            {session.status === "COMPLETED" ? "Game Results" : "End Game"}
          </h2>

          <p>
            {session.status === "COMPLETED"
              ? "Final standings and settlement"
              : "Cash out every player before ending the game."}
          </p>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      {session.status === "ACTIVE" ? (
        <button
          type="button"
          className="end-game-button"
          onClick={endGame}
          disabled={ending}
        >
          {ending ? "Ending Game..." : "End Game"}
        </button>
      ) : (
        !settlement && (
          <button
            type="button"
            className="create-button"
            onClick={loadSettlement}
          >
            View Final Settlement
          </button>
        )
      )}

      {settlement && (
        <div className="settlement">
          <div className="settlement-summary">
            <h3>Final Standings</h3>

            {settlement.standings.map((player, index) => (
              <div className="standing-row" key={player.player_id}>
                <div>
                  <strong>
                    #{index + 1} {player.name}
                  </strong>

                  <span>
                    Invested: {player.total_invested}
                    {" • "}
                    Received: {player.total_received}
                  </span>
                </div>

                <strong
                  className={
                    player.net_result > 0
                      ? "net-profit"
                      : player.net_result < 0
                        ? "net-loss"
                        : "net-even"
                  }
                >
                  {player.net_result > 0 ? "+" : ""}
                  {player.net_result}
                </strong>
              </div>
            ))}
          </div>

          {!settlement.balanced ? (
            <div className="settlement-warning">
              Settlement does not balance. Difference: {settlement.difference}
            </div>
          ) : (
            <div className="payments">
              <h3>Who Pays Whom</h3>

              {settlement.payments.length === 0 ? (
                <div className="empty">Nobody owes anything.</div>
              ) : (
                settlement.payments.map((payment, index) => (
                  <div className="payment-row" key={index}>
                    <strong>{payment.from_player}</strong>

                    <span className="payment-arrow">→</span>

                    <strong>{payment.to_player}</strong>

                    <span className="payment-amount">{payment.amount}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default EndGame;
