import { useEffect, useState } from "react";

function HandHistory({ sessionId, apiUrl, refreshKey }) {
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");

  // =====================================================
  // LOAD HAND HISTORY
  // =====================================================

  const loadHistory = async () => {
    try {
      setError("");

      const response = await fetch(`${apiUrl}/sessions/${sessionId}/hands`);

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Could not load hand history",
        );
      }

      setHistory(data);
    } catch (err) {
      setError(err.message);
    }
  };

  // =====================================================
  // RELOAD WHEN A HAND IS RECORDED
  // =====================================================

  useEffect(() => {
    loadHistory();
  }, [sessionId, refreshKey]);

  // =====================================================
  // LOADING
  // =====================================================

  if (!history) {
    return (
      <section className="card hand-history-card">
        <h2>Hand History</h2>

        {error ? (
          <div className="error">{error}</div>
        ) : (
          <p>Loading hand history...</p>
        )}
      </section>
    );
  }

  // =====================================================
  // EMPTY
  // =====================================================

  if (history.hands.length === 0) {
    return (
      <section className="card hand-history-card">
        <div className="hand-history-header">
          <h2>Hand History</h2>

          <span>0 hands</span>
        </div>

        <div className="empty">No hands recorded yet.</div>
      </section>
    );
  }

  // =====================================================
  // UI
  // =====================================================

  return (
    <section className="card hand-history-card">
      <div className="hand-history-header">
        <h2>Hand History</h2>

        <span>
          {history.total_hands} {history.total_hands === 1 ? "hand" : "hands"}
        </span>
      </div>

      <div className="hand-history-list">
        {history.hands.map((hand) => {
          const winners = hand.results.filter((result) => result.payout > 0);

          return (
            <div className="hand-history-item" key={hand.hand_id}>
              {/* =========================================
                  HAND HEADER
                  ========================================= */}

              <div className="hand-history-item-header">
                <div>
                  <h3>Hand #{hand.hand_number}</h3>

                  <span>Pot: {hand.pot}</span>
                </div>

                <div className="hand-winner">
                  {winners.length > 0 ? (
                    <>
                      Winner
                      {winners.length > 1 ? "s" : ""}:{" "}
                      <strong>
                        {winners.map((winner) => winner.player_name).join(", ")}
                      </strong>
                    </>
                  ) : (
                    <span>No winner recorded</span>
                  )}
                </div>
              </div>

              {/* =========================================
                  PLAYER RESULTS
                  ========================================= */}

              <div className="hand-history-results">
                {hand.results.map((result) => {
                  const isWinner = result.payout > 0;

                  return (
                    <div
                      className={`hand-history-player ${
                        result.folded ? "history-player-folded" : ""
                      }`}
                      key={result.player_id}
                    >
                      <div className="history-player-name">
                        <strong>{result.player_name}</strong>

                        {result.folded && <span>FOLDED</span>}

                        {isWinner && (
                          <span className="history-winner">WINNER</span>
                        )}
                      </div>

                      <div className="history-player-stats">
                        <span>
                          Bet <strong>{result.bet_amount}</strong>
                        </span>

                        <span>
                          Payout <strong>{result.payout}</strong>
                        </span>

                        <span>
                          Change{" "}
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
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default HandHistory;
