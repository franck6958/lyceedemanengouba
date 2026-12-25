import type { CouncilField } from "@/lib/report-card-fields";

/**
 * Every sentence the class council's remark is made of. Change the wording
 * here and nowhere else.
 *
 * A remark is printed in the language of the class: French for the
 * francophone section, English for the anglophone one. It holds at most
 * REMARK_MAX_LENGTH characters, which `npm test` checks.
 */

export type RemarkLang = "fr" | "en";

export const REMARK_MAX_LENGTH = 500;

/** The best subject is named from this average up, the weakest below that one. */
export const STRONG_FROM = 12;
export const WEAK_BELOW = 10;

type Messages = {
  /** One message per decision. `also` replaces `text` when a stronger decision
   *  of the same kind already opens the remark, so nothing is said twice. */
  decisions: Record<CouncilField, { text: string; also?: string }>;
  /** Without any decision: lowest average for each sentence, best first. */
  results: [number, string][];
  strong: (subject: string) => string;
  weak: (subject: string) => string;
};

export const COUNCIL_MESSAGES: Record<RemarkLang, Messages> = {
  fr: {
    decisions: {
      workBlame: {
        text: "Le travail fourni est très insuffisant. Le conseil attend une reprise sérieuse et immédiate des efforts.",
      },
      conductWarning: {
        text: "Le comportement appelle une mise en garde. Une attitude plus respectueuse du règlement est attendue.",
        also: "Une attitude plus respectueuse du règlement est attendue.",
      },
      conductBlame: {
        text: "Le comportement observé est inacceptable. Un changement d'attitude immédiat et durable est exigé.",
      },
      honourRoll: {
        text: "Résultats satisfaisants et travail sérieux, qui justifient l'inscription au tableau d'honneur. Poursuivez ainsi.",
        also: "Le travail justifie l'inscription au tableau d'honneur.",
      },
      encouragements: {
        text: "Des efforts réels et un engagement appréciable. Le conseil encourage à persévérer pour progresser davantage.",
        also: "Le conseil encourage à persévérer pour progresser davantage.",
      },
      congratulations: {
        text: "Excellents résultats et travail remarquable. Le conseil adresse ses félicitations et invite à maintenir ce niveau.",
      },
    },
    results: [
      [16, "Excellent trimestre. Continuez ainsi."],
      [14, "Très bon trimestre, travail sérieux et régulier."],
      [12, "Bon trimestre. Poursuivez vos efforts."],
      [10, "Trimestre satisfaisant, mais des progrès restent possibles."],
      [8, "Résultats insuffisants. Un travail plus régulier est nécessaire."],
      [0, "Résultats très faibles. Un sérieux redressement est attendu."],
    ],
    strong: (subject) => `Point fort : ${subject}.`,
    weak: (subject) => `À renforcer : ${subject}.`,
  },
  en: {
    decisions: {
      workBlame: {
        text: "The work done is far below what is expected. The council expects a serious and immediate return to effort.",
      },
      conductWarning: {
        text: "Conduct calls for a formal warning. Greater respect for the school rules is expected.",
        also: "Greater respect for the school rules is expected.",
      },
      conductBlame: {
        text: "The conduct observed is unacceptable. An immediate and lasting change of attitude is required.",
      },
      honourRoll: {
        text: "Satisfactory results and serious work, which earn a place on the honour roll. Keep it up.",
        also: "This work earns a place on the honour roll.",
      },
      encouragements: {
        text: "Real effort and commendable commitment. The council encourages perseverance to make further progress.",
        also: "The council encourages perseverance to make further progress.",
      },
      congratulations: {
        text: "Excellent results and outstanding work. The council offers its congratulations and invites the student to maintain this level.",
      },
    },
    results: [
      [16, "Excellent term. Keep it up."],
      [14, "Very good term, serious and steady work."],
      [12, "Good term. Keep up the effort."],
      [10, "Satisfactory term, but there is room for progress."],
      [8, "Insufficient results. More regular work is needed."],
      [0, "Very weak results. A serious improvement is expected."],
    ],
    strong: (subject) => `Strong subject: ${subject}.`,
    weak: (subject) => `To improve: ${subject}.`,
  },
};
