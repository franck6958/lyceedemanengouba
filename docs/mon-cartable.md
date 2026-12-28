# Mon cartable

L'espace où un enseignant garde ses cours. Partie 1 : « Mes cours ».
Partie 2 : « Mes épreuves ». Partie 3 : « J'entre en classe ».

## Ce que fait la partie 1

- **Ajouter** (`/briefcase/new`) : photos d'un cahier, PDF, images, Word ou PowerPoint.
  Tout se prépare dans le navigateur : la feuille est repérée, redressée et blanchie
  (`lib/briefcase/scan.ts`), le PDF est transformé en pages (`lib/briefcase/pdf.ts`).
  Un Word ou un PowerPoint reste tel quel et s'ouvre dans l'application de l'appareil.
- **Ranger** : titre, matière, classes, leçon du programme, note privée.
- **Lire** (`/briefcase/[id]`) : page par page, zoom, plein écran pour le projecteur.
  La page atteinte est notée classe par classe.
- **Sans Internet** : les cours de la prochaine journée sont gardés dans l'appareil
  (`lib/briefcase/device.ts`, page `/offline/briefcase`, `public/sw.js`). Tout est
  effacé à la déconnexion.
- **Partager** : les élèves des classes choisies et leurs parents lisent le cours dans
  « Cours à relire » (`/me/courses`). La note privée ne leur est jamais envoyée.

## Ce que fait la partie 2

- **Déposer une épreuve** (`/briefcase/exams/new`) : fichiers du sujet, du corrigé et du
  barème (gardés dans le navigateur jusqu'à l'enregistrement), classe, évaluation, titre, jour, puis
  trois parties : sujet, corrigé, barème. Chaque page est envoyée dès qu'elle est prête.
- **Envoyer aux parents** (`/briefcase/exams/[id]/send`) : l'enseignant choisit ce qui
  part (sujet, corrigé et barème, note et évolution) et ajoute un conseil.
- **Lire** (`/me/exams`) : le parent voit la note de son enfant, son évolution, le sujet et
  le corrigé, et peut écrire au professeur. L'enseignant voit quelles familles ont ouvert
  l'épreuve.

Règles des épreuves (`lib/briefcase/exam-service.ts`) :

- Avant l'envoi, seul l'enseignant voit l'épreuve : ni les parents, ni les élèves, ni la
  direction. L'envoi est refusé avant le jour de l'épreuve.
- Seuls les parents des élèves de la classe au moment de l'envoi la reçoivent. Les élèves
  ne la voient pas dans leur propre compte.
- Un parent ne reçoit que les notes de son enfant. La moyenne de la classe s'affiche à
  partir de 5 notes, pour ne pas laisser deviner celles des autres.
- Après l'envoi, la classe, l'évaluation et le jour ne changent plus. Modifier l'envoi ou
  les pages change ce que voient les parents, sans nouveau message.
- Les parents sont prévenus par la cloche, l'alerte du téléphone et l'e-mail. Jamais par
  SMS, car chaque SMS est payant. La note n'est pas dans le message.
- 40 pages au plus par épreuve. Un Word s'enregistre d'abord en PDF.

## Ce que fait la partie 3

`/briefcase/class` conduit une séance de la porte à la signature. On y arrive en scannant
le code de la salle, ou par « Entrer en classe » depuis l'accueil et le cartable.

- **Entrer** : la présence pointée, puis le cours à la bonne page, l'appel et le cahier de
  textes. Le pointage n'est pas obligatoire pour ouvrir la séance.
- **Lire** : le cours, le temps qui reste, le plein écran pour le projecteur.
- **Faire l'appel** : tout le monde est présent, sauf ceux que l'enseignant marque. Les
  parents sont prévenus comme depuis « Vie scolaire » (`lib/roll-call.ts`, partagé).
- **Terminer** : le cahier de textes est prérempli avec la leçon du programme, les pages
  montrées et l'effectif de l'appel. L'enseignant corrige, puis signe. La page de la
  prochaine fois est retenue.

Sans Internet (`lib/briefcase/class-device.ts`) :

- L'appareil garde les séances d'aujourd'hui et du prochain jour de cours, avec les noms
  des élèves, le cahier de textes et les cours. Il se prépare tout seul dès que
  l'enseignant ouvre l'application avec du réseau.
- Pointage, appel, page et séance signée attendent dans l'appareil, puis partent seuls
  (`components/briefcase/class/sync.tsx`). Tout est effacé à la déconnexion, qui prévient
  s'il reste quelque chose à envoyer.
- Un appel envoyé en retard n'efface jamais un appel plus récent. Après trois jours, il est
  refusé et se refait depuis « Vie scolaire ».
- Les noms des élèves ne partent que vers les enseignants affectés à la classe.
- Pour essayer sans réseau en local, ouvrir `http://essai.localhost:3000` après un
  `next build` : sur `localhost`, `public/sw.js` ne garde rien.

## Règles des cours

- Un cours n'appartient qu'à son enseignant. La direction ne le voit pas, même dans la
  corbeille.
- Un cours n'entre dans le cartable que lorsque toutes ses pages sont arrivées. Un envoi
  abandonné est effacé après un jour.
- Le cours d'une séance est celui qui a été choisi ; sinon, celui de la séance d'avant
  s'il n'est pas fini.
- Choisir un cours partagé pour une autre classe le partage aussi avec elle :
  l'application demande avant.
- Limites (`lib/briefcase/rules.ts`) : 80 pages par cours, 1 Mo par page, 4 Mo par
  fichier Word ou PowerPoint, 50 Mo par enseignant,
  300 Mo pour tous les cours et les épreuves ensemble.

## Où sont les fichiers

Dans la table `StoredFile`, donc dans la base. Seul `lib/briefcase/storage.ts` lit et
écrit leur contenu : c'est le seul fichier à changer pour un stockage séparé.

Décidé pour la phase de test : les cours restent dans la base (1 Go), sous le plafond de
300 Mo pour ne jamais bloquer le reste de l'application. En production, prévoir une offre
payante ou un stockage séparé, puis relever `MAX_TOTAL_BYTES`.

## Vérifier

`npm test` (redressement, règles, textes) et `npm run test:db` (droits, corbeille), sur
une base dont le nom finit par `_test`.
