import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";

import { AppLayout } from "@/components/app-layout";
import { ContinueRedirect, IntakeGate } from "@/pages/intake-gate";
import { OverviewPage } from "@/pages/overview-page";
import { QuestionRoute } from "@/pages/question-page";
import { SubmittedPage } from "@/pages/submitted-page";
import { WelcomePage } from "@/pages/welcome-page";

const root = document.getElementById("root");
if (!root) throw new Error("Missing root element");

createRoot(root).render(
  <BrowserRouter>
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<WelcomePage />} />
        <Route path="intake/:submissionId" element={<IntakeGate />}>
          <Route index element={<Navigate replace to="overview" />} />
          <Route path="overview" element={<OverviewPage mode="resume" />} />
          <Route path="review" element={<OverviewPage mode="review" />} />
          <Route path="continue" element={<ContinueRedirect />} />
          <Route path="questions/:questionId" element={<QuestionRoute />} />
          <Route path="submitted" element={<SubmittedPage />} />
        </Route>
        <Route path="*" element={<Navigate replace to="/" />} />
      </Route>
    </Routes>
  </BrowserRouter>,
);
