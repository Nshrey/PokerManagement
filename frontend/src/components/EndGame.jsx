import { useState } from "react";

function EndGame({ session, players, sessionId, apiUrl, onEnded }) {
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState("");

  if (session.status === "COMPLETED") {
    return (
      <section className="card end-game-card">
        <h2>Game Completed</h2>
        <p>This session has already been completed.</p>
      </section>
    );
  }

  const activePlayers = players.filter((player) => player.status === "ACTIVE");

  const endGame = async () => {
    setError("");

    if (activePlayers.length > 0) {
      setError(`${activePlayers.length} player(s) still need to cash out.`);
      return;
    }

    const confirmed = window.confirm(
      "End this game? Make sure all physical chips have been returned to the bank.",
    );

    if (!confirmed) {
      return;
    }

    setEnding(true);

    try {
      const response = await fetch(`${apiUrl}/sessions/${sessionId}/end`, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          force: false,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        let message = "Could not end game.";

        if (typeof data.detail === "string") {
          message = data.detail;
        } else if (data.detail?.message) {
          message = data.detail.message;

          if (data.detail.chips_on_table !== undefined) {
            message += ` Chips still on table: ${data.detail.chips_on_table}.`;
          }

          if (data.detail.difference !== undefined) {
            message += ` Difference: ${data.detail.difference}.`;
          }
        }

        throw new Error(message);
      }

      await onEnded();
    } catch (err) {
      setError(err.message);
    } finally {
      setEnding(false);
    }
  };

  return (
    <section className="card end-game-card">
      <h2>End Game</h2>

      {activePlayers.length > 0 ? (
        <p>All players must cash out before the game can be completed.</p>
      ) : (
        <p>
          Everyone has cashed out. The game can now be closed once the chip
          inventory balances.
        </p>
      )}

      {error && <div className="error">{error}</div>}

      <button
        type="button"
        className="create-button"
        disabled={ending || activePlayers.length > 0}
        onClick={endGame}
      >
        {ending ? "Ending Game..." : "End Game"}
      </button>
    </section>
  );
}

export default EndGame;
