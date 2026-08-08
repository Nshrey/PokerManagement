import { useEffect, useState } from "react";

function HandHistory({ sessionId, apiUrl, refreshKey }) {
  const [hands, setHands] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadHands = async () => {
    try {
      setLoading(true);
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

      setHands(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHands();
  }, [sessionId, refreshKey]);

  if (loading) {
    return (
      <section className="card hand-history-card">
        <h2>Hand History</h2>
        <p>Loading hands...</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="card hand-history-card">
        <h2>Hand History</h2>
        <div className="error">{error}</div>
      </section>
    );
  }

  return (
    <section className="card hand-history-card">
      <div className="hand-history-header">
        <div>
          <h2>Hand History</h2>
          <p>
            {hands.length} hand
            {hands.length === 1 ? "" : "s"} recorded
          </p>
        </div>
      </div>

      {hands.length === 0 ? (
        <div className="empty">No hands recorded yet.</div>
      ) : (
        <div className="hand-history-list">
          {hands.map((hand) => (
            <div className="history-hand" key={hand.id}>
              <div className="history-hand-header">
                <div>
                  <strong>Hand #{hand.hand_number}</strong>

                  <span>{hand.game_type.replace("_", " ")}</span>
                </div>

                <div className="history-pot">Pot: {hand.pot}</div>
              </div>

              <div className="history-results">
                {hand.results.map((result) => (
                  <div className="history-result-row" key={result.player_id}>
                    <div className="history-player">
                      <strong>{result.name}</strong>

                      <div className="history-tags">
                        {result.folded && (
                          <span className="history-folded">Folded</span>
                        )}

                        {result.winner && !result.folded && (
                          <span className="history-winner">Winner</span>
                        )}
                      </div>
                    </div>

                    <span>Bet {result.bet_amount}</span>

                    <span>Payout {result.payout}</span>

                    <strong
                      className={
                        result.chip_change > 0
                          ? "positive-result"
                          : result.chip_change < 0
                            ? "negative-result"
                            : "net-even"
                      }
                    >
                      {result.chip_change > 0 ? "+" : ""}
                      {result.chip_change}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default HandHistory;
