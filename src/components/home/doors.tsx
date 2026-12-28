import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { formatDate, type Language, type TextKey } from "@/i18n";
import { SHOWN_ROLES, type ShownRole } from "@/lib/money/roles";
import { BUSINESS_PAYROLL_DATE } from "@/lib/money/samples";
import business from "../../../public/home/door-business.webp";
import delivery from "../../../public/home/door-delivery.webp";
import me from "../../../public/home/door-me.webp";
import { PEOPLE, PersonIcon } from "../app/mode-switch";
import { switchRole, useOwnNumbers } from "../app/store";
import type { AppView } from "../app/use-app";
import "./doors.css";

const DOORS: Record<ShownRole, { picture: StaticImageData; asks: TextKey; ownAsks: TextKey; opens: TextKey; page: string }> = {
  me: { picture: me, asks: "homeAskPhone", ownAsks: "homeAskPhone", opens: "homeOpensMe", page: "/today" },
  delivery: { picture: delivery, asks: "homeAskDelivery", ownAsks: "homeAskDelivery", opens: "homeOpensDelivery", page: "/today" },
  business: { picture: business, asks: "homeAskFriday", ownAsks: "homeAskEveryone", opens: "homeOpensBusiness", page: "/dispatch" },
};

/** Three people to choose from. Each door opens the pages with that person's money, or with the reader's own numbers. */
export function Doors({ t, language, onOwn }: {
  t: AppView["t"];
  language: Language;
  /** Missing for a shop, whose numbers don't fit the form. */
  onOwn?: () => void;
}) {
  const isOwn = useOwnNumbers();
  return (
    <section className="doors" aria-labelledby="doors-title">
      <div className="doors-head">
        <h2 id="doors-title" className="home-title">{t("homeWhoTitle")}</h2>
        <p className="home-lead">{t("homeWhoLine")}</p>
      </div>
      {onOwn && <button type="button" className="station-button doors-own" onClick={onOwn}>{t("own")}</button>}
      <ul className="doors-row">
        {SHOWN_ROLES.map((role) => {
          const { picture, asks, ownAsks, opens, page } = DOORS[role];
          const own = isOwn(role);
          return (
            <li key={role}>
              <Link className="door" href={page} onClick={() => switchRole(role)}>
                <Image className="door-picture" src={picture} alt="" sizes="(max-width: 659px) 180px, 45vw" />
                <span className="door-name">
                  <PersonIcon role={role} size={32} />
                  <h3>{t(own ? "myNumbers" : PEOPLE[role].person)}</h3>
                  <span>{t(PEOPLE[role].type)}</span>
                </span>
                <span className="door-asks">“{t(own ? ownAsks : asks, { d: formatDate(BUSINESS_PAYROLL_DATE, language, { day: "numeric", month: "long" }) })}”</span>
                <span className="door-opens">
                  <span>{t(own ? "homeOpensOwn" : opens)}</span>
                  <i aria-hidden="true"><HugeiconsIcon icon={ArrowRight02Icon} size={28} strokeWidth={2.5} /></i>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
