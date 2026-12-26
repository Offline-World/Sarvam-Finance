import type { Metadata } from "next";
import { Brand } from "@/components/app/brand";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy", description: "What Sarvam Finance keeps, and where." };

export default function PrivacyPage() {
  return (
    <main className="article">
      <div className="row between">
        <Brand />
        <Link href="/today">Back to the app</Link>
      </div>
      <h1>Privacy</h1>
      <h2>What we keep</h2>
      <p>
        The amounts, goals, bills, questions and payslip and tax return numbers you enter are kept in this browser, on this device. We
        don’t save them on our server.
      </p>
      <h2>When you ask a question</h2>
      <p>
        Your question and the numbers in your plan go to our server, which works out the answer and doesn’t save them.
        The payslip and tax return numbers you confirmed go with it, so it can answer from them.
      </p>
      <p>
        To understand the question, our server sends Sarvam AI your question, your previous question and what was
        understood from it, the names of your goals and of anything you attach, and the date. Your balance, salary and bills aren’t sent to Sarvam
        unless you type them in the question, and neither are your payslip and tax return numbers.
      </p>
      <h2>Speaking and listening</h2>
      <p>
        If you speak a question, the recording goes through our server to Sarvam AI to be written down. If you press
        “Listen” on an AI answer, the words of that answer, including its amounts, go to Sarvam AI to be read aloud.
        Otherwise a voice already installed on your device is used. We don’t save the recording or the sound.
      </p>
      <h2>Files you choose</h2>
      <p>
        When you choose a payslip or tax return, the file goes through our server to Sarvam AI, which reads the numbers from it. We
        don’t save the file. Its name and the numbers are kept in this browser. We send the file without its name, and we
        don’t ask for your PAN, Aadhaar or account numbers, but Sarvam AI receives the whole page. Sarvam AI’s own
        policy covers what it keeps.
      </p>
      <h2>Deleting everything</h2>
      <p>
        Choose “Sample data” or “My numbers” at the top, then “Start again with sample data”. Clearing this site’s data in your browser also removes
        everything.
      </p>
      <h2>What we don’t do</h2>
      <p>There are no ads, no trackers and no accounts in this version. We’ll update this page before that changes.</p>
    </main>
  );
}
