# Cahier de textes : cadrage

État au 25 décembre 2026. Maquettes validées, module codé sur la branche `fonctionnalite/cahier-de-textes`. Mode d'emploi : [guide de l'enseignant](guide-enseignant-cahier-de-textes.md).

**À VALIDER** signale un point à confirmer auprès du MINESEC ou de l'établissement.

## 1. Hypothèses et questions

### Ce qui existe déjà

L'application LYMANKONG (Lycée du Manengouba) est en Next.js 16, Prisma et PostgreSQL. Un premier cahier de textes y fonctionne : date, classe, matière, texte de la leçon, travail à faire et date de remise (`LessonNote`, route `/lesson-book`, vue `/me/homework` pour les élèves et les parents).

Il n'a ni signature, ni visa, ni progression, ni taux, ni saisie hors connexion. Une leçon devient visible des familles dès son enregistrement et son auteur peut la supprimer à tout moment.

### Hypothèses retenues

| Sujet | Hypothèse |
|---|---|
| Technique | Étendre l'application existante. Laravel et MySQL étaient donnés en exemple dans le brief ; les adopter obligerait à dupliquer comptes, classes, emplois du temps et appels. |
| Données actuelles | Les leçons déjà saisies sont conservées et reprises comme « signées ». Sans heures de début et de fin, elles n'entrent pas dans le taux d'heures. |
| Visibilité | Les familles voient une séance à la signature, et non plus à l'enregistrement. |
| Suppression | Seul un brouillon peut être supprimé. |
| Animateur pédagogique | C'est un enseignant chargé d'une discipline, pas un rôle exclusif : il garde ses propres classes. |
| Chef d'établissement | Correspond au rôle existant `direction`. |
| Super administrateur | Gère les comptes et les réglages. Il lit tout, mais ne signe ni ne vise. |
| Signature | Acte daté, lié au compte connecté. Sa valeur administrative est **À VALIDER**. |
| Effectif et absents | Copiés dans la séance au moment de la signature, pour rester exacts si la classe change ensuite. |

### Décisions prises le 25 décembre 2026

1. **Technique** : l'application Next.js existante est étendue.
2. **Correction d'une séance visée** : l'enseignant propose, le censeur accepte. L'ancienne version reste affichée jusqu'à l'accord.
3. **Absents** : un appel nominatif à chaque cours, fait même quand l'enseignant est absent (voir ci-dessous).

### L'appel à chaque cours

- Un appel par cours de l'emploi du temps. Deux périodes qui se suivent, même matière et même enseignant, forment un seul cours.
- L'enseignant fait l'appel. S'il est absent, la surveillance, l'administration ou un autre enseignant de la classe le fait et coche « absent ».
- Une classe sans emploi du temps ce jour-là garde un seul appel pour la journée.
- La journée est calculée à partir des cours : absent s'il manque à tous les cours appelés, en retard s'il a manqué le premier ou est arrivé en retard à l'un d'eux. Bulletins, alertes et justifications utilisent cette journée. **À VALIDER** par l'établissement.
- Les parents sont prévenus au premier appel, puis seulement quand la situation de leur enfant change.
- Tables : `LessonRollCall` et `LessonAttendance`. L'effectif et les absents d'une nouvelle séance viennent de là ; sans appel par cours ce jour-là, ils viennent de l'appel du jour.
- Un cours où l'appel note l'enseignant absent est « Non assuré » : ni à remplir, ni en retard. Ses heures restent dues dans le taux d'heures.

### Questions non bloquantes, avec valeur par défaut

| Question | Valeur par défaut, paramétrable |
|---|---|
| Délai avant « En retard » | 24 h après la fin du cours. **À VALIDER** |
| Calcul d'une heure de cours | Durée réelle, début à fin. **À VALIDER** si une période de 50 ou 55 min compte pour 1 h |
| Durée d'accès d'un inspecteur | Sans limite, ou jusqu'à une date de fin facultative. L'établissement crée le compte et peut le fermer à tout moment |
| Programmes, modules, familles de situations, volumes horaires | Vides, importés par fichier CSV, dont le modèle s'ouvre dans Excel. **À VALIDER** par les animateurs pédagogiques |
| Mentions de l'en-tête officiel bilingue | Reprises du bulletin existant. **À VALIDER** pour ce document |
| Enseignement technique | Prévu dans le modèle (situations de travail), désactivé tant qu'aucune section technique n'existe |

## 2. Modèle de données

### Tables existantes réutilisées

`SchoolYear`, `Section` (FR, EN), `Term`, `Class`, `Subject`, `ClassSubject` (coefficients), `StaffAssignment`, `Lesson` (créneau de l'emploi du temps), `Enrollment`, `AttendanceRecord`, `Holiday`, `AuditLog`.

### Tables modifiées

| Table | Ajout |
|---|---|
| `Sequence` | `startsOn`, `endsOn`. Le nombre de séquences reste libre, six étant proposées. |
| `Lesson` | `validFrom` : premier jour du créneau |
| `UserRole` | `inspecteur` |
| `LessonNote` | Devient la séance complète, voir ci-dessous |

### La séance (`LessonNote` étendue)

| Groupe | Champs |
|---|---|
| Identification | `date`, `startTime`, `endTime`, `classId`, `subjectId`, `staffId`, `enrolledCount`, `absentCount` |
| Repérage | `sequenceId`, `syllabusLessonId?`, `kind` (cours, TD, TP, évaluation, correction, remédiation), `completed` |
| Compétence | `context`, `expectedAction`, `resources` |
| Contenu | `lesson` (existant), `steps` (les six étapes facultatives du déroulement, en JSON), `materials`, `homework`, `dueDate` |
| Suivi | `observations`, `remediation` |
| Cycle de vie | `status` (draft, signed, visaed), `signedAt`, `visaedAt`. L'auteur du visa est dans `LessonReview`. |
| Synchronisation | `clientId` unique, `lastMutationId`, `version`, `deviceSignedAt` |

« En retard » n'est pas enregistré : c'est un état calculé, pour un créneau passé sans séance signée après le délai.

### Tables nouvelles

| Table | Rôle | Champs principaux |
|---|---|---|
| `Syllabus` | Programme d'une discipline pour un niveau et une année | `subjectId`, `level`, `schoolYearId`, `entry` (situations de vie ou de travail), `source`, `validatedAt?` |
| `SyllabusModule` | Module | `syllabusId`, `order`, `title`, `situationFamily?` |
| `SyllabusLesson` | Leçon ou TP prévu | `moduleId`, `number`, `title`, `isPractical`, `plannedHours`, `sequenceRank`, `plannedOn?`, compétence type |
| `ProgressionItem` | Date propre à une classe, à la place de celle du programme | `classId`, `syllabusLessonId`, `plannedOn` |
| `LessonReview` | Visa ou renvoi | `noteId`, `reviewerId`, `decision`, `remark?`, `createdAt` |
| `LessonCorrection` | Correction après visa | `noteId`, `authorId`, `reason`, `before`, `after`, `status`, `decidedById?`, `decidedAt?`, `createdAt` |
| `LessonComment` | Commentaire de l'animateur | `noteId`, `authorId`, `text`, `createdAt` |
| `LessonRevision` | Version remplacée d'une séance signée, ou écartée après un conflit | `noteId`, `authorId`, `reason`, `content`, `createdAt` |
| `PastLesson` | Créneau retiré de l'emploi du temps, gardé pour compter les heures des semaines passées | créneau, `validFrom?`, `validTo` |
| `SubjectLead` | Discipline suivie par un animateur | `staffId`, `subjectId` |
| `InspectorAccess` | Accès temporaire | `userId`, `startsOn`, `endsOn`, `grantedById` |
| `LessonBookSettings` | Réglages de l'établissement | `trackedFrom` (début du suivi), `signatureDelayHours`, `periodMinutes?`, `lateLessonThreshold` |

### Cycle de vie

1. **Brouillon** : visible de son auteur seul, modifiable et supprimable.
2. **Signé** : visible du censeur et, pour la leçon et le travail à faire, des familles. L'auteur peut encore modifier ; chaque modification repart avec une nouvelle date de signature.
3. **Visé** : verrouillé côté serveur. Seule une `LessonCorrection` acceptée change le contenu ; l'auteur, la date, le motif et les valeurs avant et après sont conservés.
4. **Renvoyé** : le censeur refuse le visa avec une remarque obligatoire ; la séance redevient un brouillon chez l'enseignant, et disparaît du portail des familles jusqu'à la nouvelle signature.

### Calcul des taux

| Taux | Numérateur | Dénominateur |
|---|---|---|
| Heures | Durée des séances signées ou visées | Heures des créneaux passés, hors congés |
| Programme | Leçons marquées terminées | Leçons de la progression annuelle |
| TP | TP terminés | TP prévus à ce jour |
| Assiduité | Somme de (effectif − absents) × durée | Somme de effectif × durée |

Un dénominateur nul affiche « — », jamais 0 %. Le retard est le nombre de leçons prévues à ce jour et non terminées.

Les heures prévues viennent de l'emploi du temps, à partir de la date de début du suivi. Un créneau ajouté compte à partir du jour de son ajout ; un créneau retiré est archivé dans `PastLesson`, et les semaines passées gardent leurs heures.

### Hors connexion

Les brouillons et les signatures sont gardés sur l'appareil, puis envoyés au retour du réseau. L'appareil prépare les séances de trois jours avant à quatorze jours après, à chaque ouverture avec du réseau. `clientId` évite les doublons et `version` détecte les conflits : l'enseignant compare les deux textes et choisit. Si la séance a été visée entre-temps, sa version devient une proposition de correction.

La signature prend la date de réception par le serveur ; l'heure de l'appareil est notée à côté. Les données locales sont effacées à la déconnexion, après avertissement s'il reste des séances à envoyer.

## 3. Matrice des droits

| Action | Enseignant | Animateur | Censeur | Chef d'établ. | Inspecteur | Élève, parent | Super admin |
|---|---|---|---|---|---|---|---|
| Saisir, signer, dupliquer | ses classes | ses classes | non | non | non | non | non |
| Lire un brouillon | le sien | le sien | non | non | non | non | non |
| Lire une séance signée ou visée | les siennes | sa discipline | toutes | toutes | toutes, pendant son accès | leçon et travail à faire de sa classe | toutes |
| Commenter | non | sa discipline | non | non | non | non | non |
| Viser, renvoyer avec remarque | non | non | oui, seul ou par lot | non | non | non | non |
| Proposer une correction après visa | les siennes | les siennes | non | non | non | non | non |
| Accepter une correction | non | non | oui | non | non | non | non |
| Voir les taux | les siens | sa discipline | tous | tous | tous, pendant son accès | non | tous |
| Exporter en PDF | son cahier | son cahier | non | oui | non | non | non |
| Importer un programme | non | sa discipline | oui | oui | non | non | oui |
| Ouvrir un accès d'inspecteur | non | non | non | oui | non | non | oui |

Quatre règles s'ajoutent :

- Les droits sont contrôlés dans chaque action serveur, pas seulement par l'affichage des boutons.
- Personne ne vise sa propre séance, même s'il cumule deux fonctions.
- Observations, difficultés, remédiation et remarques du censeur ne sont jamais envoyées aux élèves ni aux parents.
- L'accès d'un inspecteur est vérifié à chaque requête : il s'arrête quand l'établissement le ferme, ou à sa date de fin s'il en a une, même si sa session est ouverte. Il commence sur la liste de tous les enseignants et ouvre le cahier de chacun.

Le censeur n'a pas l'export PDF, car le brief le réserve au chef d'établissement. L'export par l'enseignant de son propre cahier est une proposition.

## 4. Maquettes

Cinq vues, sur téléphone et sur ordinateur, plus les états vide, chargement, erreur, hors ligne, conflit et verrouillé :
https://claude.ai/artifact/8D6DJ2pC7ysH9LGbB3WY1a

Toutes les personnes, leçons et dates y sont fictives.

## 5. Mise en service

1. Sauvegarder la base, puis lancer `npx prisma migrate deploy`. Les leçons déjà saisies passent à l'état « signé ». Sur Vercel, la construction de production lance cette commande elle-même.
2. Dans **Réglages** : début du suivi, délai de signature, dates des séquences, animateurs pédagogiques.
3. Dans **Programmes** : importer un fichier CSV par matière et par niveau, puis le marquer comme validé. D'ici là, l'application affiche **À VALIDER**.

Tests : `npm test` pour les règles et les taux ; `npm run test:db` pour les droits, le verrouillage et la synchronisation, sur une base dont le nom finit par `_test`.
