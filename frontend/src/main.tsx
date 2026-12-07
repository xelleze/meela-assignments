import { ClipboardList } from "lucide-react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";

function IntakePage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="flex items-center gap-3 text-2xl font-semibold">
        <ClipboardList aria-hidden="true" />
        Client intake
      </h1>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing root element");

createRoot(root).render(
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<IntakePage />} />
    </Routes>
  </BrowserRouter>,
);
