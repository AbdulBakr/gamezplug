// What GamezPlug's card runs: it leaves the game's mount function where the card looks for it, with the fonts inside,
// because the card's page may not load anything from outside.
import { mount } from "./game.js";
import title from "../fonts/shoulders-800.woff2";
import text from "../fonts/barlow-500.woff2";
import bold from "../fonts/barlow-600.woff2";

window.GAME_PAGE = (el, page) => mount(el, { ...page, fonts: [["Big Shoulders Display", "800", title], ["Barlow Semi Condensed", "500", text], ["Barlow Semi Condensed", "600", bold]] });
