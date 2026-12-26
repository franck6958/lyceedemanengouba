import type { AppLocale } from "@/i18n/routing";

type Other = Exclude<AppLocale, "fr" | "en">;

/**
 * The school enters its subjects, sections and holidays in French and in
 * English. The usual ones are known here in the other languages, under their
 * French name; one that is missing is shown in French.
 */
const NAMES: Record<string, Record<Other, string>> = {
  Allemand: { es: "Alemán", zh: "德语", de: "Deutsch", ar: "الألمانية" },
  Anglais: { es: "Inglés", zh: "英语", de: "Englisch", ar: "الإنجليزية" },
  Arabe: { es: "Árabe", zh: "阿拉伯语", de: "Arabisch", ar: "العربية" },
  "Arts plastiques": { es: "Artes plásticas", zh: "美术", de: "Kunst", ar: "الفنون التشكيلية" },
  Biologie: { es: "Biología", zh: "生物", de: "Biologie", ar: "الأحياء" },
  Chimie: { es: "Química", zh: "化学", de: "Chemie", ar: "الكيمياء" },
  Chinois: { es: "Chino", zh: "中文", de: "Chinesisch", ar: "الصينية" },
  Comptabilité: { es: "Contabilidad", zh: "会计", de: "Buchhaltung", ar: "المحاسبة" },
  "Culture nationale": { es: "Cultura nacional", zh: "民族文化", de: "Nationale Kultur", ar: "الثقافة الوطنية" },
  Dessin: { es: "Dibujo", zh: "绘画", de: "Zeichnen", ar: "الرسم" },
  Économie: { es: "Economía", zh: "经济", de: "Wirtschaft", ar: "الاقتصاد" },
  "Éducation à la citoyenneté": { es: "Educación para la ciudadanía", zh: "公民教育", de: "Staatsbürgerkunde", ar: "التربية على المواطنة" },
  "Éducation civique": { es: "Educación cívica", zh: "公民教育", de: "Sozialkunde", ar: "التربية المدنية" },
  "Éducation musicale": { es: "Educación musical", zh: "音乐", de: "Musik", ar: "التربية الموسيقية" },
  "Éducation physique et sportive": { es: "Educación física", zh: "体育", de: "Sport", ar: "التربية البدنية والرياضية" },
  EPS: { es: "Educación física", zh: "体育", de: "Sport", ar: "التربية البدنية والرياضية" },
  "Enseignement religieux": { es: "Religión", zh: "宗教", de: "Religion", ar: "التربية الدينية" },
  Espagnol: { es: "Español", zh: "西班牙语", de: "Spanisch", ar: "الإسبانية" },
  Français: { es: "Francés", zh: "法语", de: "Französisch", ar: "الفرنسية" },
  Géographie: { es: "Geografía", zh: "地理", de: "Geografie", ar: "الجغرافيا" },
  Géologie: { es: "Geología", zh: "地质", de: "Geologie", ar: "الجيولوجيا" },
  Histoire: { es: "Historia", zh: "历史", de: "Geschichte", ar: "التاريخ" },
  Informatique: { es: "Informática", zh: "信息技术", de: "Informatik", ar: "المعلوماتية" },
  "Langues nationales": { es: "Lenguas nacionales", zh: "民族语言", de: "Nationalsprachen", ar: "اللغات الوطنية" },
  Latin: { es: "Latín", zh: "拉丁语", de: "Latein", ar: "اللاتينية" },
  Littérature: { es: "Literatura", zh: "文学", de: "Literatur", ar: "الأدب" },
  Mathématiques: { es: "Matemáticas", zh: "数学", de: "Mathematik", ar: "الرياضيات" },
  Philosophie: { es: "Filosofía", zh: "哲学", de: "Philosophie", ar: "الفلسفة" },
  Physique: { es: "Física", zh: "物理", de: "Physik", ar: "الفيزياء" },
  "Physique-Chimie": { es: "Física y Química", zh: "物理化学", de: "Physik und Chemie", ar: "الفيزياء والكيمياء" },
  Sciences: { es: "Ciencias", zh: "科学", de: "Naturwissenschaften", ar: "العلوم" },
  SVT: { es: "Ciencias naturales", zh: "生命与地球科学", de: "Biologie und Erdkunde", ar: "علوم الحياة والأرض" },
  Technologie: { es: "Tecnología", zh: "技术", de: "Technik", ar: "التكنولوجيا" },
  "Travail manuel": { es: "Trabajos manuales", zh: "手工", de: "Werken", ar: "الأشغال اليدوية" },

  "Section Francophone": { es: "Sección francófona", zh: "法语部", de: "Frankophone Sektion", ar: "القسم الفرنكوفوني" },
  "Section Anglophone": { es: "Sección anglófona", zh: "英语部", de: "Anglophone Sektion", ar: "القسم الأنغلوفوني" },

  Ascension: { es: "Ascensión", zh: "耶稣升天节", de: "Christi Himmelfahrt", ar: "عيد الصعود" },
  Assomption: { es: "Asunción", zh: "圣母升天节", de: "Mariä Himmelfahrt", ar: "عيد انتقال العذراء" },
  "Congés de Noël": { es: "Vacaciones de Navidad", zh: "圣诞假期", de: "Weihnachtsferien", ar: "عطلة عيد الميلاد" },
  "Congés de Pâques": { es: "Vacaciones de Pascua", zh: "复活节假期", de: "Osterferien", ar: "عطلة عيد الفصح" },
  "Fête de la Jeunesse": { es: "Fiesta de la Juventud", zh: "青年节", de: "Fest der Jugend", ar: "عيد الشباب" },
  "Fête du Travail": { es: "Día del Trabajo", zh: "劳动节", de: "Tag der Arbeit", ar: "عيد العمال" },
  "Fête nationale de l'Unité": { es: "Fiesta Nacional de la Unidad", zh: "国家统一日", de: "Nationalfeiertag der Einheit", ar: "العيد الوطني للوحدة" },
  "Fête du Mouton (Tabaski)": { es: "Fiesta del Cordero", zh: "宰牲节", de: "Opferfest", ar: "عيد الأضحى" },
  "Fin du Ramadan": { es: "Fin del Ramadán", zh: "开斋节", de: "Ende des Ramadan", ar: "عيد الفطر" },
  "Grandes vacances": { es: "Vacaciones de verano", zh: "暑假", de: "Große Ferien", ar: "العطلة الكبرى" },
  "Jour de l'An": { es: "Año Nuevo", zh: "元旦", de: "Neujahr", ar: "رأس السنة" },
  Noël: { es: "Navidad", zh: "圣诞节", de: "Weihnachten", ar: "عيد الميلاد" },
  "Vendredi saint": { es: "Viernes Santo", zh: "耶稣受难日", de: "Karfreitag", ar: "الجمعة العظيمة" },
};

/** Without case, accents, or the kind of apostrophe and spaces. */
const plain = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/’/g, "'")
    .replace(/[\s-]+/g, " ")
    .trim()
    .toLowerCase();

const KNOWN = new Map(
  Object.entries(NAMES).map(([name, others]) => [plain(name), others])
);

/** The name of a subject, section or holiday in the reader's language. */
export function localName(
  item: { nameFr: string; nameEn: string | null },
  locale: string
): string {
  if (locale === "fr") return item.nameFr;
  if (locale === "en") return item.nameEn || item.nameFr;
  return KNOWN.get(plain(item.nameFr))?.[locale as Other] ?? item.nameFr;
}

const PERIODS: Record<Other, { term: string; sequence: string }> = {
  es: { term: "Trimestre {n}", sequence: "Secuencia {n}" },
  zh: { term: "第 {n} 学期", sequence: "第 {n} 阶段" },
  de: { term: "Trimester {n}", sequence: "Sequenz {n}" },
  ar: { term: "الفصل {n}", sequence: "الفترة {n}" },
};

/**
 * "Trimestre 1", "Term 1", "Séquence 2" or "Sequence 2" in the reader's
 * language. French and English readers see the name as the school wrote it,
 * and so does everyone when it is another one.
 */
export function periodName(name: string, locale: string): string {
  if (locale === "fr" || locale === "en") return name;
  const [, kind, n] =
    name.match(/^(trimestre|term|s[ée]quence)\s+(\d+)$/i) ?? [];
  if (!kind) return name;
  const words = PERIODS[locale as Other];
  return words[/^t/i.test(kind) ? "term" : "sequence"].replace("{n}", n);
}
