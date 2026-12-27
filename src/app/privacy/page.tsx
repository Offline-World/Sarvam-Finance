import type { Metadata } from "next";
import { Brand } from "@/components/app/brand";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy", description: "What PennyFlow keeps, and where." };

export default function PrivacyPage() {
  return (
    <>
      <header className="top">
        <Brand />
        <Link href="/today">Back to the app</Link>
      </header>
      <main className="article">
        <h1>Privacy</h1>
        <h2>What we keep</h2>
        <p>
          The amounts, goals, bills, questions and payslip and tax return numbers you enter are kept in this browser, on this device. We
          don’t save them on our server. The same goes for the details of purchase orders, invoices and delivery proofs you add in
          Business.
        </p>
        <h2>When you ask a question</h2>
        <p>
          Your question, the last few questions and answers in the chat, and the numbers in your plan go to our server, which
          works out the answer and doesn’t save them. The payslip and tax return numbers you confirmed go with it, so it can
          answer from them. The only answers we save are for the suggested questions about the sample data, for up to a day.
        </p>
        <p>
          To write the answer, our server sends Sarvam AI your question, those earlier questions and answers, the names of
          your income, bills, spending and goals, and the date. It also sends the numbers needed for that question. These can
          include your balance, salary, bills, spending, savings and goals, and a payslip or tax return number you ask about.
          Your other payslip and tax return numbers aren’t sent.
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
        <p>
          A purchase order, invoice or delivery proof you choose in Business is sent and read in the same way. Sarvam AI reads its
          order and invoice numbers, the buyer’s name, the dates, the total, the days to pay and whether it’s signed. Those
          details are kept in this browser, and aren’t sent when you ask a question.
        </p>
        <h2>Counting visits</h2>
        <p>
          We count visits, so we know how many people use PennyFlow and whether it’s working. While a page is open and you can see
          it, your browser tells our server four things about once a minute: which of our pages it is, whether you’ve just opened
          it, whether you’re in Me, Delivery or Business, and a random number for that open page.
        </p>
        <p>
          The random number is only in the page’s memory. It isn’t in a cookie or saved in your browser, and you get a new one each
          time you load the site, so it can’t show who you are or that you came back. We never count your name, amounts,
          questions or files, or save your internet address with a visit. The random number is deleted within three minutes of you
          leaving. The totals, such as views for each page, are deleted after 14 days.
        </p>
        <p>
          We also count how many questions and other requests go to Sarvam AI, how long they take, how much they use and whether they
          fail. Those totals never include what was asked, and are deleted after 14 days too.
        </p>
        <p>
          If your browser has Do Not Track or Global Privacy Control switched on, it sends nothing for counting visits, and
          everything else works the same.
        </p>
        <h2>Deleting everything</h2>
        <p>
          Choose “Sample data” or “My numbers” at the top, then “Start again with sample data”. Clearing this site’s data in your browser also removes
          everything.
        </p>
        <h2>What we don’t do</h2>
        <p>
          There are no ads, no accounts and no trackers that follow you or work out who you are. Nobody else counts your visits: there
          are no analytics from other companies. We’ll update this page before that changes.
        </p>
      </main>
    </>
  );
}
