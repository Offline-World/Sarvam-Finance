import type { AppView } from "../app/use-app";
import { PEOPLE, PersonIcon } from "../app/mode-switch";
import type { AnswerProps } from "./answer-parts";
import { PriyaPose } from "./priya-pose";
import { Starters } from "./starters";

const HALL = "/station/hall.webp";
const HALL_PHONE = "/station/hall-phone.webp";
/** The same width as in chat.css, where the desk changes from one column to two. */
const WIDE = "(min-width: 1000px)";
const NARROW = "(max-width: 999px)";

/** The numbers are read in the browser, so the page asks for its first pictures before it knows whose they are. */
export function WelcomePictures() {
  return (
    <>
      <link rel="preload" as="image" href="/priya/hello.webp" fetchPriority="high" />
      <link rel="preload" as="image" href={HALL_PHONE} media={NARROW} fetchPriority="high" />
      <link rel="preload" as="image" href={HALL} media={WIDE} fetchPriority="high" />
    </>
  );
}

/** Before the first question: Priya at the help desk, and questions to start from. */
export function Welcome({ view, ask }: { view: AppView; ask: AnswerProps<"unknown">["ask"] }) {
  const { app, t } = view;
  const name = app.mode === "sample" ? t(PEOPLE[app.role].person) : null;
  return (
    <div className="welcome">
      <picture className="welcome-hall">
        <source media={NARROW} srcSet={HALL_PHONE} />
        <img src={HALL} width={1440} height={810} alt="" fetchPriority="high" />
      </picture>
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
