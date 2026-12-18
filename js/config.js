// Santa's Gift Drop settings. Change these without touching the game code.
window.GD_CONFIG = {
  // The SAME Google Apps Script web-app link used by the other Quizmas games (needs Code.gs version 3.4).
  SHEETS_URL: "https://script.google.com/macros/s/AKfycbzxAbynK-IJnqTZnjvMTBGATtzqUDDBsUL1kxRjUNJGn_zTyS02vBRsnm8DaHUpS7DC/exec",
  // Raise this number when you reset the "Gift Plays" tab so every device starts fresh.
  ROUND: 2,
  GAME_ID: "gift-drop",
  GAME_NAME: "Santa's Gift Drop",
  BOARD: "gifts", // its own scoreboard
  CATEGORY: "Entertainment",
  PLAY_TIME: 30, // seconds
  RUSH_TIME: 10, // the last 10 seconds are "Santa's Rush"
  LOADER_MIN_MS: 2600,
};
// Shared modules (scoreboard) read the settings from this name.
window.DR_CONFIG = window.GD_CONFIG;
