import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/inter-tight";
import "@fontsource-variable/space-grotesk";
import "./styles.css";
import { StoreProvider, useStore } from "./store";
import { ModalHost, SmallCardAlert, Toasts, TopNav } from "./shell";
import { ImageStudio, PanelStudio } from "./studio";
import { FilmPage } from "./film";
import { Assets, Explore, Models } from "./pages";
import { Logo } from "./icons";
import { PreviewBar } from "./get";
import { SITE } from "./site";

function Page() {
  const { route } = useStore();
  if (route === "image" || route === "edit") return <ImageStudio key={route} tool={route} />;
  if (["video", "motion", "lipsync", "voice", "music", "upscale"].includes(route)) return <PanelStudio key={route} tool={route} />;
  if (route === "film") return <FilmPage />;
  if (route === "assets") return <Assets />;
  if (route === "models") return <Models />;
  return <Explore />;
}

function App() {
  const { state, cat, bootError } = useStore();
  if (bootError) {
    return (
      <div className="boot">
        <Logo size={44} />
        <h1>Homefield couldn't start</h1>
        <p>{bootError}</p>
        <p className="dim">Is the studio running? Start it with <code>uv run homefield start</code> or double-click Start Homefield.</p>
      </div>
    );
  }
  if (!state || !cat) return <div className="boot"><Logo size={44} /><span className="spin" /></div>;
  return (
    <>
      <TopNav />
      {SITE ? <PreviewBar /> : <SmallCardAlert />}
      <main><Page /></main>
      <ModalHost />
      <Toasts />
    </>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode><StoreProvider><App /></StoreProvider></StrictMode>,
);
