import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";

import { AppLayout } from "@/components/app-layout";
import { WelcomePage } from "@/pages/welcome-page";

const root = document.getElementById("root");
if (!root) throw new Error("Missing root element");

createRoot(root).render(
  <BrowserRouter>
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<WelcomePage />} />
      </Route>
    </Routes>
  </BrowserRouter>,
);
