import type { ReactNode } from "react";
import { SHOWN_ROLES } from "@/lib/money/roles";
import { PAGES, type Check, type Counts, type ModelUse, type Status } from "@/status/shared";
import { Icon } from "../app/ui";
import { ago, CALL_NAMES, count, exactTimeOf, nameOf, PAGE_NAMES, reasonFor, ROLE_NAMES, rupees, seconds, whenOf } from "./words";

function Panel({ title, about, wide, children }: { title: string; about?: string; wide?: boolean; children: ReactNode }) {
  return (
    <section className={`panel is-padded status-panel${wide ? " is-wide" : ""}`}>
      <h2>{title}</h2>
      {about && <p className="muted">{about}</p>}
      {children}
    </section>
  );
}

/** `words` is for a table of sentences, which line up on the left and may wrap. */
function Table({ name, head, words, children }: { name: string; head: string[]; words?: boolean; children: ReactNode }) {
  return (
    <div className={`status-scroll${words ? " is-words" : ""}`} tabIndex={0} role="region" aria-label={name}>
      <table>
        <thead>
          <tr>
            {head.map((title) => (
              <th key={title} scope="col">{title}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Models({ counts: { models } }: { counts: Counts }) {
  const total = (name: Exclude<keyof ModelUse, "model">) => models.reduce((sum, row) => sum + (row[name] ?? 0), 0);
  return (
    <Panel wide title="Tokens by model, today" about="One question can call a model several times. Rupees are worked out from the tokens, with GST.">
      {models.length === 0 ? (
        <p>No model has been called in the last 14 days.</p>
      ) : (
        <Table name="Tokens by model" head={["Model", "Tokens in", "Tokens out", "Cost", "Answered", "Failed", "Tokens, 14 days"]}>
          {models.map((row) => (
            <tr key={row.model}>
              <th scope="row">{row.model}</th>
              <td>{count(row.input)}</td>
              <td>{count(row.output)}</td>
              <td>{row.rupees === null ? "No price" : rupees(row.rupees)}</td>
              <td>{count(row.answered)}</td>
              <td className={row.failed ? "is-bad" : undefined}>{count(row.failed)}</td>
              <td>{count(row.tokensAllDays)}</td>
            </tr>
          ))}
          <tr className="is-total">
            <th scope="row">All models</th>
            <td>{count(total("input"))}</td>
            <td>{count(total("output"))}</td>
            <td>{rupees(total("rupees"))}</td>
            <td>{count(total("answered"))}</td>
            <td>{count(total("failed"))}</td>
            <td>{count(total("tokensAllDays"))}</td>
          </tr>
        </Table>
      )}
    </Panel>
  );
}

export function Calls({ counts: { calls } }: { counts: Counts }) {
  return (
    <Panel title="Voice, translation and papers, today" about="These are paid for by length or by page, not in tokens.">
      <Table name="Voice, translation and papers" head={["Call", "Worked", "Failed", "Usual wait", "14 days"]}>
        {calls.map((row) => (
          <tr key={row.call}>
            <th scope="row">{CALL_NAMES[row.call]}</th>
            <td>{count(row.answered)}</td>
            <td className={row.failed ? "is-bad" : undefined}>{count(row.failed)}</td>
            <td>{row.seconds === null ? "None yet" : seconds(row.seconds)}</td>
            <td>{count(row.allDays)}</td>
          </tr>
        ))}
      </Table>
    </Panel>
  );
}

export function OpenTabs({ counts: { tabs, viewsByPage } }: { counts: Counts }) {
  const rows = PAGES.map((page) => ({ page, views: viewsByPage[page] ?? 0, open: SHOWN_ROLES.map((role) => tabs.find((tab) => tab.page === page && tab.role === role)?.tabs ?? 0) }))
    .filter(({ views, open }) => views > 0 || open.some(Boolean));
  return (
    <Panel title="Open tabs by page" about="Me is also where everyone starts, before they choose.">
      {rows.length === 0 ? (
        <p>No visits have been counted today.</p>
      ) : (
        <Table name="Open tabs by page" head={["Page", ...SHOWN_ROLES.map((role) => ROLE_NAMES[role]), "Views today"]}>
          {rows.map(({ page, views, open }) => (
            <tr key={page}>
              <th scope="row">{PAGE_NAMES[page]}</th>
              {open.map((tabs, i) => (
                <td key={SHOWN_ROLES[i]} className={tabs ? undefined : "is-quiet"}>{count(tabs)}</td>
              ))}
              <td>{count(views)}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

/** Good or bad is always an icon and a word, never colour alone. */
function Result({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <b className={`status-result ${ok ? "is-good" : "is-bad"}`}>
      <Icon name={ok ? "safe" : "unsafe"} size={18} />
      {children}
    </b>
  );
}

function CheckRow({ name, check, now }: { name: string; check: Check; now: number }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        <Result ok={check.ok}>{check.ok ? `Working, ${count(check.ms)} ms` : "Not working"}</Result>
        <small>{check.detail} Checked {ago(now - check.at)}.</small>
      </dd>
    </div>
  );
}

export function Health({ status: { checks, live, site } }: { status: Status }) {
  const facts = [["Published version", site.deployment], ["Commit", site.commit], ["Region", site.region], ["Environment", site.environment]] as const;
  return (
    <Panel title="Health">
      <dl className="status-facts">
        <CheckRow name="Redis" check={checks.redis} now={site.time} />
        <CheckRow name="MCP server" check={checks.mcp} now={site.time} />
        <div>
          <dt>Live AI</dt>
          <dd>
            <Result ok={live}>{live ? "Switched on" : "Switched off"}</Result>
            <small>This reads the switch. It never makes a paid call to test it.</small>
          </dd>
        </div>
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value ?? <span className="muted">Not given by the server</span>}</dd>
          </div>
        ))}
        <div>
          <dt>Server time</dt>
          <dd>{exactTimeOf(site.time)}</dd>
        </div>
      </dl>
    </Panel>
  );
}

export function Failures({ counts: { failures } }: { counts: Counts }) {
  return (
    <Panel title="Recent AI failures" about="The last ten. One failed call can still end in an answer, because a second model takes over.">
      {failures.length === 0 ? (
        <p>None in the last 14 days.</p>
      ) : (
        <Table words name="Recent AI failures" head={["When", "What", "Why"]}>
          {failures.map(({ at, what, code }, i) => (
            <tr key={`${at}-${i}`}>
              <th scope="row">{whenOf(at)}</th>
              <td>{nameOf(what)}</td>
              <td>
                {reasonFor(code)}
                <small>{code.replaceAll("_", " ")}</small>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}
