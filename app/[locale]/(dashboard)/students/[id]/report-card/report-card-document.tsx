import {
  Document,
  Image as Picture,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import { PdfQr } from "@/components/pdf-qr";
import type { ReportCardData, ReportCardGroup } from "@/lib/report-card";
import { mentionForAverage } from "@/lib/mentions";
import type { SchoolMarks } from "@/lib/signatures";
import { SCHOOL } from "@/lib/school";
import { SchoolEmblem } from "./school-emblem";

type Lang = "fr" | "en";

const LABELS = {
  fr: {
    title: "BULLETIN DE NOTES",
    class: "CLASSE",
    enrolled: "EFFECTIF",
    report: "BULLETIN",
    repeater: "REDOUBLANT",
    year: "ANNEE SCOLAIRE",
    matricule: "MATRICULE",
    name: "NOMS ET PRENOMS",
    birth: "DATE ET LIEU\nDE NAISSANCE",
    at: "A",
    sex: "SEXE",
    male: "Masculin",
    female: "Féminin",
    classMaster: "Prof.Principal",
    subjects: "MATIERES",
    seq: "SEQ",
    mark: "NOTE /20",
    coef: "COEF",
    points: "N x C",
    rank: "RANG",
    mention: "MENTION",
    teacher: "ENSEIGNANT ET SIGNATURE",
    group: "Groupe",
    total: "TOTAL",
    seqRecap: "RAPPEL SEQUENCES",
    seqAverage: "MOYENNE SEQ.",
    termRecap: "RAPPEL TRIMESTRES",
    termAverage: "MOYENNE TRIM.",
    annualAverage: "MOY. ANNUELLE",
    annualRank: "RANG ANNUEL",
    work: "TRAVAIL",
    totalPoints: "TOTAL POINTS",
    totalCoef: "TOTAL COEF",
    average: "MOY.",
    classAverage: "MOY. CLASSE",
    passCount: "NBRE MOYENNE",
    best: "MOY. PREMIER",
    lowest: "MOY. DERNIER",
    conductTerm: "CONDUITE",
    conduct: "CONDUITE (année)",
    absences: "ABS. TOTALES",
    unjustified: "ABS. NON JUST.",
    detentions: "CONSIGNES",
    exclusions: "EXCLUSIONS",
    detentionHours: "CONSIGNES (Hrs)",
    exclusionDays: "EXCLUSIONS (Jrs)",
    hours: "Heure(s)",
    days: "Jour(s)",
    council: "CONSEIL DE CLASSE",
    councilItems: [
      "BLAME TRAVAIL",
      "AVERTS CONDUITE",
      "BLAME CONDUITE",
      "TABLEAU D'HONNEUR",
      "ENCOURAGEMENTS",
      "FELICITATIONS",
    ],
    remarks: "OBSERVATIONS DU CONSEIL DE CLASSE",
    decision: "Décision",
    visa: "VISA DU CHEF D'ETABLISSEMENT",
    head: "LE PROVISEUR",
    on: "le",
    scan: "Scannez pour vérifier",
    parents: "SIGNATURE DES PARENTS:",
    claims:
      "Les requêtes sont recevables une (01) semaine au plus tard après la remise des bulletins",
    yes: "OUI",
    no: "NON",
  },
  en: {
    title: "REPORT CARD",
    class: "CLASS",
    enrolled: "ENROLMENT",
    report: "REPORT",
    repeater: "REPEATER",
    year: "SCHOOL YEAR",
    matricule: "STUDENT ID",
    name: "FULL NAME",
    birth: "DATE AND PLACE\nOF BIRTH",
    at: "AT",
    sex: "SEX",
    male: "Male",
    female: "Female",
    classMaster: "Class master",
    subjects: "SUBJECTS",
    seq: "SEQ",
    mark: "MARK /20",
    coef: "COEF",
    points: "M x C",
    rank: "RANK",
    mention: "REMARK",
    teacher: "TEACHER AND SIGNATURE",
    group: "Group",
    total: "TOTAL",
    seqRecap: "SEQUENCE SUMMARY",
    seqAverage: "AVERAGE SEQ.",
    termRecap: "TERM SUMMARY",
    termAverage: "AVERAGE TERM",
    annualAverage: "ANNUAL AVG.",
    annualRank: "ANNUAL RANK",
    work: "WORK",
    totalPoints: "TOTAL POINTS",
    totalCoef: "TOTAL COEF",
    average: "AVERAGE",
    classAverage: "CLASS AVG.",
    passCount: "NO. PASSED",
    best: "HIGHEST AVG.",
    lowest: "LOWEST AVG.",
    conductTerm: "CONDUCT",
    conduct: "CONDUCT (year)",
    absences: "TOTAL ABSENCES",
    unjustified: "UNJUSTIFIED",
    detentions: "DETENTIONS",
    exclusions: "SUSPENSIONS",
    detentionHours: "DETENTIONS (Hrs)",
    exclusionDays: "SUSPENSIONS (Days)",
    hours: "hour(s)",
    days: "day(s)",
    council: "CLASS COUNCIL",
    councilItems: [
      "WORK WARNING",
      "CONDUCT WARNING",
      "CONDUCT BLAME",
      "HONOUR ROLL",
      "ENCOURAGEMENTS",
      "CONGRATULATIONS",
    ],
    remarks: "CLASS COUNCIL REMARKS",
    decision: "Decision",
    visa: "PRINCIPAL'S VISA",
    head: "THE PRINCIPAL",
    on: "",
    scan: "Scan to check",
    parents: "PARENTS' SIGNATURE:",
    claims:
      "Complaints are accepted no later than one (01) week after report cards are issued.",
    yes: "YES",
    no: "NO",
  },
};

const LINE = "#222222";
const SHADE = "#d9d9d9";

const s = StyleSheet.create({
  page: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    fontSize: 7.5,
    fontFamily: "Helvetica",
    color: "#111111",
  },
  row: { flexDirection: "row" },
  bold: { fontFamily: "Helvetica-Bold" },
  official: {
    width: 220,
    fontFamily: "Times-Bold",
    fontSize: 8,
    textAlign: "center",
    lineHeight: 1.25,
  },
  title: {
    marginTop: 8,
    fontFamily: "Helvetica-Bold",
    fontSize: 15,
    textAlign: "center",
  },
  term: {
    marginTop: 3,
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    textAlign: "center",
  },
  note: { marginTop: 3, fontSize: 7.5, textAlign: "center" },
  infoBox: {
    flexDirection: "row",
    marginTop: 7,
    marginBottom: 6,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderWidth: 1.2,
    borderColor: LINE,
    borderRadius: 5,
  },
  infoLine: { flexDirection: "row", marginVertical: 1.5 },
  box: { borderWidth: 1, borderColor: LINE },
  cell: {
    justifyContent: "center",
    paddingHorizontal: 3,
    borderRightWidth: 0.7,
    borderColor: LINE,
  },
  last: { borderRightWidth: 0 },
  center: { textAlign: "center" },
  right: { textAlign: "right" },
  under: { borderBottomWidth: 0.7, borderColor: LINE },
  blockTitle: {
    height: 17,
    justifyContent: "center",
    borderBottomWidth: 0.7,
    borderColor: LINE,
  },
});

const COLUMNS = {
  sequences: 62,
  mark: 36,
  coef: 30,
  points: 38,
  rank: 28,
  mention: 58,
  teacher: 138,
};

export type ReportCardDocumentProps = {
  lang: Lang;
  studentName: string;
  matricule: string;
  gender: string | null;
  dob: string;
  pob: string | null;
  className: string;
  repeater: boolean;
  schoolYearLabel: string;
  data: ReportCardData;
  mainTeacher: string;
  /** In the order of COUNCIL_FIELDS; null prints an empty box. */
  council: (boolean | null)[];
  /** In the order of CONDUCT_FIELDS; null when nothing was recorded for the
   *  term, in which case the year's attendance register is used. */
  conduct: (number | null)[] | null;
  absencesTotal: number;
  absencesUnjustified: number;
  detentions: number;
  exclusions: number;
  remark: string | null;
  decision: string | null;
  issuedAt: string;
  /** What the QR code opens, to check the report card against the records. */
  checkUrl: string;
  bulletinHeader: string | null;
  bulletinFooter: string | null;
};

type Marks = {
  /** By staff record. */
  signatures: Map<string, Buffer>;
  /** The school's: empty for those who may not use them. */
  stamps: SchoolMarks;
};

/** Room under the principal's signature for their other stamps. */
const OTHERS = 30;

function ReportCardPage(props: ReportCardDocumentProps & Marks) {
  const { lang, data } = props;
  const t = LABELS[lang];
  const { seal, signature, others } = props.stamps;
  const num = (n: number | null) =>
    n === null ? "" : n.toFixed(2).replace(".", lang === "fr" ? "," : ".");
  const remarkFor = (n: number | null) => mentionForAverage(n, lang) ?? "";

  // Rows shrink so that even a long subject list stays on a single page.
  const rowCount = data.groups.reduce((n, g) => n + g.rows.length + 1, 0);
  // Signatures need some height, when the list leaves room for it.
  const tallest = props.signatures.size > 0 ? 21 : 16;
  const listHeight = others.length > 0 ? 295 - OTHERS : 295;
  const rowHeight = Math.max(8, Math.min(tallest, listHeight / Math.max(rowCount, 1)));
  const rowFont = rowHeight < 11 ? 6 : 7.5;
  const seqWidth = COLUMNS.sequences / Math.max(data.sequences.length, 1);
  const seqWeight =
    data.sequences.length > 0
      ? `${Math.round(100 / data.sequences.length)} %`
      : "";

  const resultCells = (v: {
    scores: (number | null)[];
    average: number | null;
    coefficient: number;
    points: number | null;
    rank: string;
    teacher: string;
    signatures?: Buffer[];
  }) => (
    <>
      {v.scores.map((score, i) => (
        <View key={i} style={[s.cell, { width: seqWidth, paddingHorizontal: 1 }]}>
          <Text style={s.center}>{num(score)}</Text>
        </View>
      ))}
      <View style={[s.cell, { width: COLUMNS.mark }]}>
        <Text style={[s.center, s.bold]}>{num(v.average)}</Text>
      </View>
      <View style={[s.cell, { width: COLUMNS.coef }]}>
        <Text style={s.center}>{num(v.coefficient)}</Text>
      </View>
      <View style={[s.cell, { width: COLUMNS.points }]}>
        <Text style={s.center}>{num(v.points)}</Text>
      </View>
      <View style={[s.cell, { width: COLUMNS.rank }]}>
        <Text style={s.center}>{v.rank}</Text>
      </View>
      <View style={[s.cell, { width: COLUMNS.mention }]}>
        <Text>{remarkFor(v.average)}</Text>
      </View>
      <View
        style={[
          s.cell,
          s.last,
          s.row,
          {
            width: COLUMNS.teacher,
            alignItems: "center",
            justifyContent: "flex-start",
          },
        ]}
      >
        <Text
          style={{ flex: 1, maxLines: 1, textOverflow: "ellipsis", fontSize: 6.5 }}
        >
          {v.teacher}
        </Text>
        {v.signatures?.map((data, i) => (
          <Picture
            key={i}
            src={{ data, format: "png" }}
            style={{
              width: v.signatures!.length > 1 ? 30 : 56,
              height: rowHeight - 1.5,
              marginLeft: 2,
              objectFit: "contain",
            }}
          />
        ))}
      </View>
    </>
  );

  const renderGroup = (group: ReportCardGroup, index: number) => (
    <View key={index}>
      {group.rows.map((r) => (
        <View
          key={r.subjectId}
          style={[s.row, s.under, { height: rowHeight, fontSize: rowFont }]}
        >
          <View style={[s.cell, { flex: 1 }]}>
            <Text style={{ maxLines: 1, textOverflow: "ellipsis" }}>
              {(lang === "en" ? r.nameEn : r.nameFr).toUpperCase()}
            </Text>
          </View>
          {resultCells({
            scores: r.scores,
            average: r.average,
            coefficient: r.coefficient,
            points: r.average !== null ? r.average * r.coefficient : null,
            rank: r.rank !== null ? String(r.rank) : "",
            teacher: r.teachers.join(", "),
            // Nobody has signed for a subject without a mark.
            signatures:
              r.average === null
                ? []
                : r.teacherIds
                    .flatMap((id) => props.signatures.get(id) ?? [])
                    .slice(0, 2),
          })}
        </View>
      ))}
      <View
        style={[
          s.row,
          s.under,
          s.bold,
          { height: rowHeight, fontSize: rowFont, backgroundColor: SHADE },
        ]}
      >
        <View
          style={[
            s.cell,
            s.row,
            { flex: 1, justifyContent: "space-between", alignItems: "center" },
          ]}
        >
          <Text>
            {t.group} {index + 1}
          </Text>
          <Text>{t.total}</Text>
        </View>
        {resultCells({
          scores: group.sequenceAverages,
          average: group.average,
          coefficient: group.coefficientTotal,
          points: group.average !== null ? group.pointsTotal : null,
          rank: "",
          teacher: "",
        })}
      </View>
    </View>
  );

  const line = (
    label: string,
    value: string,
    valueWidth: number,
    strong = false
  ) => (
    <View key={label} style={[s.row, s.under, { height: 16 }]}>
      <View style={[s.cell, { flex: 1 }]}>
        <Text style={{ fontSize: 7 }}>{label}</Text>
      </View>
      <View style={[s.cell, s.last, { width: valueWidth }]}>
        <Text style={[s.center, s.bold, strong ? { fontSize: 8.5 } : {}]}>
          {value}
        </Text>
      </View>
    </View>
  );
  const blockTitle = (label: string) => (
    <View style={s.blockTitle}>
      <Text style={[s.center, s.bold, { fontSize: 7.5 }]}>{label}</Text>
    </View>
  );

  const withUnit = (value: number | null, unit: string) =>
    value === null ? "" : `${num(value)} ${unit}`;
  const conductLines: [string, string][] = props.conduct
    ? [
        [t.absences, withUnit(props.conduct[0], t.hours)],
        [t.unjustified, withUnit(props.conduct[1], t.hours)],
        [t.detentionHours, withUnit(props.conduct[2], t.hours)],
        [t.exclusionDays, withUnit(props.conduct[3], t.days)],
      ]
    : [
        [t.absences, `${props.absencesTotal} ${t.days}`],
        [t.unjustified, `${props.absencesUnjustified} ${t.days}`],
        [t.detentions, String(props.detentions)],
        [t.exclusions, String(props.exclusions)],
      ];

  // The four summary blocks share the same number of 16pt lines.
  const summaryLines = Math.max(6, data.sequenceRecap.length);
  const blank = (count: number) =>
    Array.from({ length: Math.max(0, count) }, (_, i) => (
      <View key={`blank-${i}`} style={[s.under, { height: 16 }]} />
    ));

  return (
    <Page size="A4" style={s.page}>
        <View style={[s.row, { justifyContent: "space-between" }]}>
          <View style={s.official}>
            <Text>REPUBLIQUE DU CAMEROUN</Text>
            <Text>Paix - Travail - Patrie</Text>
            <Text>MINISTERE DES ENSEIGNEMENTS SECONDAIRES</Text>
            <Text>DELEGATION REGIONALE DU {SCHOOL.region}</Text>
            <Text>DELEGATION DEPARTEMENTALE DU {SCHOOL.department}</Text>
            <Text>{SCHOOL.nameFr}</Text>
            <Text style={{ fontSize: 7 }}>{SCHOOL.contactFr}</Text>
          </View>
          <SchoolEmblem width={84} />
          <View style={s.official}>
            <Text>REPUBLIC OF CAMEROON</Text>
            <Text>Peace - Work - Fatherland</Text>
            <Text>MINISTRY OF SECONDARY EDUCATION</Text>
            <Text>REGIONAL DELEGATION OF {SCHOOL.region}</Text>
            <Text>DIVISIONAL DELEGATION OF {SCHOOL.department}</Text>
            <Text>{SCHOOL.nameEn}</Text>
            <Text style={{ fontSize: 7 }}>{SCHOOL.contactEn}</Text>
          </View>
        </View>

        <Text style={s.title}>{t.title}</Text>
        <Text style={s.term}>{data.termName}</Text>
        {props.bulletinHeader ? (
          <Text style={s.note}>{props.bulletinHeader}</Text>
        ) : null}

        <View style={s.infoBox}>
          {[
            [
              [t.class, props.className],
              [t.enrolled, String(data.classSize)],
            ],
            [
              [t.report, data.termName],
              [t.repeater, props.repeater ? t.yes : t.no],
            ],
            [
              [t.year, props.schoolYearLabel],
              [t.matricule, props.matricule],
            ],
          ].map((column, i) => (
            <View key={i} style={{ flex: 1 }}>
              {column.map(([label, value]) => (
                <View key={label} style={s.infoLine}>
                  <Text style={s.bold}>{label} : </Text>
                  <Text>{value}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>

        <View style={s.box}>
          <View style={[s.row, s.under, { height: 17 }]}>
            <View style={[s.cell, { width: 120 }]}>
              <Text style={s.bold}>{t.name}</Text>
            </View>
            <View style={[s.cell, s.last, { flex: 1 }]}>
              <Text style={[s.bold, { fontSize: 9 }]}>{props.studentName}</Text>
            </View>
          </View>
          <View style={[s.row, s.under, { height: 25 }]}>
            <View style={[s.cell, { width: 120 }]}>
              <Text style={[s.bold, s.center]}>{t.birth}</Text>
            </View>
            <View style={[s.cell, { width: 130 }]}>
              <Text style={s.center}>
                {props.dob}
                {props.pob ? `\n${t.at} ${props.pob.toUpperCase()}` : ""}
              </Text>
            </View>
            <View style={[s.cell, { width: 36 }]}>
              <Text style={[s.bold, s.center]}>{t.sex}</Text>
            </View>
            <View style={[s.cell, { width: 52 }]}>
              <Text style={s.center}>
                {props.gender === "M"
                  ? t.male
                  : props.gender === "F"
                    ? t.female
                    : ""}
              </Text>
            </View>
            <View style={[s.cell, { width: 66 }]}>
              <Text style={[s.bold, s.center]}>{t.classMaster}</Text>
            </View>
            <View style={[s.cell, s.last, { flex: 1 }]}>
              <Text style={[s.bold, { maxLines: 2, textOverflow: "ellipsis" }]}>
                {props.mainTeacher}
              </Text>
            </View>
          </View>

          <View style={[s.row, s.under, s.bold, { height: 26, fontSize: 7 }]}>
            <View style={[s.cell, { flex: 1 }]}>
              <Text>{t.subjects}</Text>
            </View>
            {data.sequences.map((_, i) => (
              <View
                key={i}
                style={[s.cell, { width: seqWidth, paddingHorizontal: 1 }]}
              >
                <Text style={[s.center, { fontSize: 6.5 }]}>
                  {t.seq} {i + 1 + data.sequenceOffset}
                  {"\n"}
                  {seqWeight}
                </Text>
              </View>
            ))}
            <View
              style={{
                width: COLUMNS.mark + COLUMNS.coef + COLUMNS.points,
                borderRightWidth: 0.7,
                borderColor: LINE,
              }}
            >
              <View style={[s.under, { height: 11, justifyContent: "center" }]}>
                <Text style={[s.center, { fontSize: 6.5 }]}>
                  {data.termName}
                </Text>
              </View>
              <View style={[s.row, { flex: 1, fontSize: 6 }]}>
                {(
                  [
                    [t.mark, COLUMNS.mark],
                    [t.coef, COLUMNS.coef],
                    [t.points, COLUMNS.points],
                  ] as const
                ).map(([label, width], i) => (
                  <View
                    key={label}
                    style={[
                      s.cell,
                      { width, paddingHorizontal: 1 },
                      i === 2 ? s.last : {},
                    ]}
                  >
                    <Text style={s.center}>{label}</Text>
                  </View>
                ))}
              </View>
            </View>
            {(
              [
                [t.rank, COLUMNS.rank],
                [t.mention, COLUMNS.mention],
                [t.teacher, COLUMNS.teacher],
              ] as const
            ).map(([label, width], i) => (
              <View
                key={label}
                style={[s.cell, { width }, i === 2 ? s.last : {}]}
              >
                <Text style={s.center}>{label}</Text>
              </View>
            ))}
          </View>

          {data.groups.map(renderGroup)}

          <View style={[s.row, { borderTopWidth: 0.6, borderColor: LINE }]}>
            <View style={{ width: 118, borderRightWidth: 0.7, borderColor: LINE }}>
              {blockTitle(t.seqRecap)}
              {data.sequenceRecap.map((v, i) =>
                line(`${t.seqAverage} ${i + 1}`, num(v), 36)
              )}
              {blank(summaryLines - data.sequenceRecap.length)}
            </View>
            <View style={{ width: 148, borderRightWidth: 0.7, borderColor: LINE }}>
              {blockTitle(`${t.work}   ${data.termName}`)}
              {line(
                t.totalPoints,
                data.average !== null ? num(data.pointsTotal) : "",
                54
              )}
              {line(t.totalCoef, num(data.coefficientTotal), 54)}
              {line(`${t.average} ${data.termName}`, num(data.average), 54, true)}
              {line(
                `${t.rank} ${data.termName}`,
                data.rank !== null ? `${data.rank} / ${data.classSize}` : "",
                54,
                true
              )}
              {line(t.classAverage, num(data.classAverage), 54)}
              {line(t.passCount, String(data.passCount), 54)}
              {blank(summaryLines - 6)}
            </View>
            <View style={{ width: 142, borderRightWidth: 0.7, borderColor: LINE }}>
              {blockTitle(
                props.conduct
                  ? `${t.conductTerm}   ${data.termName}`
                  : t.conduct
              )}
              {conductLines.map(([label, value]) => line(label, value, 58))}
              {line(t.best, num(data.best), 58)}
              {line(t.lowest, num(data.lowest), 58)}
              {blank(summaryLines - 6)}
            </View>
            <View style={{ flex: 1 }}>
              {blockTitle(t.council)}
              {t.councilItems.map((label, i) => {
                const decision = props.council[i];
                return line(
                  label,
                  decision === null ? "" : decision ? t.yes : t.no,
                  34
                );
              })}
              {blank(summaryLines - 6)}
            </View>
          </View>

          <View style={[s.row, { minHeight: 84 }]}>
            <View style={{ width: 118, borderRightWidth: 0.7, borderColor: LINE }}>
              {blockTitle(t.termRecap)}
              {data.termRecap.map((v, i) =>
                line(`${t.termAverage} ${i + 1}`, num(v), 36)
              )}
              {data.annual
                ? [
                    line(t.annualAverage, num(data.annual.average), 36),
                    line(
                      t.annualRank,
                      data.annual.rank !== null
                        ? `${data.annual.rank}/${data.annual.classSize}`
                        : "",
                      36
                    ),
                  ]
                : null}
            </View>
            <View style={{ width: 218, borderRightWidth: 0.7, borderColor: LINE }}>
              {blockTitle(t.remarks)}
              <View style={{ padding: 6 }}>
                <Text style={[s.center, s.bold, { fontSize: 8 }]}>
                  {props.remark ?? ""}
                </Text>
                {props.decision ? (
                  <Text style={[s.center, s.bold, { marginTop: 5, fontSize: 8 }]}>
                    {t.decision} : {props.decision}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <View style={[s.blockTitle, { backgroundColor: "#333333" }]}>
                <Text style={[s.center, s.bold, { color: "#ffffff" }]}>
                  {t.visa}
                </Text>
              </View>
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.center, { marginTop: 5 }]}>
                    {[SCHOOL.city + ",", t.on, props.issuedAt]
                      .filter(Boolean)
                      .join(" ")}
                  </Text>
                  <Text style={[s.center, { marginTop: 5 }]}>{t.head}</Text>
                  {(seal || signature) && (
                    <View
                      style={{
                        height: 44,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {seal && (
                        <Picture
                          src={{ data: seal, format: "png" }}
                          style={{ width: 46, height: 44, objectFit: "contain" }}
                        />
                      )}
                      {signature && (
                        // Over the edge of the seal, as by hand.
                        <Picture
                          src={{ data: signature, format: "png" }}
                          style={{
                            width: 74,
                            height: 38,
                            marginLeft: seal ? -10 : 0,
                            objectFit: "contain",
                          }}
                        />
                      )}
                    </View>
                  )}
                </View>
                <PdfQr url={props.checkUrl} caption={t.scan} size={58} />
              </View>
              {others.length > 0 && (
                <View
                  style={{
                    height: OTHERS,
                    paddingHorizontal: 4,
                    paddingBottom: 2,
                    flexDirection: "row",
                    justifyContent: "center",
                  }}
                >
                  {others.map((data, i) => (
                    <Picture
                      key={i}
                      src={{ data, format: "png" }}
                      style={{ flex: 1, height: OTHERS - 2, marginHorizontal: 2, objectFit: "contain" }}
                    />
                  ))}
                </View>
              )}
            </View>
          </View>
          <View
            style={{
              height: 26,
              padding: 4,
              borderTopWidth: 0.7,
              borderColor: LINE,
            }}
          >
            <Text style={s.bold}>{t.parents}</Text>
          </View>
        </View>

        <Text style={[s.note, { marginTop: 5 }]}>
          {props.bulletinFooter ?? t.claims}
        </Text>
      </Page>
  );
}

/** One page per report card. */
export function ReportCardDocument({
  title,
  cards,
  ...marks
}: {
  title: string;
  cards: ReportCardDocumentProps[];
} & Marks) {
  return (
    <Document title={title}>
      {cards.map((card) => (
        <ReportCardPage key={card.matricule} {...card} {...marks} />
      ))}
    </Document>
  );
}
