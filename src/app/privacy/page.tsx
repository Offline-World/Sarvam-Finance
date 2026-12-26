import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy", description: "What Sarvam Finance keeps, and where." };

export default function PrivacyPage() {
  return (
    <main className="article">
      <Link className="brand" href="/">
        Sarvam Finance
      </Link>
      <h1>Privacy</h1>
      <h2>What we keep</h2>
      <p>
        The amounts, goals, bills, questions and payslip numbers you enter are kept in this browser, on this device. In
        this version they aren’t sent to us or to anyone else.
      </p>
      <h2>Files you choose</h2>
      <p>Only the file’s name is kept. The file itself isn’t opened or sent anywhere.</p>
      <h2>Listening to answers</h2>
      <p>Answers are read aloud only by a voice already installed on your device.</p>
      <h2>Deleting everything</h2>
      <p>
        Choose “My numbers”, then “Start again with sample data”. Clearing this site’s data in your browser also removes
        everything.
      </p>
      <h2>What we don’t do</h2>
      <p>There are no ads, no trackers and no accounts in this version. We’ll update this page before that changes.</p>
    </main>
  );
}
