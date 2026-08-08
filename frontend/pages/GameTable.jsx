import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "../App.css";

const API_URL = "http://127.0.0.1:8000";

function GameTable() {
  const { sessionId } = useParams();
  const navigate = useNavigate();

  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState("");

  const loadDashboard = async () => {
    try {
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

  useEffect(() => {
    loadDashboard();
  }, [sessionId]);

  if (error) {
    return (
      <div className="container">
        <div className="error">{error}</div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="container">
        <p>Loading table...</p>
      </div>
    );
  }

  const { session, bank, players } = dashboard;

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

        <section className="sessions">
          <h2>Players</h2>

          {players.length === 0 ? (
            <div className="empty">No players added to this game yet.</div>
          ) : (
            players.map((player) => (
              <div className="player-card" key={player.player_id}>
                <div>
                  <h3>{player.name}</h3>
                  <span>{player.status}</span>
                </div>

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
                </div>
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
}

export default GameTable;
