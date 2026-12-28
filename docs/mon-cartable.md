# Mon cartable

L'espace où un enseignant garde ses cours. Partie 1 : « Mes cours ». Les parties
« Mes épreuves » et « J'entre en classe » viendront ensuite.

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

## Règles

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
  300 Mo pour tous les cours ensemble.

## Où sont les fichiers

Dans la table `StoredFile`, donc dans la base. Seul `lib/briefcase/storage.ts` lit et
écrit leur contenu : c'est le seul fichier à changer pour un stockage séparé.

Décidé pour la phase de test : les cours restent dans la base (1 Go), sous le plafond de
300 Mo pour ne jamais bloquer le reste de l'application. En production, prévoir une offre
payante ou un stockage séparé, puis relever `MAX_TOTAL_BYTES`.

## Vérifier

`npm test` (redressement, règles, textes) et `npm run test:db` (droits, corbeille), sur
une base dont le nom finit par `_test`.
