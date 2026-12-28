import type { AppView } from "../app/use-app";
import { PEOPLE, PersonIcon } from "../app/mode-switch";
import type { AnswerProps } from "./answer-parts";
import { priyaSrcSet } from "../priya/picture";
import { POSE_SIZES, PriyaPose } from "./priya-pose";
import { Starters } from "./starters";

/** The numbers are read in the browser, so the page asks for its first picture before it knows whose they are. */
export function WelcomePictures() {
  return (
    <link
      rel="preload"
      as="image"
      href="/priya/hello.webp"
      imageSrcSet={priyaSrcSet("hello")}
      imageSizes={POSE_SIZES}
      fetchPriority="high"
    />
  );
}

/** Before the first question: Priya at the help desk, and questions to start from. */
export function Welcome({ view, ask }: { view: AppView; ask: AnswerProps<"unknown">["ask"] }) {
  const { app, t } = view;
  const name = app.mode === "sample" ? t(PEOPLE[app.role].person) : null;
  return (
    <div className="welcome">
      <div className="welcome-priya">
        <PriyaPose pose="hello" first />
      </div>
      <div className="welcome-hi">
        <h1>{name ? t("askHi", { n: name }) : t("askHiOwn")}</h1>
        <p>
          {t("askIam")} <span>{t("askBefore")}</span>
        </p>
      </div>
      <section className="welcome-board">
        <h2>
          <PersonIcon role={app.role} /> {name ? t("askOf", { n: name }) : t("askTry")}
        </h2>
        <Starters view={view} ask={ask} />
      </section>
    </div>
  );
}
