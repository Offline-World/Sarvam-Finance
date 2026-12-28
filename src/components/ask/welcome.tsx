import type { AppView } from "../app/use-app";
import { priyaSrcSet } from "../priya/picture";
import { POSE_SIZES, PriyaPose } from "./priya-pose";
import { greetingOf, type Intro } from "./use-intro";
import { wordsOf } from "@/voice/spoken-words";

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

/** Words that appear as she says them. All of them keep their place, so nothing moves as they come. */
function Said({ text, from, upTo }: { text: string; from: number; upTo: number }) {
  return wordsOf(text).map((word, i) => (
    <span key={i} className="hi-word" data-unsaid={from + i >= upTo || undefined}>
      {word}{" "}
    </span>
  ));
}

/** Before the first question: Priya behind her counter. The counter itself is the question box, which stands right under her. */
export function Welcome({ view, intro }: { view: AppView; intro?: Intro | null }) {
  const [hi, iam, before] = greetingOf(view);
  const upTo = intro?.words ?? Infinity;
  const hiWords = wordsOf(hi).length;
  return (
    <div className="welcome" data-intro={intro ? "" : undefined}>
      <div className="welcome-hi">
        <h1>
          <Said text={hi} from={0} upTo={upTo} />
        </h1>
        <p>
          <Said text={iam} from={hiWords} upTo={upTo} />
          <span className="welcome-more">
            <Said text={before} from={hiWords + wordsOf(iam).length} upTo={upTo} />
          </span>
        </p>
      </div>
      <div className="welcome-priya">
        <PriyaPose pose="hello" first />
      </div>
    </div>
  );
}
