/*
 * M. or Mme, proposed from the first name and always shown to someone before
 * it is saved. A name given to both men and women gets the more common one, marked
 * as unsure; an unknown name gets no proposal.
 */
import { PUBLIC_NAMES } from "./public-first-names";

const words = (text: string) => new Set(text.trim().split(/\s+/));

// The names usual here come first; the public lists complete them.
const MEN = words(`
  aaron abbas abbo abdel abdelaziz abdelkader abdon abdou abdoul abdoulaye abdoulkader
  abdoulkarim abdoulrazak abdourahman abdourahmane abel aboubacar aboubakar aboubakary
  abraham absalom abubakar achile achille adalbert adam adamou adelard adelin adjibril
  adolf adolphe adrien agapit ahmadou ahmed aimable aime aladji alain alassane alban
  albert albertin albin aldo alexandre alexis alfred alhadji ali alidou aliou alioum
  alphonce alphonse alvin amadou ambroise amos anaclet anatole andre andrew anicet
  anselme anthony antoine antonin antony apollinaire archange archippe aristide
  aristote armand armando armel arnaud arnauld arnold arouna arsel arsene arthur
  athanase auguste augustin auguy aurel aurelien austin avelin aymar aymard aymeric
  azarias aziz baba bachir bachirou bakari bakary balthazar baptiste barnabe
  barthelemi barthelemy basile bastien baudelaire baudouin bavon bello ben benedict
  bengaly benito benjamen benjamin benny benoit berenger bernard bernardin berthold
  bertin bertold bertrand bertrant bienvenu bill billy blaise blaisot bleriot bob
  bodelaire bonaventure boniface borel borice boris bouba boubakari boubakary brandon
  brayan brian brice brillant bruno bryan caleb calixte calvin camel casimir castor
  cavin cedric celestin celestino cesaire cesar chamberlain chancel charlemagne
  charles chretien christian christophe christopher chrysostome claver clement
  cleophas cletus clinton clotaire clovis colbert colince collins conrad constant
  constantin corentin cornelius cosmas crepin crispin cyprien cyril cyrus dagobert
  damas damase damien daniel danny daouda darius dave david davy delors delphin denis
  denver derick derrick desire desmond didier dieubeni dieudonne dieumerci dieunedort
  dimitri divin djibril djibrilla djoubairou domitien donacien donald donatien donatus
  douglas duclair duplex duval dylan eddy edgar edgard edison edmond edmund edouard
  eduard edward edwin elias elie eliezer elisee eloge eloi elvis emeran emeric emerson
  emery emile emmanuel enoch ephraim ephrem epiphane eraste eric erick ericsson ernest
  ernesto esaie estephane etian etienne eugene eustache evans evariste evrard ezechiel
  ezekiel fabien fabius fabrice faustin felix ferdinand ferdinant fernand fernandez
  fidelis firmin flaubert flavien florent florian foster francis franck franckie
  francois frank franklin franky fred freddy frederic frederick fridolin fritz fulbert
  fulgence gabin gabriel gael gaetan gaius garba gaspard gaston gauthier gautier
  gedeon geoffrey geoffroy geofrey geordie george georges georgy gerald gerard
  gerardin germain germanus ghislain ghislin gideon gilbert gildas giles gilles
  giscard godefroy godfred godfrey godwill godwin gontran gregoire gregory guillaume
  guiscard gustave gustavo guy gyslain hamadama hamadou haman hamidou hamza harding
  haroun harouna harrison harry hassan hector helmut henoc henock henri henry herbert
  herbin herman hermand hermann hermas hermes hermogene herve hervey hilaire hilarion
  hippolyte honorat honore houssein housseini hubert hugo hugue hugues humphrey
  hypolite ibrahim ibrahima idi idriss idrissa idrissou ignace iliassou illiassou
  innocent isaac isac isaie isidor isidore ismael ismaila ismailou israel issa issac
  issiaka issofa ivan ives jackson jacob jacquard jacques jacquis james janvier jared
  jason jaures jean jeannot jeff jefferson jephte jeremiah jeremie jeremy jerome jerry
  jervis jesse jimmy joachim joachin job joctan joe joel johannes john johnny johnson
  jonas jonathan jordan jorel josaphat joseph joshua josias jospin josue jovial jude
  judicael jules julien julius junior justin justinien juvenal kader kamal karim karl
  keneth kenneth kevin killian kingsley kizito klaus ladislas lambert lamine landry
  laurent lazard lazare leandre leger leon leonard leonce leonel leopold levi levis
  lewis liman linus lionel livingstone loic lothaire louis luc lucain lucas lucien
  lucius ludovic luther lysandre macaire magloire mahamadou mahamat malachie malik
  mamadou mamoudou manasse mandela manfred mansour marc marcel marcelin marcellin
  marcien marco marcos marien mario marius mark marlon martial martin mathew mathias
  mathieu mathurain mathurin matthew matthieu maturin maurice maurille maxim maxime
  maximilien maximin maxwell medard melchior melvin merlin mesmin michael michel
  mickael miguel mike milton mohamadou mohaman mohamed mohammad mohammadou mohammed
  moise moubarak mouhamadou mouhaman mouhamed mounir moussa moustafa moustapha murphy
  mustapha napoleon narcisse nassirou nassourou nathan nathanael nathaniel nazaire
  nelson nestor neville nicephore nicholas nico nicodeme nicolas nixon noah noe
  norbert norman obed octave odilon olivier omar omarou omer onesime oscar oswald
  oswaldo othniel otto oumar oumarou oumate ousman ousmane ousmanou ousseini ovide
  pacome papy parfait pascal pascalin patient patrice patrick patrique paul paulin
  pelage pepin perrin peter philemon philibert philip philippe pie piere pierre
  pierrot placid placide platini polycarpe pontien porphyre prince princely princewill
  privat prosper protais prudent rabiou rameau ramses raoul raoult raphael raymon
  raymond regean regent reginald regis remi remy renaud rene renold reuben rex reynald
  richard richmond rigobert rigoberto robert robinson roch rock rodolph rodolphe
  rodric rodrigue rodrigues rodriguez roger roland romain romeo romuald ronald ronaldo
  ronel roosevelt rostand rousseau roussel ruben rufin rufus russel ryan sadou sadrack
  said saidou salifou salomon salvador salvator samson samuel samy saturnin saul
  sebastian sebastien seidou seraphin serge serges sergio seth severain severe severin
  shadrack siegfried silas silvere silvester silvestre simeon simon simplice simplicio
  sixte solomon souaibou souleman soulemane souleyman souleymane spencer stan
  stanislas stanley steeve steevens stephan stephane stephanus stephen steve steven
  stevens steves stive sylvain sylvanus sylvere sylvester sylvestre symphorien tanguy
  tarcisse teddy telesphore terence terrence thaddee thadee theo theobald theodor
  theodore theophile theophilus thibault thibaut thierry thiery thomas timoleon
  timothee timothy titus tobie tony tresor tristan tychique ulrich ulrick urbain urbin
  ursin valentin valentino valere vianney vicent victor victorien vidal vigny vincent
  virgil virgile vital vivien vladimir wallace walter warren wesley wilfred wilfrid
  wilfried wilibrord william williams willibrord willie willy wilson winston wolfgang
  xavier yacouba yahya yakoubou yannis yaouba yaya yoann yohan yohann younous
  younoussa yousouf youssef youssouf youssoufa yvan yve yves yvon zacharie zachary
  zachee zakari zakaria zakariaou zephirin zephyrin zidane
`);

const WOMEN = words(`
  abiba abibatou abigail achta adelaide adele adelina adeline adelphine adidja adja
  adriana adrianna adrienne agatha agathe aglae agnes agnesse aicha aichatou aida
  aimee aimerance aissata aissatou alberte albertine alda alexandra alexandrina
  alexandrine alexia alexie alice alida aliette alima alina aline aliya alliance
  alphonsine alvina alvine amalia amanda amandeline amandina amandine ambroisine
  amelia amelie amida amina aminata aminatou amira anabelle anaelle anais anastacia
  anastasia anastasie andree andrene angela angele angeli angelica angelina angeline
  angelique anicette aniella anissa anita anna annabel annabelle anne annette annick
  annie anouchka anselmine anthonia antoinette antoinnette antonia aoua apolline
  apollonie appolonie ariane arianne ariele arielle ariette arlene arlette armande
  armandine armella armelle arnaude asmaou assiatou assumpta asta astou astrid athalie
  aude audette audrey augusta augustine aurelia aurelie aurelle aurica aurore aveline
  avelyne awa axelle ayesha bachiratou balkissou barbara barbe basilia beatrice
  beatrisse beatrix belinda belise bella belle benedicta benedicte benita berenice
  berline bernadet bernadette bernadine bernice bertha berthe berthile bertile
  bertille bertine bettina betty bibiane bienvenue bilkissou bintou blaisine blanche
  blandine brenda brendaline bridget brigida brigitta brigitte bruna brunelle brunette
  calista calixta callista camelia candice careine carelle carin carina carine carla
  carlotte carmela carmen carmene carole carolina caroline caroll carolle cassandra
  cassandre catarina caterine catharine catherine cathy cecile cecilia celesta
  celestina celestine celia celine cendrine chanceline chancelle chanelle chantal
  charifa charlene charline charlotte charnelle cherifa cherita chimene chloe christa
  christabel christel christele christella christelle christiane christianne christie
  christina christine christy cindy cinthia claire clara clarice clariss clarissa
  clarisse clarita claudette claudia claudie claudine clautilde clea clemantine
  clemence clementina clementine cleopatre clothilde clotilde colette colombe comfort
  concilia constance coralie corine corinne cornelia crescence cristelle cynthia
  cyrielle cyrine dahlia dalila damaris daniela daniele daniella danielle danila
  danita darlene darline davila debora deborah delice delphina delphine demetria
  denisa denise desdemone desiree diana diane dianne dieudonnee dina divina djamila
  djenabou djeneba djoulde dolores domitila domitille donatienne dora dorcas doreen
  dorette doriane dorice dorine doris dorothea dorothee dorothy dulcie edith editha
  edmonde edna edwidge edwige effie eileen elena eleonor eleonore eliane elianne elina
  elisa elisabet elisabeth elise eliza elizabelle elizabet elizabeth elizabette ella
  ellen elodi elodie elsa elvige elvine elvira elvire emanuelle emelda emeline
  emerance emeranciana emerancienne emerentienne emiliana emilie emiliene emilienne
  emily emma emmanuelle enid enjema epiphanie erica ericka erika ernesta ernestina
  ernestine esperance estella estelle ester esthelle esther etiennette eudoxie eugenia
  eugenie eulalie eunice euphemia euphemie euphrasia euphrasie euphrosine eustachie
  eva evangeline eveline evelyn evelyne evodie fabienne fabiola fadila fadima fadimata
  fadimatou faith fannie fanny fanta farida fatima fatimatou fatime fatou fatoumata
  faustine felicia felicienne felicitas felicite felicity fernanda fernande fidelia
  fidelie fiona firmine flaure flavia flavie flavienne fleur fleurette flora flore
  florence florentine florette floriane florida florine fortunate fortunee franceline
  francelle francesca francette franchesca franciane francine francisca francoise
  frederica frida fride gabriela gabriella gabrielle gaelle gaetane geneva genevieve
  genevive georgette georgia georgiana georgine geraldine germaine geromine gertrude
  getrude ghislaine ghislene gilberte gilda gillian ginette gisele giselle gladice
  gladisse gladys gloria glory grace gracia gracienne gracieuse gratiana graziella
  guilaine guillaumette guylaine guylene gwendoline gwladice gwladis gwladys gynette
  habiba habibatou hadidja hadidjatou hadiza hadja halima halimatou hamsatou hanna
  hannah haoua hapsatou harriet hawa hedwige helen helena helene helga helvine
  henrietta henriette hermine herveline hilda hildegarde honorata honorine hope
  hortense hortensia huguette huguine ida idamaria idelette ignacia ilaria imelda
  immaculate immaculee ines ingrid innocente irena irene irine irma isabel isabele
  isabella isabelle isidorine ivette ivoline ivonne jacinta jacinthe jacqueline jamila
  jane janet janine janviere jasmine jeanette jeanine jeanne jeannette jeannine jemima
  jenifer jennie jennifer jenny jessica joan joana joanna joannie jocabed joceline
  jocelyne joelle joelyne johanna jolie josee josepha josephe josephina josephine
  josette josiana josiane josianne joviane jovita joyce juanita judicaelle judith
  judithe judy julia juliana julianne julie julienne juliet juliette justina justine
  kadidja kadidjatou kadija kaltoume kaltoumi karelle karen karin karina karine karla
  karole kate katherine kathleen kathy katia katrine keren kerene ketsia ketty kevine
  khadidja khadija koulsoumi kristel laeticia laetitia laila lainde lariane larissa
  latifa latifatou laura lauraine laure laurena laurence laurenne laurentine laurette
  lauriane laurine lea leaticia leila lena leocadie leonarde leonide leonie leonine
  leontine leopoldine lesline leticia letitia liana lilia liliana liliane lilianne
  lilie lily lina linda lise lisette livia lizette lizzy loide loise loraine lorraine
  louisa louise louisette loveline loveth lovette lucia luciana lucie lucienne lucile
  lucille lucrece lucy ludivine ludmilla luise lutgarde lydia lydiane lydie lydienne
  lylianne lynda lynn mabel madelaine madeleine madina maeva magalie magdalena
  magdalene magdaline magdeleine maggie magguy maguy maimouna mairama mairamou manon
  manuela manuella marceline marcella marcelle marcelline marcia marcienne margaret
  marguerite maria mariam mariama mariamou mariane marianna marianne maribel marie
  marieclaire marielle mariette marilene marilyn marilyne marina marinelle marinette
  marion marjolaine marlaine marleine marlene marlise marlyse marrie martha marthe
  martiale martina martine mary maryam maryame marylene maryline marylise marynette
  maryse mathilde mathurine matilda matilde maurane maureen mauricette maxeline
  maximilienne melanie melissa melitine melody mercie mercy merline merveille
  michaelle michele micheline michelle milaine mildred milene minette mirabel
  mirabelle miranda mireil mireille miriam mirianne mispa modestine mohamadine monica
  monike monique monita mouna murielle myrabelle myriam myrtille nabila nadege nadegue
  nadeige nadia nadine nafissa nafissatou naima nancy naomi naomie natacha natalia
  natalie nathalie nathaly nelly nenne nicole nicoletta nicoline nina ninon noela
  noeli noeline noelle noellie nora norma noura nourra oceane octavie odette odile
  odilia olga olive olivette olivia olympe ophelia ophelie oriane orlane orline
  ornella oumou ousmanatou pabla palmyre pamela paola pascale pascaline patience
  patricia paula paule pauleen paulette paulina pauline peggy pelagia pelagie pelagy
  penelope perpetua perpetue perrette perrine petra petronilla petronille petula phebe
  philippine philomena philomene phoebe phyllis pierrette pierrine placidie portia
  princess princesse prisca prisce priscilla priscille prosperine pulcheria pulcherie
  queen queeneth queenta quinta rabiatou rachel rachelle rachida rachidatou rafiatou
  rahma rahmatou raissa rakiatou ramata ramatou ramatoulaye raphaelle raymonde rebeca
  rebecca regina regine reine renata renate renee rihanna rita roberta roberte
  robertine rodine rogatienne rolande romaine romance romy rosa rosalia rosalie
  rosalinde rosaline rosalyn rosaria rose roseline rosella roselyn roselyne rosemarie
  rosemary rosemonde rosette rosine rosita rosy roukayatou rufine ruphine ruth sabina
  sabine sabrina sadatou sadia safia safiatou salamatou salimatou sally salma salome
  salomee samantha samira sanata sandra sandrine saoudatou sara sarah saratou saurelle
  savannah scholastique sephora seraphina seraphine severina severine shantal sharon
  sheila shella sheron shirley sidoinie sidonia sidonie silvia silviane silvie simone
  simonette simplicie solange solene soline sonia sophia sophie sorelle souad souadou
  stacy stefanie steffi stella stephania stephanie sunita susan susana susanna susanne
  suzana suzane suzanna suzanne suzette suzie suzy sybille sylvaine sylvane
  sylvestrine sylvette sylvia sylviane sylvie synthia tania tatiana tatianna tatienne
  tecla telma tessy thea thecla thelma theodora theodorine theophanie theotine theresa
  therese theresia tiffany tina ursula ursule valentina valentine valeria valerie
  vanelle vanessa vaneza vanina venise vera veronica veronique vickie victoire
  victoria victorienne victorine violaine violet violeta violette virgine virginia
  virginie viviana viviane vivianne wassila wendy wilhelmine wilma winifred wivine
  yasmina yasmine yaye yolanda yolande yollande yollane yvana yvanna yveline yvelise
  yvette yvonne zahra zainab zainabou zara zeinab zeinabou zelda zenab zenabou zita
  zoe zouleiha zouleyha zubaida
`);

/** Given to both, but more often to men: proposed, and marked as unsure. */
const RATHER_MEN = words(`
  alex ariel baraka candide chance charlie charly cherif christ clarence claude
  cyriaque cyrille dany destin dominique ebenezer esperant espoir fidele fortune
  godlove hilary hyacinthe idrisse jacky jacquelin juste kennedy kerry lafortune
  lorent louison lucky mael marcellus maxence modeste morgan nicaise nicky noel
  perfect presley prospere quincy reagan robin rochel sacha sam saphir septime shalom
  sidney sidoine silver simeone sunday sydney therence valery verlaine wisdom yanick
  yanis yannick
`);

/** Given to both, but more often to women. */
const RATHER_WOMEN = words(`
  adama aissa alix andrea ange angel ashley baby bibi blessing bridel camille carmel
  carol celeste chanel concorde danie divine eden estel etoile favour frances
  frederique georgie gift glade goodness gracias happy hassana hawaou jackie jessie
  jordane joy justice kelly kim laurel leslie lilian lois love lumiere melaine merci
  merry miracle nene peace pearl peguy praise precious promesse prudence sali saly
  sanda sandy santa stephy success sunshine tracy trinity unity vicky victory vivian
  yvanne
`);

export type Suggestion = { civility: "M." | "Mme"; sure: boolean };

export const NAME_LISTS = {
  MEN,
  WOMEN,
  RATHER_MEN,
  RATHER_WOMEN,
  PUBLIC_MEN: words(PUBLIC_NAMES.men),
  PUBLIC_WOMEN: words(PUBLIC_NAMES.women),
  PUBLIC_RATHER_MEN: words(PUBLIC_NAMES.ratherMen),
  PUBLIC_RATHER_WOMEN: words(PUBLIC_NAMES.ratherWomen),
};

const KNOWN = new Map<string, Suggestion>(
  Object.entries(NAME_LISTS).flatMap(([list, names]) => {
    const suggestion: Suggestion = {
      civility: list.endsWith("WOMEN") ? "Mme" : "M.",
      sure: !list.includes("RATHER"),
    };
    return [...names].map((name) => [name, suggestion] as const);
  })
);

export function suggestCivility(firstName: string): Suggestion | null {
  const parts = firstName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  let unsure: Suggestion | null = null;
  // Jean-Marie is a man and Marie-Claude a woman: the first one known decides.
  for (const part of parts) {
    const found = KNOWN.get(part);
    if (!found) continue;
    if (found.sure) return { ...found, sure: !unsure };
    // Goes on: Claude Bernard says more than Claude.
    unsure ??= found;
  }
  return unsure;
}
