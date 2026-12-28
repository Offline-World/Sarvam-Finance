import dynamic from "next/dynamic";

/** Dialogs whose code is fetched when they are first opened, not with the page. */
export const OwnNumbers = dynamic(() => import("./own-numbers").then((module) => module.OwnNumbers), { ssr: false });
export const Priya = dynamic(() => import("../priya/priya").then((module) => module.Priya), { ssr: false });
