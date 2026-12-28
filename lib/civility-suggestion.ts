/*
 * M. or Mme, proposed from the first name and always shown to someone before
 * it is saved. A name that is unknown, or given to both men and women, gets no
 * proposal: better a blank to fill in than a mistake nobody notices.
 */
const words = (text: string) => new Set(text.trim().split(/\s+/));

const MEN = words(`
  abdou abdoul abdoulaye abel abraham achille adamou adolphe adrien aime alain
  albert alexandre alexis alfred ali alioum alphonse amadou ambroise anatole
  andre andrew anthony antoine apollinaire aristide armand armel arnaud arnold
  arsene arthur athanase auguste augustin aurelien austin aziz bachirou baptiste
  barnabe barthelemy basile bastien benjamin benoit bernard bertin bertrand
  bienvenu blaise bonaventure boniface boris brice bruno calvin cedric celestin
  cesar charles christian christophe christopher clement clovis collins constant
  constantin cornelius cyprien damien daniel daouda david denis desire
  didier dieudonne dimitri donald donatien edgar edmond edouard edward elie elvis
  emile emmanuel enoch eric ernest etienne eugene evariste fabien fabrice felix
  ferdinand fernand firmin florent florian francis franck francois frank fred
  frederic frederick gabriel gael gaetan gaston gauthier geoffroy george georges
  gerald gerard germain ghislain gilbert gildas gilles godfrey gregoire guillaume
  gustave guy hamadou hamidou harouna henri henry herbert herman hermann herve
  hilaire hippolyte honore hubert hugues ibrahim ibrahima idriss ignace innocent
  isaac isidore ismael issa ivan jacob jacques james janvier jean jeremie jerome
  joachim joel john jonas jonathan joseph joshua josue jules julien julius justin
  kenneth kevin kingsley lambert landry laurent lazare leon leonard leopold lionel
  loic louis luc lucas lucien ludovic magloire mamadou marc marcel marcellin
  marius mark martial martin mathias mathieu mathurin matthew matthieu maurice
  maxime maximilien medard michael michel mohamadou mohamed mohammadou moise
  moussa moustapha narcisse nathan nazaire nelson nestor nicolas noe norbert
  olivier omar oscar oumarou ousmane pascal patrice patrick paul peter philemon
  philibert philip philippe pierre placide prosper protais raoul raphael raymond
  regis remi remy rene richard robert rodolphe rodrigue roger roland romain romeo
  romuald ronald ruben sadou salomon samson samuel saturnin sebastien seidou serge
  severin siegfried simeon simon simplice souleymane stanislas stephane stephen
  steve steven sylvain sylvere sylvestre thaddee theodore theophile thibaut
  thierry thomas timothee timothy titus tobie ulrich urbain valentin valere
  vianney victor vincent vivien wilfred wilfried william williams xavier yacouba
  yaya yves yvon zacharie
`);

const WOMEN = words(`
  abigail adele adeline adrienne agathe agnes aicha aimee aissatou albertine
  alexandra alexandrine alice alida aline alphonsine alvine amandine amelie amina
  aminatou anastasie andree angela angele angeline anita anna anne annette annie
  antoinette apolline arlette armelle asta astrid aude audrey augustine aurelie
  aurore aveline barbara beatrice belinda benedicte berenice bernadette berthe
  bertille bibiane blanche blandine bridget brigitta brigitte carine carole
  caroline catherine cecile celestine celine chanceline chantal charlotte
  christelle christiane christine claire clarisse claudette claudia claudine
  clemence clementine clotilde colette comfort constance cynthia daniele danielle
  deborah delphine denise desiree diana diane doris dorothee dorothy edith edwige
  eleonore elisabeth elise elizabeth ella elodie elsa elvira elvire emilie
  emilienne emma ernestine esperance estelle esther eugenie eunice eva eveline
  evelyn evelyne fabienne fadimatou fanny fatima fatimatou fatou felicite fernande
  flavie flora flore florence florentine francine francoise gabrielle gaelle
  genevieve georgette georgine geraldine germaine gertrude ghislaine gisele gladys
  glory grace gwladys hadidja hadja hawa helen helene henriette hermine honorine
  hortense huguette ida immaculate ines ingrid irene isabelle jacqueline jane
  janet jeanne jeannette jennifer jessica joceline jocelyne joelle josephine
  josiane joyce judith julie julienne juliette justine karine laetitia
  larissa laura laure laurence laurentine lea leocadie leonie leontine leticia
  liliane linda lisette louise loveline lucie lucienne lucy lydia lydie lydienne
  madeleine magdalene mairamou manuela marceline marcelle margaret marguerite
  mariama marianne marie mariette marina marlene marlyse marthe martine mary
  maryse mathilde maureen melanie mercy michele micheline michelle mireille mispa
  monique murielle myriam nadege nadia nadine nancy natacha nathalie nicole noelle
  odette odile olga olive olivia ornella pamela patricia paule paulette pauline
  pelagie perpetue petronille philomene pierrette prisca priscilla pulcherie
  rachel raissa ramatou raymonde rebecca regina regine reine renee rita roberte
  rolande rosalie rose roseline rosette rosine ruth sabine salome sandra sandrine
  sarah scholastique seraphine severine sidonie simone solange sonia sophie stella
  stephanie suzanne suzy sylvia sylviane sylvie tatiana therese theresia valerie
  vanessa vera veronica veronique victoire victorine virginie viviane yolande
  yvette yvonne zenabou zita
`);

/** Known, but given to both. */
const EITHER = words(`
  alex ange blessing camille claude cyriaque cyrille divine dominique eden fidele
  gift godlove kelly kim leslie lilian lucky maxence morgan noel precious prudence sidney sydney
  valery vivian yannick
`);

export function suggestCivility(firstName: string): "M." | "Mme" | null {
  const parts = firstName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  // Jean-Marie is a man and Marie-Claude a woman: the first one known decides.
  for (const part of parts) {
    if (EITHER.has(part)) return null;
    if (MEN.has(part)) return "M.";
    if (WOMEN.has(part)) return "Mme";
  }
  return null;
}

export const NAME_LISTS = { MEN, WOMEN, EITHER };
