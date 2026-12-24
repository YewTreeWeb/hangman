import { TooltipProvider } from "./components/ui/tooltip";
import "./index.css";
import { GamePage } from "./pages/GamePage";
import { HomePage } from "./pages/HomePage";
import { useGameStore } from "./store/gameStore";

/**
 * Shows the game once a level is chosen, otherwise the home page.
 *
 * @returns The app.
 */
export function App() {
  const { page, difficulty } = useGameStore();

  return (
    <TooltipProvider>
      {page !== "home" && difficulty ? (
        <GamePage difficulty={difficulty} />
      ) : (
        <HomePage />
      )}
    </TooltipProvider>
  );
}
