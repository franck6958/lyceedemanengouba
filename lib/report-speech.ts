import type { CouncilField } from "./report-card-fields";
import { type MentionLang, mentionForAverage } from "./mentions";

/** What the story of a term and its reading aloud are made of. */
export type TermSummary = {
  firstName: string;
  className: string;
  termName: string;
  average: number;
  rank: number | null;
  classSize: number;
  classAverage: number | null;
  /** Compared with the term before, or between the sequences of the first one. */
  progress: { since: "term" | "sequence"; from: number; to: number } | null;
  /** Best first; only those with a grade. */
  subjects: { nameFr: string; nameEn: string; average: number }[];
  /** Hours typed on the report card, otherwise days of the register. */
  absences: {
    unit: "hours" | "days";
    count: number;
    unjustified: number;
    /** False when only the total of the year is known. */
    inTerm: boolean;
  };
  lates: { count: number; inTerm: boolean };
  council: CouncilField[];
  remark: string | null;
  /** Remarks are written in the language of the section. */
  remarkLang: MentionLang;
  /** End-of-year decision, in both languages; only on the last term. */
  decision: { fr: string; en: string } | null;
};

export type Sentence = { text: string; lang: MentionLang };

const PASS = 10;
const STRONG = 12;
const NAMED = 3;
/** A smaller move says nothing about the work done. */
export const STEADY = 0.25;

export function trendOf({ from, to }: { from: number; to: number }) {
  const change = to - from;
  return change >= STEADY ? "up" : change <= -STEADY ? "down" : "steady";
}

/** 13.5 → "13,5" in French. */
function figure(value: number, lang: MentionLang) {
  const text = String(Number(value.toFixed(2)));
  return lang === "en" ? text : text.replace(".", ",");
}

function list(items: string[], lang: MentionLang) {
  const and = lang === "en" ? " and " : " et ";
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")}${and}${items[items.length - 1]}`;
}

function ordinal(n: number, lang: MentionLang) {
  if (lang === "fr") return n === 1 ? "1re" : `${n}e`;
  const tens = n % 100;
  const suffix =
    tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

/** "d'Awa", "de Paul" */
const of = (name: string) =>
  /^[aeiouyàâäéèêëîïôöùûü]/i.test(name) ? `d'${name}` : `de ${name}`;

const COUNCIL: Record<CouncilField, Record<MentionLang, string>> = {
  congratulations: {
    fr: "Le conseil de classe adresse ses félicitations.",
    en: "The class council sends its congratulations.",
  },
  encouragements: {
    fr: "Le conseil de classe adresse ses encouragements.",
    en: "The class council sends its encouragement.",
  },
  honourRoll: {
    fr: "Le conseil accorde le tableau d'honneur.",
    en: "The council grants a place on the roll of honour.",
  },
  conductWarning: {
    fr: "Le conseil donne un avertissement pour la conduite.",
    en: "The council gives a warning about conduct.",
  },
  conductBlame: {
    fr: "Le conseil donne un blâme pour la conduite.",
    en: "The council gives a reprimand about conduct.",
  },
  workBlame: {
    fr: "Le conseil donne un blâme pour le travail.",
    en: "The council gives a reprimand about work.",
  },
};

/** The report card explained in plain sentences, for a parent who listens. */
export function explainReport(s: TermSummary, lang: MentionLang): Sentence[] {
  const fr = lang === "fr";
  const n = (value: number) => figure(value, lang);
  const out: Sentence[] = [];
  const say = (french: string, english: string) =>
    out.push({ text: fr ? french : english, lang });

  say(
    `Voici le bulletin ${of(s.firstName)}, classe de ${s.className}, ${s.termName}.`,
    `Here is the report card of ${s.firstName}, class ${s.className}, ${s.termName}.`
  );

  const mention = mentionForAverage(s.average, lang)!.toLowerCase();
  say(
    `La moyenne générale est de ${n(s.average)} sur 20, avec la mention ${mention}.`,
    `The overall average is ${n(s.average)} out of 20, which is graded ${mention}.`
  );
  if (s.average < PASS) {
    const missing = n(PASS - s.average);
    say(
      `Il faut au moins 10 sur 20 : il manque ${missing} ${PASS - s.average >= 2 ? "points" : "point"}.`,
      `At least 10 out of 20 is needed: ${missing} ${PASS - s.average === 1 ? "point is" : "points are"} missing.`
    );
  }
  if (s.rank !== null) {
    say(
      `${s.firstName} occupe la ${ordinal(s.rank, lang)} place sur ${s.classSize} élèves.`,
      `${s.firstName} is ${ordinal(s.rank, lang)} out of ${s.classSize} students.`
    );
  }
  if (s.classAverage !== null) {
    const above = s.average >= s.classAverage;
    say(
      `La moyenne de la classe est de ${n(s.classAverage)} : ${s.firstName} est ${above ? "au-dessus" : "en dessous"}.`,
      `The class average is ${n(s.classAverage)}: ${s.firstName} is ${above ? "above" : "below"} it.`
    );
  }

  if (s.progress) {
    const trend = trendOf(s.progress);
    const from = n(s.progress.from);
    const to = n(s.progress.to);
    const since = s.progress.since === "term";
    if (trend === "steady") {
      say(
        `Les résultats sont stables par rapport ${since ? "au trimestre" : "à la séquence"} d'avant.`,
        `Results are steady compared with the ${since ? "term" : "sequence"} before.`
      );
    } else {
      say(
        `${trend === "up" ? "Il y a du progrès" : "Les résultats ont baissé"} : la moyenne passe de ${from} à ${to} depuis ${since ? "le trimestre" : "la séquence"} d'avant.`,
        `${trend === "up" ? "There is progress" : "Results have dropped"}: the average went from ${from} to ${to} since the ${since ? "term" : "sequence"} before.`
      );
    }
  }

  const named = (subjects: TermSummary["subjects"]) =>
    list(
      subjects.map(
        (x) =>
          `${fr ? x.nameFr : x.nameEn}, ${n(x.average)} ${fr ? "sur" : "out of"} 20`
      ),
      lang
    );
  const strong = s.subjects.filter((x) => x.average >= STRONG).slice(0, NAMED);
  const weak = s.subjects
    .filter((x) => x.average < PASS)
    .reverse()
    .slice(0, NAMED);
  if (strong.length > 0) {
    say(
      `${strong.length > 1 ? "Les points forts sont" : "Le point fort est"} : ${named(strong)}.`,
      `${strong.length > 1 ? "The strong subjects are" : "The strong subject is"}: ${named(strong)}.`
    );
  }
  if (weak.length > 0) {
    say(
      `Il faut travailler davantage : ${named(weak)}.`,
      `More work is needed in: ${named(weak)}.`
    );
  } else {
    say(
      "Toutes les matières notées ont la moyenne.",
      "Every graded subject has a pass mark."
    );
  }

  const { unit, count, unjustified, inTerm } = s.absences;
  const when = (term: boolean) =>
    fr ? (term ? "ce trimestre" : "cette année") : term ? "this term" : "this year";
  if (count === 0) {
    say(`Aucune absence ${when(inTerm)}.`, `No absence ${when(inTerm)}.`);
  } else {
    const plural = count >= 2 ? "s" : "";
    const frUnit = unit === "hours" ? "heure" : "jour";
    const enUnit = (unit === "hours" ? "hour" : "day") + (count === 1 ? "" : "s");
    say(
      `Il y a ${n(count)} ${frUnit}${plural} d'absence ${when(inTerm)}${unjustified > 0 ? `, dont ${n(unjustified)} sans justification` : ", avec justification"}.`,
      `There ${count === 1 ? "is" : "are"} ${n(count)} ${enUnit} of absence ${when(inTerm)}${unjustified > 0 ? `, ${n(unjustified)} of them unjustified` : ", all justified"}.`
    );
  }
  if (s.lates.count > 0) {
    say(
      `Il y a aussi ${s.lates.count} ${s.lates.count > 1 ? "retards" : "retard"} ${when(s.lates.inTerm)}.`,
      `There ${s.lates.count === 1 ? "was" : "were"} also ${s.lates.count} late ${s.lates.count === 1 ? "arrival" : "arrivals"} ${when(s.lates.inTerm)}.`
    );
  }

  for (const field of s.council) out.push({ text: COUNCIL[field][lang], lang });
  if (s.remark) {
    say("Voici le mot du conseil de classe.", "Here is the word of the class council.");
    out.push({ text: s.remark, lang: s.remarkLang });
  }
  if (s.decision) {
    say(
      `Décision de fin d'année : ${s.decision.fr}.`,
      `End-of-year decision: ${s.decision.en}.`
    );
  }
  say(
    "Pour toute question, écrivez au lycée depuis la messagerie.",
    "If you have any question, write to the school from the messages page."
  );
  return out;
}
