import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ManagementApp } from "./ManagementApp";
import "./styles.css";

const isManagement = window.location.pathname.replace(/\/$/, "") === "/admin";
if (isManagement) document.title = "智能药盒 · 设备管理";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isManagement ? <ManagementApp /> : <App />}
  </StrictMode>,
);
