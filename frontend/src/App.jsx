import { Routes, Route } from "react-router-dom";

import HomePage from "./pages/HomePage";
import GameTable from "./pages/GameTable";

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/session/:sessionId" element={<GameTable />} />
    </Routes>
  );
}

export default App;
