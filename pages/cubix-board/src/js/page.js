import { mount } from "../script.js";
import styles from "../style.css";
import { safeAreaStyles } from "./ui.js";

window.GAME_PAGE = (element, page) => {
  const shadow = element.shadowRoot || element.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>${styles}${safeAreaStyles}</style><div id="app" tabindex="0"></div>`;
  const app = shadow.getElementById("app");
  const viewport = window.visualViewport;

  const updateSize = () => {
    const bounds = element.getBoundingClientRect();
    const viewportHeight = viewport ? viewport.height : window.innerHeight;
    const visibleHeight = Math.max(1, Math.min(bounds.height, viewportHeight - Math.max(bounds.top, 0) - 14));
    element.style.setProperty("--game-width", `${bounds.width}px`);
    element.style.setProperty("--game-height", `${visibleHeight}px`);
    app.style.height = `${visibleHeight}px`;
  };
  const observer = new ResizeObserver(updateSize);
  observer.observe(element);
  window.addEventListener("resize", updateSize);
  if (viewport) viewport.addEventListener("resize", updateSize);
  updateSize();

  let game;
  try {
    game = mount(app, page);
  } catch (error) {
    observer.disconnect();
    window.removeEventListener("resize", updateSize);
    if (viewport) viewport.removeEventListener("resize", updateSize);
    shadow.replaceChildren();
    throw error;
  }
  return {
    destroy() {
      observer.disconnect();
      window.removeEventListener("resize", updateSize);
      if (viewport) viewport.removeEventListener("resize", updateSize);
      game.destroy();
      shadow.replaceChildren();
    },
    setFull() {
      updateSize();
    },
  };
};
