import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { createFleetSource } from "./fleet-source";
import "./index.css";

const root = document.getElementById("root");
if (!root) throw new Error("#root element missing");

const source = createFleetSource();

createRoot(root).render(
  <StrictMode>
    <App source={source} />
  </StrictMode>,
);
